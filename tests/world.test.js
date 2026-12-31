import test from 'node:test';
import assert from 'node:assert/strict';

const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: (k) => saved.delete(k) };

const W = await import('../js/world.js');
const { powerOf, gifts, inPlay } = await import('../js/powers.js');
const { PLACES } = await import('../js/places.js');
const { ABILITIES } = await import('../js/traits.js');
const { ENEMIES } = await import('../js/bestiary.js');
const { RACES } = await import('../js/sigil.js');
const { icon } = await import('../js/icons.js');
const pictures = (await import('../js/dmicons.js')).default;
const { clean } = await import('../js/store.js');
const { tidy } = await import('../js/decide.js');
const { derive } = await import('../js/rules.js');

const hero = (name, more = {}) => clean({ v: 2, id: `c-${name}`, name, ancestry: 'Foxfolk', hp: 20, updatedAt: 5, items: [{ id: 'w1', name: 'Longbow', kind: 'weapon', die: 'd8', style: 'ranged', equipped: true }, { id: 'p1', name: 'Healing potion (2d4+2)', kind: 'other' }], ...more });
const world = (opts) => { const w = W.newWorld(opts); W.addHero(w, hero('ann'), 'seat-a'); W.addHero(w, hero('bob'), 'seat-b'); return w; };
const next = (a, b) => W.far(a, b) <= 1 && (a.x === b.x || a.y === b.y);

// Walks to the nearest door that is still shut and opens it.
function explore(w) {
  const u = w.units.find((x) => x.kind === 'hero' && x.hp > 0);
  if (!u) return false;
  const ways = [...W.reach(w, u).values()].filter((c) => !c.taken);
  for (const d of w.doors.filter((x) => x.state !== 'open' && !x.hidden)) {
    const c = ways.find((s) => next(s, d));
    if (!c) continue;
    W.act(w, null, { do: 'move', unit: u.id, x: c.x, y: c.y });
    if (next(u, d)) {
      assert.equal(W.act(w, null, { do: 'door', unit: u.id, id: d.id }), '');
      // The others agree, and then the door opens.
      if (w.vote) { for (const x of w.units) if (x.kind === 'hero' && w.vote && !w.vote.won) W.act(w, x.owner, { do: 'choose', unit: x.id, id: d.id }); W.act(w, null, { do: 'door', unit: u.id, id: d.id }); tidy(w); }
    }
    return true;
  }
  return false;
}

test('every place has a look, a picture, rooms, a boss and things that can be drawn', () => {
  assert.equal(W.placeNames.length, 14);
  for (const [k, p] of Object.entries(PLACES)) {
    assert.ok(pictures[p.pic] && p.boss.includes('|') && p.rooms.length >= 6 && p.rooms.every((r) => r.split('|').length === 2), k);
    for (const x of p.look.props.split(' ')) assert.ok(W.PROPS[x], `${k}: ${x}`);
    assert.ok(p.kinds.every((x) => [...ENEMIES.values()].some((e) => e.kind === x)), k);
  }
});

test('every race has its own picture', () => {
  const other = icon('nothing');
  assert.equal(new Set(RACES).size, RACES.length);
  assert.ok(RACES.length >= 50);
  for (const r of RACES) assert.notEqual(icon(`r.${r}`), other, r);
});

test('rooms never overlap, every door can be reached, and the dungeon keeps growing', () => {
  for (const place of W.placeNames) {
    const w = world({ place });
    for (let i = 0; i < 40 && w.rooms.length < 14; i++) {
      const d = w.doors.find((x) => !x.to);
      if (!d) break;
      const p = W.plan(w, d, { place, inside: i % 4 ? 'surprise' : 'empty' });
      if (!p) { W.blocked(w, d); continue; }
      W.build(w, d, p);
    }
    const all = new Map();
    for (const r of w.rooms) r.rows.forEach((row, y) => [...row].forEach((t, x) => { if (t === '.') return; const k = `${r.x + x},${r.y + y}`; assert.ok(!all.has(k), `${place} overlap at ${k}`); all.set(k, r.id); }));
    for (const d of w.doors) { assert.ok(!all.has(`${d.x},${d.y}`), 'a door sits in a wall'); if (d.to) d.state = 'open'; }
    for (const r of w.rooms) r.seen = true;
    // Closed-in water aside, every room and doorway can be walked to.
    w.units = w.units.filter((u) => u.kind === 'hero');
    const ways = W.reach(w, w.units[0]);
    for (const d of w.doors) assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => ways.has(`${d.x + x},${d.y + y}`)), `${place}: a door is cut off`);
    for (const p of w.props) assert.ok(all.has(`${p.x},${p.y}`), `${p.k} is inside a wall`);
  }
});

test('a party that explores by itself fights, wins or falls, and never gets stuck', () => {
  let fights = 0, won = 0;
  for (let run = 0; run < 12; run++) {
    const w = world({ place: W.placeNames[run % 14] });
    w.auto.rooms = true;
    for (let i = 0; i < 400; i++) {
      const u = w.units.find((x) => x.id === w.turn);
      if (w.mode === 'fight') {
        assert.ok(u, 'somebody has the turn');
        if (u.kind === 'foe') { for (let k = 0; k < 6 && W.foeStep(w); k++); continue; }
        if (u.hp === 0) { W.act(w, null, { do: 'death', unit: u.id }); W.act(w, null, { do: 'end', unit: u.id }); if (w.units.every((x) => x.kind === 'foe' || x.hp === 0)) break; continue; }
        const foe = w.units.find((x) => x.kind === 'foe' && x.hp > 0 && W.sees(w, u, x) && W.far(u, x) <= 12);
        if (foe && u.act) { fights += 1; assert.equal(W.act(w, null, { do: 'attack', unit: u.id, i: 1, target: foe.id }), ''); }
        if (w.mode === 'fight') W.act(w, null, { do: 'end', unit: u.id });
      } else if (!explore(w) || w.rooms.length > 12) break;
    }
    if (w.log.some((l) => /fight is won/.test(l.text))) won += 1;
    const back = W.cleanWorld(JSON.parse(JSON.stringify(w)));
    assert.deepEqual(JSON.parse(JSON.stringify(back)).units.length, w.units.length);
    assert.deepEqual(back.rooms.map((r) => r.rows), w.rooms.map((r) => r.rows));
  }
  assert.ok(fights > 10 && won > 0, `${fights} attacks, ${won} fights won`);
});

test('a dungeon the app runs always has an end, and the way out leads to the map', () => {
  for (let run = 0; run < 28; run++) {
    const w = W.newWorld({ place: W.placeNames[run % 14] });
    W.addHero(w, hero('ann'));
    w.auto.rooms = true;
    let stops = 0;
    for (let i = 0; i < 300 && !w.done && stops < 9; i++) {
      // Every enemy falls, so only the way through the dungeon is tried here.
      if (w.mode === 'fight') { W.master.hurt(w, w.units.find((u) => u.kind === 'foe' && !u.out && W.shown(w, u)).id, 9999); continue; }
      const u = w.units.find((x) => x.kind === 'hero');
      if (u.hp < u.max) W.master.rest(w);
      if (explore(w)) continue;
      const p = w.props.find((x) => x.k === 'trapdoor');
      assert.ok(p, 'a way on');
      const c = [...W.reach(w, u).values()].find((s) => !s.taken && W.far(s, p) <= 1);
      W.act(w, null, { do: 'move', unit: u.id, x: c.x, y: c.y });
      if (W.far(u, p) > 1) { stops += 1; assert.ok(w.rooms.some((r) => r.trap?.found || r.trap?.done), 'only a trap stops them on the way'); continue; }
      assert.equal(W.act(w, null, { do: 'use', unit: u.id, id: p.id }), '');
    }
    assert.ok(w.done && w.won === 1, `${w.place} ends`);
    assert.ok(w.rooms.length <= 14);
    const u = w.units.find((x) => x.kind === 'hero'), exit = w.props.find((p) => p.k === 'exit');
    Object.assign(u, [...W.reach(w, u).values()].filter((s) => !s.taken && W.far(s, exit) <= 1).map(({ x, y }) => ({ x, y }))[0]);
    assert.equal(W.act(w, null, { do: 'use', unit: u.id, id: exit.id }), '');
    assert.ok(w.out);
    assert.equal(W.cleanWorld(JSON.parse(JSON.stringify(w))).done, true);
  }
});

test('enemies grow with every few XP, and never faster than the party can follow', () => {
  let last = 0;
  for (let xp = 0; xp <= 300; xp += 3) { assert.ok(W.might(xp) > last); last = W.might(xp); }
  const strength = (xp) => { const w = W.newWorld(); W.addHero(w, hero('ann', { xp })); return W.power(w).power; };
  assert.ok(strength(60) > strength(20) && strength(20) > strength(0));
  const w = W.newWorld();
  W.addHero(w, hero('ann')); w.auto.rooms = true;
  const early = W.pace(w); w.won = 3;
  assert.ok(W.pace(w) > early);
});

test('a beaten party with no dungeon master wakes up at the start', () => {
  const w = W.newWorld();
  const a = W.addHero(w, hero('ann')); w.auto.rooms = true;
  for (let i = 0; i < 80 && w.mode !== 'fight'; i++) explore(w);
  const foes = w.units.filter((u) => u.kind === 'foe').length;
  assert.ok(foes);
  w.sheets[a.charId].hp = 0; w.sheets[a.charId].death.fail = 3; W.refresh(w, a);
  W.nextTurn(w);
  assert.equal(w.mode, 'explore');
  assert.equal(W.roomOf(w, a), w.rooms[0]);
  assert.equal(a.hp, a.max);
  assert.ok(!w.units.some((u) => u.kind === 'foe' && W.shown(w, u)));
  for (let i = 0; i < 80 && w.mode !== 'fight'; i++) explore(w);
  assert.equal(w.mode, 'fight', 'they are still in there');
});

test('players act only for their own character and only on their turn', () => {
  const w = world();
  const [a, b] = w.units;
  assert.match(W.act(w, 'seat-a', { do: 'move', unit: b.id, x: b.x, y: b.y }), /not your/);
  assert.match(W.act(w, 'seat-a', { do: 'nonsense', unit: a.id }), /cannot/);
  assert.match(W.act(w, 'seat-a', { do: 'constructor', unit: a.id }), /cannot/);
  const room = w.rooms[0];
  const free = [...W.reach(w, a).values()].find((c) => !c.taken && W.far(c, a) >= 2 && W.far(c, b) >= 2);
  const foe = W.addFoe(w, 'bandit', free);
  W.startFight(w);
  assert.equal(w.mode, 'fight');
  assert.equal(w.order.length, 3);
  w.turn = b.id;
  assert.match(W.act(w, 'seat-a', { do: 'attack', unit: a.id, target: foe.id }), /not ann/);
  w.turn = a.id; a.act = 1; a.steps = a.speed;
  assert.equal(W.act(w, 'seat-a', { do: 'attack', unit: a.id, i: 1, target: foe.id }), '');
  if (w.mode === 'fight') assert.match(W.act(w, 'seat-a', { do: 'dodge', unit: a.id }), /already/);
  assert.ok(room.seen);
});

test('health, XP and loot from the game land on the character sheet', () => {
  const w = world();
  const [a] = w.units;
  const before = w.sheets[a.charId].updatedAt;
  W.master.hurt(w, a.id, 9);
  assert.equal(w.sheets[a.charId].hp, 11);
  assert.ok(w.sheets[a.charId].updatedAt > before);
  assert.equal(W.act(w, 'seat-a', { do: 'drink', unit: a.id, id: 'p1' }), '');
  assert.ok(a.hp > 11 && w.sheets[a.charId].items.length === 1);
  const c = [...W.reach(w, a).values()].find((s) => W.far(s, a) === 1 && !s.taken);
  assert.equal(W.master.prop(w, 'chest', c.x, c.y), '');
  const chest = w.props.find((p) => p.k === 'chest');
  chest.loot = '40 silver, a jade frog and a signet ring.';
  assert.equal(W.act(w, 'seat-a', { do: 'use', unit: a.id, id: chest.id }), '');
  assert.equal(w.sheets[a.charId].coins.silver, 40);
  assert.deepEqual(w.sheets[a.charId].items.slice(1).map((i) => i.name), ['A jade frog', 'A signet ring']);
});

test('players are never sent what they have not found', () => {
  const w = world();
  const d = w.doors[0];
  W.build(w, d, W.plan(w, d, { inside: 'hard' }));
  w.rooms[0].trap = { name: 'Pit', text: 'secret words', x: 0, y: 0, r: 0, find: 12, dc: 12, save: 'dex', dmg: '1d6', type: 'x', found: false, done: false };
  w.sheets[w.units[0].charId].notes = 'my diary';
  w.props.push({ id: 'zz', k: 'chest', x: w.rooms[0].x + 1, y: w.rooms[0].y + 1, used: false, loot: 'a crown' });
  const v = JSON.stringify(W.forPlayers(w));
  assert.doesNotMatch(v, /secret words|my diary|a crown/);
  assert.ok(!v.includes(w.rooms[1].name) && !v.includes('"foe"'));
  assert.ok(W.cleanWorld(JSON.parse(v)));
});

test('every ability works in the game, or says why it cannot, and never wastes a turn', () => {
  for (const a of ABILITIES.values()) {
    const p = powerOf(a);
    assert.ok(p.aim || p.when || p.dm || gifts({ owned: [a.id] }) , a.name);
    assert.ok(inPlay(a).length > 5 && !/undefined|NaN/.test(inPlay(a)), a.name);
    const w = W.newWorld({});
    const u = W.addHero(w, { ...hero('ann') }, 's'), friend = W.addHero(w, { ...hero('bob') }, 't');
    const ch = w.sheets[u.charId];
    ch.owned = [a.id]; ch.mp = 99;
    const c = [...W.reach(w, u).values()].find((s) => W.far(s, u) === 1 && !s.taken);
    const f = W.addFoe(w, 'troll', c);
    W.startFight(w); w.turn = u.id; Object.assign(u, { act: 1, steps: 6, did: [] });
    const before = JSON.stringify([ch.uses, ch.mp]), go = p.aim?.go;
    const wrong = W.act(w, 's', { do: 'ability', unit: u.id, id: a.id, target: p.aim?.at === 'friend' ? friend.id : f.id, x: go ? u.x - 1 : f.x, y: go ? u.y : f.y });
    // Whatever is refused costs nothing, and so does whatever only a dungeon master can run.
    if (wrong) { assert.equal(typeof wrong, 'string'); assert.equal(u.act, 1, a.name); assert.equal(JSON.stringify([ch.uses, ch.mp]), before, a.name); }
    if (!p.aim && !p.dm) assert.ok(wrong, a.name);
    if (p.dm) { assert.equal(u.act, 1, a.name); w.auto.rooms = true; assert.match(W.act(w, 's', { do: 'ability', unit: u.id, id: a.id }), /dungeon master/); }
    assert.ok(!/undefined|NaN/.test(JSON.stringify([w.log, w.units])), a.name);
    assert.deepEqual(W.cleanWorld(JSON.parse(JSON.stringify(w))).units.map((x) => x.fx), w.units.map((x) => x.fx), a.name);
  }
});

// Two heroes in a fight with one enemy, on the first hero's turn.
function duel(owned = [], ref = 'orc') {
  const w = W.newWorld({}), u = W.addHero(w, { ...hero('ann') }, 's'); W.addHero(w, { ...hero('bob') }, 't');
  const c = [...W.reach(w, u).values()].find((s) => W.far(s, u) === 1 && !s.taken), f = W.addFoe(w, ref, c);
  w.sheets[u.charId].owned = owned; W.startFight(w); w.turn = u.id; Object.assign(u, { act: 1, steps: 6, did: [] });
  return { w, u, f, ch: w.sheets[u.charId] };
}
test('an enemy can be talked out of a fight for the same XP', () => {
  let won = 0;
  for (let i = 0; i < 300 && !won; i++) {
    const { w, u, f, ch } = duel(); f.hp = 2; const xp = ch.xp;
    const how = W.talksWith(w, u, f)[0], odds = W.talkOdds(w, u, f, how);
    assert.ok(odds.chance >= 5 && odds.chance <= 95);
    assert.equal(W.act(w, 's', { do: 'talk', unit: u.id, target: f.id, how }), '');
    if (w.mode === 'explore') { won += 1; assert.ok(ch.xp > xp); assert.ok(!w.units.some((x) => x.id === f.id && x.hp > 0 && !x.out)); }
    else { assert.equal(u.act, 0); u.act = 1; assert.match(W.act(w, 's', { do: 'talk', unit: u.id, target: f.id, how }), /heard enough/); }
  }
  assert.ok(won);
  const { w, u, f } = duel([], 'bear'); assert.ok(W.act(w, 's', { do: 'talk', unit: u.id, target: f.id, how: 'persuade' }));
});
test('searching finds secrets, players never see them before that, and each room can be searched once', () => {
  const w = W.newWorld({}), u = W.addHero(w, { ...hero('ann') }, 's'), r = w.rooms[0];
  r.secret = { x: u.x + 2, y: u.y, dc: 1, loot: '7 silver', found: false }; Object.assign(w.doors[0], { hidden: true, secret: true, from: r.id });
  const seen = W.forPlayers(w); assert.ok(!JSON.stringify(seen).includes('7 silver')); assert.ok(!seen.doors.some((d) => d.id === w.doors[0].id));
  const chests = () => w.props.filter((p) => p.k === 'chest').length, n = chests();
  assert.match(W.act(w, 's', { do: 'door', unit: u.id, id: w.doors[0].id }), /no door/);
  assert.equal(W.act(w, 's', { do: 'search', unit: u.id }), '');
  assert.equal(chests(), n + 1);
  assert.match(W.act(w, 's', { do: 'search', unit: u.id }), /everywhere/);
});
test('companions follow, fight on their own turn and stay after a reload', () => {
  const id = [...ABILITIES.values()].find((a) => powerOf(a).codes.includes('pet:') && gifts({ owned: [a.id] }).pets.length)?.id;
  assert.ok(id);
  const w = W.newWorld({}), u = W.addHero(w, { ...hero('ann') }, 's'); w.sheets[u.charId].owned = [id]; W.pack(w, u);
  const pet = w.units.find((x) => x.kind === 'pet'); assert.ok(pet); assert.equal(pet.by, u.id);
  const c = [...W.reach(w, u).values()].filter((s) => W.far(s, u) === 3 && !s.taken)[0], f = W.addFoe(w, 'troll', c); f.hp = f.max = 500; W.startFight(w);
  for (let i = 0; i < 60 && f.hp === 500; i++) { w.turn = pet.id; pet.hp = pet.max; Object.assign(pet, { act: 1, steps: 6 }); for (let k = 0; k < 6 && w.turn === pet.id; k++) W.foeStep(w); }
  assert.ok(f.hp < 500);
  assert.equal(W.act(w, 's', { do: 'attack', unit: pet.id, i: 0, target: f.id }), 'That is not your character.');
  assert.ok(W.cleanWorld(JSON.parse(JSON.stringify(w))).units.some((x) => x.id === pet.id));
  W.removeUnit(w, u.id); assert.ok(!w.units.some((x) => x.kind === 'pet'));
});

test('damaged worlds are repaired or refused', () => {
  assert.equal(W.cleanWorld(null), null);
  assert.equal(W.cleanWorld({ rooms: 'x' }), null);
  const w = W.cleanWorld({ rooms: [{ rows: ['##', '<b>'], x: 'a' }, null], units: [{ kind: 'foe', ref: '__proto__' }, null], doors: [{ dir: 'constructor' }], props: [{ k: 'toString' }], log: [{ tone: '"><x', roll: { dice: [{}] } }], turn: '<', mode: 'fight' });
  assert.ok(w.units.length === 0 && w.props.length === 0 && w.doors[0].dir === 'e' && w.log[0].tone === 'x');
  assert.ok(derive(hero('x')));
});

test('every way off a floor is also the way back', () => {
  const w = world();
  const u = w.units.find((x) => x.kind === 'hero');
  const go = (world, p) => { const h = world.units.find((x) => x.kind === 'hero'); Object.assign(h, { x: p.x, y: p.y }); assert.equal(W.act(world, null, { do: 'use', unit: h.id, id: p.id }) || '', ''); };
  for (const [k, back, floor] of [['stairs', 'up', 2], ['trapdoor', 'ladder', 2], ['up', 'stairs', 0], ['portal', 'portal', 1]]) {
    const home = w.level, rooms = JSON.stringify(w.rooms);
    const p = { id: `way-${k}`, k, x: u.x, y: u.y, used: false }; w.props.push(p);
    const foe = W.addFoe(w, 'goblin', { x: u.x + 1, y: u.y }); w.mode = 'explore';
    go(w, p);
    assert.equal(w.floor, floor); assert.notEqual(w.level, home); assert.ok(!w.units.some((x) => x.id === foe.id));
    const end = w.props.find((x) => x.to?.level === home);
    assert.equal(end.k, back);
    const there = w.level;
    // Saving and loading on the far side keeps the way back. Players do not see the other floors.
    const again = W.cleanWorld(JSON.parse(JSON.stringify(w)));
    assert.equal(W.forPlayers(again).floors.length, 0);
    go(again, again.props.find((x) => x.id === end.id));
    assert.equal(again.level, home); assert.equal(JSON.stringify(again.rooms), rooms); assert.ok(again.units.some((x) => x.id === foe.id));
    const h = again.units.find((x) => x.kind === 'hero'); assert.ok(W.far(h, p) <= 2);
    go(again, again.props.find((x) => x.id === p.id)); assert.equal(again.level, there);
    // The dungeon master may have removed the stairs meanwhile: they are put back.
    w.floors.find((f) => f.level === home).props = []; go(w, end);
    assert.equal(w.level, home); assert.ok(w.props.some((x) => x.k === k && x.to.level === there));
    w.units = w.units.filter((x) => x.kind === 'hero');
  }
  const home = w.level; W.travel(w, 'forest'); assert.equal(w.place, 'forest');
  go(w, w.props.find((x) => x.k === 'portal' && x.to)); assert.equal(w.level, home);
});

test('a fallen enemy gives XP once to everyone in its room', () => {
  const w = world();
  const [a, b] = w.units, xp = (u) => w.sheets[u.charId].xp;
  const room = w.rooms[0];
  const drop = (danger, boss) => { const f = W.addFoe(w, 'goblin', { x: room.x + 2, y: room.y + 2 }, boss); f.danger = danger; W.master.hurt(w, f.id, 999); W.master.hurt(w, f.id, 999); return f; };
  for (const [danger, boss, n] of [[1, false, 1], [2, false, 1], [3, false, 2], [5, false, 2], [6, false, 3], [10, false, 3], [2, true, 5]]) {
    const was = [xp(a), xp(b)]; drop(danger, boss);
    assert.deepEqual([xp(a), xp(b)], [was[0] + n, was[1] + n], `danger ${danger}`);
  }
  // Somebody in another room gets nothing, unless the kill is theirs.
  w.rooms.push({ ...room, id: 'far', x: room.x + 40, trap: null }); b.x += 40;
  const was = [xp(a), xp(b)]; drop(1);
  assert.deepEqual([xp(a), xp(b)], [was[0] + 1, was[1]]);
  assert.match(w.log.filter((l) => /XP/.test(l.text)).at(-1).text, /^ann gets 1 XP/i);
  w.mode = 'fight'; w.turn = b.id; w.order = [a.id, b.id]; drop(3);
  assert.deepEqual([xp(a), xp(b)], [was[0] + 3, was[1] + 2]);
});
