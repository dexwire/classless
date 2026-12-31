// The dungeon master's table: who is playing, the fight in progress, maps and
// notes. Saved on this device next to the characters.
import { store, find, touch, newId, num, str, safeId } from './store.js';
import { ENEMIES, WEIGHT, build, parseAttack } from './bestiary.js';
import { CONDITIONS, derive, damage, heal } from './rules.js';
import { SIZE, ROCK, FLOOR, WATER, MARKS, THEMES } from './dungeon.js';
import { die } from './dice.js';

export const blankScene = () => cleanScene({ name: 'A new scene' });

export const LEVELS = ['Just starting', 'Some practice', 'Seasoned', 'Expert', 'Legendary'];
const POWER = [0, 1, 2, 4, 7, 10];
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const conditions = (v) => list(v, 20).filter((c) => Object.hasOwn(CONDITIONS, c));

function cleanOwn(o) {
  const attacks = list(o?.attacks, 4).filter((a) => { try { parseAttack(a); return true; } catch { return false; } }).map((a) => a.slice(0, 80));
  return { id: `own-${safeId(String(o?.id || '').replace(/^own-/, ''))}`, name: str(o?.name, 40) || 'Something new', danger: num(o?.danger, 1, 10, 1), hp: num(o?.hp, 1, 9999, 10), ac: num(o?.ac, 1, 30, 11), attacks, text: str(o?.text, 300) };
}
function cleanMap(m) {
  const cells = typeof m?.cells === 'string' && m.cells.length === SIZE * SIZE ? [...m.cells].map((c) => ([FLOOR, WATER].includes(c) ? c : ROCK)).join('') : ROCK.repeat(SIZE * SIZE);
  return {
    id: safeId(m?.id), name: str(m?.name, 60) || 'Dungeon', theme: Object.hasOwn(THEMES, m?.theme) ? m.theme : 'crypt', cells,
    marks: Object.fromEntries(Object.entries(m?.marks || {}).filter(([i, k]) => /^\d+$/.test(i) && +i < SIZE * SIZE && Object.hasOwn(MARKS, k))),
    rooms: list(m?.rooms, 80).map((r) => {
      const x = num(r?.x, 0, SIZE - 1), y = num(r?.y, 0, SIZE - 1);
      return { id: safeId(r?.id), x, y, w: num(r?.w, 1, SIZE - x), h: num(r?.h, 1, SIZE - y), name: str(r?.name, 60) || 'Room', text: str(r?.text, 2000), trap: str(r?.trap, 400), loot: str(r?.loot, 400), seen: !!r?.seen, foes: list(r?.foes, 10).filter((f) => Array.isArray(f) && typeof f[0] === 'string').map(([id, n]) => [id.slice(0, 60), num(n, 1, 20, 1)]) };
    }),
  };
}

function cleanScene(x) {
  return { name: str(x?.name, 80) || 'Scene', read: str(x?.read, 3000), secret: str(x?.secret, 3000), fight: /^(easy|fair|hard)( [\w-]{1,60}){1,6}$/.test(x?.fight) ? x.fight : '',
    theme: Object.hasOwn(THEMES, x?.theme) ? x.theme : '', map: x?.map ? safeId(x.map) : null, chosen: [0, 1, 2].includes(x?.chosen) ? x.chosen : null,
    choices: list(x?.choices, 3).filter(Array.isArray).map(([a, b]) => [str(a, 200), str(b, 1000)]).filter(([a, b]) => a || b) };
}
function cleanStory(s) {
  const scenes = list(s?.scenes, 40).map(cleanScene);
  return scenes.length ? { from: str(s.from, 60), title: str(s.title, 80) || 'My story', hue: num(s.hue, 0, 360, 45), next: str(s.next, 400), at: num(s.at, 0, scenes.length - 1), scenes } : null;
}

export function cleanTable(t) {
  const own = list(t?.own, 100).map(cleanOwn);
  const known = new Set([...ENEMIES.keys(), ...own.map((o) => o.id)]);
  const init = (v) => (v === null || v === undefined || v === '' ? null : num(v, -20, 99, 0));
  const maps = list(t?.maps, 30).map(cleanMap);
  return {
    v: 1, notes: str(t?.notes, 50000), own, maps, map: maps.some((m) => m.id === t?.map) ? t.map : maps[0]?.id || null,
    party: list(t?.party, 12).map((p) => {
      const max = num(p?.max, 1, 9999, 20);
      return { id: safeId(p?.id), charId: p?.charId ? safeId(p.charId) : null, name: str(p?.name, 60) || 'Player', ac: num(p?.ac, 1, 40, 10), max, hp: num(p?.hp, 0, max, max), level: num(p?.level, 1, 5, 1), init: init(p?.init), conditions: conditions(p?.conditions) };
    }),
    foes: list(t?.foes, 60).filter((f) => known.has(f?.ref)).map((f) => {
      const max = num(f.max, 1, 99999, 1);
      return { id: safeId(f.id), ref: f.ref, name: str(f.name, 60) || 'Enemy', boss: !!f.boss, max, hp: num(f.hp, 0, max, max), init: init(f.init), conditions: conditions(f.conditions) };
    }),
    story: cleanStory(t?.story), told: list(t?.told, 200).filter((x) => typeof x === 'string').map((x) => x.slice(0, 60)),
    people: list(t?.people, 300).map((p) => ({ id: safeId(p?.id), name: str(p?.name, 60) || 'Somebody', text: str(p?.text, 1000) })),
    threads: list(t?.threads, 200).map((x) => ({ id: safeId(x?.id), text: str(x?.text, 400) || 'Something', done: !!x?.done })),
    round: num(t?.round, 0, 999), turn: t?.turn ? safeId(t.turn) : null,
  };
}

// ---------- Loading, saving and undo ----------

let table = null;
let loaded = null;
let past = [];
const key = () => `${store.key}.dm`;

export function getTable() {
  if (loaded === key()) return table;
  loaded = key();
  past = [];
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(loaded)); } catch { /* start with an empty table */ }
  return (table = cleanTable(raw));
}
export function saveTable() {
  try { localStorage.setItem(key(), JSON.stringify(getTable())); store.saveFailed = false; } catch (error) { console.error('Could not save', error); store.saveFailed = true; }
}
export function replaceTable(data) { table = cleanTable(data); saveTable(); }

// Remembers the table before a change, with the health of players' own sheets.
const sheets = () => getTable().party.map((p) => find(p.charId)).filter(Boolean).map((c) => ({ id: c.id, hp: c.hp, temp: c.temp, xp: c.xp, death: { ...c.death }, conditions: [...c.conditions] }));
export const snapshot = () => JSON.stringify({ table: getTable(), sheets: sheets() });
export function remember(before) { if (before !== snapshot()) past = [...past, before].slice(-40); }
export const canUndo = () => past.length > 0;
export function undo() {
  const last = past.pop();
  if (!last) return;
  const { table: old, sheets: was } = JSON.parse(last);
  table = cleanTable(old);
  for (const { id, ...rest } of was) { const c = find(id); if (c && JSON.stringify(rest) !== JSON.stringify({ hp: c.hp, temp: c.temp, xp: c.xp, death: c.death, conditions: c.conditions })) { Object.assign(c, rest); touch(c); } }
  saveTable();
}

// ---------- Enemies ----------

export function enemy(id) {
  if (ENEMIES.has(id)) return ENEMIES.get(id);
  const o = getTable().own.find((x) => x.id === id);
  if (!o) return null;
  return { ...build({ name: o.name, danger: o.danger, attacks: o.attacks.map(parseAttack), text: o.text, id: o.id }), hp: o.hp, ac: o.ac };
}
export const allEnemies = () => [...getTable().own.map((o) => enemy(o.id)), ...ENEMIES.values()];
// A boss has double health and is a little better at everything.
export function statsOf(foe) {
  const e = enemy(foe.ref);
  return foe.boss ? { ...e, ac: e.ac + 1, aim: e.aim + 2, dc: e.dc + 2 } : e;
}

export function addFoes(id, count = 1, boss = false) {
  const t = getTable();
  const e = enemy(id);
  if (!e) return [];
  // Enemies of one kind share a place in the turn order, so turns go faster.
  const same = t.foes.find((f) => f.ref === id && f.boss === boss);
  const init = same?.init ?? die(20) + e.init;
  const added = [];
  for (let i = 0; i < count && t.foes.length < 60; i++) {
    const base = boss ? `${e.name} Boss` : e.name;
    const twins = t.foes.filter((f) => f.ref === id && f.boss === boss);
    if (twins.length === 1 && twins[0].name === base) twins[0].name = `${base} 1`;
    const taken = twins.map((f) => +(f.name.match(/ (\d+)$/)?.[1] || 0));
    const max = e.hp * (boss ? 2 : 1);
    const foe = { id: newId(), ref: id, name: twins.length ? `${base} ${Math.max(...taken) + 1}` : base, boss, max, hp: max, init, conditions: [] };
    t.foes.push(foe);
    added.push(foe);
  }
  return added;
}

// ---------- Players ----------

// Players whose character lives on this device always show their real sheet.
export function view(c) {
  if (c.ref) { const s = statsOf(c); return { ...c, foe: true, ac: s.ac, stats: s, hue: s.hue }; }
  const ch = find(c.charId);
  if (!ch) return { ...c, foe: false, hue: 230, bonus: 0 };
  const d = derive(ch);
  return { ...c, foe: false, hue: 230, sheet: ch, name: ch.name, hp: ch.hp, max: d.maxHp, temp: ch.temp, ac: d.ac, conditions: ch.conditions, bonus: d.init, level: d.prof - 1 };
}
export const anyone = (id) => { const t = getTable(); return t.party.find((p) => p.id === id) || t.foes.find((f) => f.id === id); };

export function hurt(c, n) {
  const ch = find(c.charId);
  if (ch) { damage(ch, n); touch(ch); } else c.hp = Math.max(0, c.hp - n);
}
export function mend(c, n) {
  const ch = find(c.charId);
  if (ch) { heal(ch, n); touch(ch); } else c.hp = Math.min(c.max, c.hp + n);
}
export function toggleCondition(c, name) {
  const ch = find(c.charId);
  const flip = (l) => (l.includes(name) ? l.filter((x) => x !== name) : [...l, name]);
  if (ch) { ch.conditions = flip(ch.conditions); touch(ch); } else c.conditions = flip(c.conditions);
}

export const freshId = newId;

// ---------- Turns ----------

export function order() {
  const t = getTable();
  return [...t.party, ...t.foes].map((c, i) => ({ c, i })).sort((a, b) => (b.c.init ?? -99) - (a.c.init ?? -99) || a.i - b.i).map(({ c }) => c);
}
const canAct = (c) => !c.ref || c.hp > 0;
export function startFight() {
  const t = getTable();
  for (const p of t.party) if (p.init === null) p.init = die(20) + (view(p).bonus || 0);
  t.round = 1;
  t.turn = order().find(canAct)?.id || null;
}
export function nextTurn(step = 1) {
  const t = getTable();
  const all = order();
  if (!all.some(canAct)) return;
  let i = all.findIndex((c) => c.id === t.turn);
  if (i < 0) i = step > 0 ? -1 : 0;
  do {
    i += step;
    if (i >= all.length) { i = 0; t.round += 1; }
    if (i < 0) { if (t.round <= 1) return; i = all.length - 1; t.round -= 1; }
  } while (!canAct(all[i]));
  t.turn = all[i].id;
}
export function dropFoe(id) {
  const t = getTable();
  if (t.turn === id) { nextTurn(); if (t.turn === id) t.turn = null; }
  t.foes = t.foes.filter((f) => f.id !== id);
}
export function awardXp(n) {
  if (n > 0) for (const p of getTable().party) { const ch = find(p.charId); if (ch) { ch.xp = Math.min(9999, ch.xp + n); touch(ch); } }
}
export function endFight() {
  const t = getTable();
  Object.assign(t, { foes: [], round: 0, turn: null });
  for (const p of t.party) p.init = null;
}

// ---------- How hard is it? ----------

export function power() {
  const party = getTable().party.map(view);
  const total = party.reduce((sum, p) => sum + POWER[p.level], 0);
  const level = party.length ? Math.round(party.reduce((sum, p) => sum + p.level, 0) / party.length) : 1;
  // With nobody at the table yet, plan for four new characters.
  return { power: total || 4, tier: level, guess: !party.length };
}
export function difficulty(points = getTable().foes.reduce((sum, f) => sum + WEIGHT[enemy(f.ref).danger] * (f.boss ? 2 : 1), 0)) {
  if (!points) return null;
  const ratio = points / power().power;
  const at = ratio < 0.6 ? 0 : ratio < 1.3 ? 1 : ratio < 2.2 ? 2 : 3;
  return { name: ['Easy', 'Fair', 'Hard', 'Deadly'][at], at, xp: at + 1 };
}
export const pointsOf = (foes) => foes.reduce((sum, [id, n]) => sum + (enemy(id) ? WEIGHT[enemy(id).danger] * n : 0), 0);
export const TARGETS = { easy: 0.45, fair: 1, hard: 1.8 };

// ---------- Stories ----------

// Copies a story to the table, so changing it never changes the original.
export function tell(source, mood) {
  const t = getTable();
  t.story = cleanStory({ ...source, from: source.id, hue: mood.hue, at: 0 });
  for (const p of source.people) if (!t.people.some((x) => x.name === p.name)) t.people.push({ id: newId(), ...p });
}
export function finishStory(over = true) {
  const t = getTable();
  const s = t.story;
  const end = s.scenes.at(-1);
  const how = end.chosen !== null && end.choices[end.chosen] ? ` ${end.choices[end.chosen].join('. ')}` : '';
  t.notes = `${t.notes.trimEnd()}${t.notes.trim() ? '\n\n' : ''}${s.title}.${over ? how : ''}`.slice(0, 50000);
  if (over && s.next) t.threads.unshift({ id: newId(), text: s.next, done: false });
  if (over && s.from) t.told.push(s.from);
  t.story = null;
}

// Turns "hard ghost shadow" into enemies that suit the players at the table.
export function sized(text) {
  const [how, ...names] = text.split(' ');
  const target = power().power * TARGETS[how];
  const cost = (id) => WEIGHT[enemy(id).danger];
  const foes = names.filter(enemy).sort((a, b) => cost(a) - cost(b)).map((id) => [id, 1, false]);
  const total = () => foes.reduce((sum, [id, n, boss]) => sum + cost(id) * n * (boss ? 2 : 1), 0);
  while (foes.length > 1 && total() > target * 1.4) foes.pop();
  for (let i = 0; foes.some(([id, n]) => n < 6 && total() + cost(id) <= target * 1.15); i++) {
    const f = foes[i % foes.length];
    if (f[1] < 6 && total() + cost(f[0]) <= target * 1.15) f[1] += 1;
  }
  // Six of everything and still too easy: the strongest one leads.
  if (foes.length && total() < target * 0.6) foes.push([foes.at(-1)[0], 1, true]);
  return foes;
}
