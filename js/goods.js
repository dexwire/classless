// What markets sell, what things are worth, and which gear turns up in chests.
import { PLAIN, RUNES, CHARMS, BREWS, HEALING, MAGIC, WORN, drinking, rune } from './gear.js';
import { ABILITIES } from './traits.js';
import { powerOf, gifts, inPlay } from './powers.js';
import { derive, purse, DICE, ARMOR } from './rules.js';
import { seeded } from './dice.js';

const pick = (l, r) => l[Math.floor(r() * l.length)];
const some = (l, n, r) => { const a = [...l], out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(r() * a.length), 1)[0]); return out; };
const mean = (dice) => { const [n, s] = dice.split('d').map((x) => parseInt(x, 10) || 1); return (n * (s + 1)) / 2; };
const total = (dice) => dice.split('+').reduce((s, d) => s + (d.includes('d') ? mean(d) : +d), 0);
const tidy = (n) => (n < 20 ? n : n < 200 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10);

// ---------- Scrolls ----------

// One use of a spell, for anybody. Only spells that do something on their own.
const COST = { 1: [35, 1], 2: [70, 1], 3: [170, 2], 5: [600, 4] };
const spells = [...ABILITIES.values()].filter((a) => { const p = powerOf(a); return a.path.disc.key === 'mag' && a.mp && COST[a.cost] && p.aim && !p.dm && !p.when && !a.req && !/ and |,/.test(a.name) && !/bargain|pocket world|say it again/i.test(a.name) && !p.fx.some(([k]) => ['shape', 'mp', 'refresh'].includes(k)); });
export const scrollFor = (a) => ({ name: `Scroll of ${a.name}`, kind: 'scroll', spell: a.id });

// ---------- What it is worth ----------

const BONUS = [0, 200, 700, 2200, 5000, 9000];
const EXTRA = { gem: /ruby|pearl|jade|amber|sapphire|gold tooth|ivory|signet|silver thimble|portrait/i };
// The price in silver of one of these, new.
export function worth(i) {
  const lift = i.bonus > 0 ? BONUS[Math.min(5, i.bonus)] : 0;
  if (i.kind === 'weapon') return (PLAIN.find(([, x]) => x.die === i.die && (x.style || 'melee') === i.style)?.[2] || 10) + lift + (rune(i)?.[3] || 0);
  if (i.kind === 'armor') return PLAIN.find(([, x]) => x.armor === i.armor)[2] + lift;
  if (i.kind === 'shield') return 50 + lift;
  if (i.kind === 'charm') return CHARMS[i.magic]?.[1] || 20;
  if (i.kind === 'scroll') return COST[ABILITIES.get(i.spell)?.cost]?.[0] || 20;
  const d = drinking(i.name);
  if (d?.code) return BREWS[d.name][0];
  if (d) return tidy(25 * (total(d.heal || d.mp) / 7) ** 1.3 * (d.mp ? 1.3 : 1));
  return EXTRA.gem.test(i.name) ? 30 : 2;
}
export const buyPrice = (i, ch) => Math.ceil(worth(i) / (gifts(ch).haggle ? 2 : 1));
export const sellPrice = (i) => Math.floor(worth(i) / 2);

// ---------- Words to gear and back ----------

const magical = (base, bonus = 0, key = '') => {
  const [name, what] = base;
  return { name: `${key ? `${RUNES[key][0]} ${name.toLowerCase()}` : name}${bonus ? ` +${bonus}` : ''}`, style: 'melee', ...what, bonus, ...(key ? { magic: key } : {}) };
};
const charm = (key) => ({ name: CHARMS[key][0], kind: 'charm', magic: key });
// How a find is written in a chest. Reading it again gives the same thing.
export const phrase = (i) => {
  const name = i.kind === 'charm' || i.kind === 'scroll' ? i.name.replace(/^Scroll/, 'scroll') : i.name[0].toLowerCase() + i.name.slice(1);
  return `${/armor|boots|gloves|goggles|bracers/i.test(i.name) ? 'some' : /^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
};
// Turns words like "a flaming longsword +1" into something a hero can use.
export function gearFrom(text) {
  const said = text.trim().replace(/^(an?|the|some|one|well made|good)\s+/i, '').replace(/^(well made|good|fine|old|sharp)\s+/i, '').replace(/\.$/, ''), low = said.toLowerCase();
  const worn = Object.keys(CHARMS).find((k) => CHARMS[k][0].toLowerCase() === low);
  if (worn) return charm(worn);
  if (low.startsWith('scroll of ')) { const a = spells.find((x) => x.name.toLowerCase() === low.slice(10)); return a ? scrollFor(a) : null; }
  const bonus = Math.min(5, +(low.match(/\s\+(\d)$/)?.[1] || 0)), bare = low.replace(/\s\+\d$/, ''), key = Object.keys(RUNES).find((k) => bare.startsWith(`${RUNES[k][0].toLowerCase()} `)) || '';
  const base = PLAIN.find(([name]) => name.toLowerCase() === (key ? bare.slice(RUNES[key][0].length + 1) : bare));
  return base && !(key && base[1].kind !== 'weapon') ? magical(base, bonus, key) : null;
}

// ---------- Is it any use to this hero? ----------

const hits = (i) => mean(`1${i.die}`) + (i.bonus || 0) * 1.5 + (rune(i) ? total(rune(i)[1]) : 0);
const guards = (i, dex) => (i.kind === 'shield' ? 2 : ARMOR[i.armor].ac(dex)) + (i.bonus || 0);
// What stops them from using it well, or "".
export function untrained(i, d) {
  if (i.kind === 'weapon') return DICE.indexOf(i.die) > DICE.indexOf(d.trainedDie[i.style]) ? 'You are not trained with this yet' : '';
  if (i.kind === 'armor') return d.trains(i.armor) ? '' : `You are not trained in ${ARMOR[i.armor].label.toLowerCase()} yet`;
  if (i.kind === 'shield') return d.trains('shield') ? '' : 'You are not trained with shields yet';
  if (i.kind === 'charm' && CHARMS[i.magic]?.[4].mp && !d.counts.mag) return 'You know no spells yet';
  if (i.kind === 'other' && drinking(i.name)?.mp && !d.counts.mag) return 'You know no spells yet';
  return '';
}
export function better(i, ch, d = derive(ch)) {
  if (untrained(i, d)) return false;
  if (i.kind === 'weapon') { const now = ch.items.filter((x) => x.kind === 'weapon' && x.style === i.style && !untrained(x, d)); return hits(i) > Math.max(0, ...now.map(hits)); }
  if (i.kind === 'armor' || i.kind === 'shield') { const now = ch.items.filter((x) => x.kind === i.kind); return guards(i, d.mods.dex) > Math.max(i.kind === 'armor' ? 10 + d.mods.dex : 0, ...now.map((x) => guards(x, d.mods.dex))); }
  return i.kind === 'charm' && !ch.items.some((x) => x.magic === i.magic && x.kind === 'charm');
}
// Puts something on or takes it off. One suit of armor, one shield, three magic things.
export function wear(ch, item, on = !item.equipped) {
  if (on && item.kind === 'charm') {
    const others = ch.items.filter((x) => x !== item && x.kind === 'charm' && x.equipped);
    if (others.some((x) => x.magic === item.magic)) return 'You wear one like that already.';
    if (others.length >= WORN) return `You can wear ${WORN} magic things at a time. Take one off first.`;
  }
  item.equipped = on;
  if (on && ['armor', 'shield'].includes(item.kind)) for (const x of ch.items) if (x !== item && x.kind === item.kind) x.equipped = false;
  return '';
}
// Something new goes on at once if it is better than what is in use now.
export function tryOn(ch, item) {
  const others = { ...ch, items: ch.items.filter((x) => x !== item) };
  if (!['weapon', 'armor', 'shield', 'charm'].includes(item.kind) || !better(item, others)) return false;
  if (wear(ch, item, true)) return false;
  if (item.kind === 'weapon') for (const x of ch.items) if (x !== item && x.kind === 'weapon' && x.style === item.style && x.equipped) x.equipped = false;
  return true;
}
// A few words about what it does.
export function about(i) {
  const r = rune(i), d = i.kind === 'other' && drinking(i.name), a = i.kind === 'scroll' && ABILITIES.get(i.spell);
  if (i.kind === 'weapon') return `1${i.die}${r ? ` + ${r[1]} ${r[2]}` : ''} damage, ${i.style === 'ranged' ? 'shoots far' : 'up close'}${i.bonus ? `, ${i.bonus > 0 ? '+' : ''}${i.bonus} to hit and damage` : ''}`;
  if (i.kind === 'armor') return `${ARMOR[i.armor].label}, armor ${ARMOR[i.armor].ac(0) + i.bonus}${i.armor === 'heavy' ? '' : ' or more'}`;
  if (i.kind === 'shield') return `+${2 + i.bonus} armor`;
  if (i.kind === 'charm') return CHARMS[i.magic]?.[3] || '';
  if (a) return `Works once. ${inPlay(a).replace(' Does not use your action.', '')}`;
  return d ? `${d.text[0].toUpperCase()}${d.text.slice(1)}` : '';
}

// ---------- Chests ----------

// Magic that fits a party of this strength.
function blade(base, level, r) {
  const roll = r(), keys = Object.keys(RUNES).filter((k) => RUNES[k][4] <= level && RUNES[k][4] >= level - 2), top = Math.min(3, level - 1);
  if (base[1].kind !== 'weapon') return magical(base, Math.max(level > 1 ? 1 : 0, top - (roll < 0.5 ? 1 : 0)));
  if (roll < 0.45 && keys.length) return magical(base, Math.max(0, top - 1), pick(keys, r));
  return magical(base, level > 1 ? Math.max(1, top - (roll < 0.7 ? 1 : 0)) : 0);
}
// One thing worth carrying, picked so that somebody in the party can use it.
export function treasure(level, party, r = Math.random) {
  const ch = party.length ? pick(party, r) : null, d = ch && derive(ch), roll = r();
  const trained = PLAIN.filter(([, i]) => !d || !untrained({ style: 'melee', bonus: 0, ...i }, d));
  if (roll < 0.55) {
    // Their favorite kind of weapon, as strong as they can swing.
    const style = !d ? '' : ch.items.find((x) => x.kind === 'weapon' && x.equipped)?.style || (d.trainedDie.ranged > d.trainedDie.melee ? 'ranged' : 'melee');
    const list = trained.filter(([, i]) => i.kind === 'weapon' && (!d || ((i.style || 'melee') === style && i.die === d.trainedDie[style])));
    const found = blade(pick(list, r), level, r);
    return d && !better(found, ch, d) && !found.magic ? magical(pick(list, r), Math.max(1, found.bonus)) : found;
  }
  if (roll < 0.7) { const list = trained.filter(([, i]) => i.kind !== 'weapon'); if (list.length) return blade(pick(list, r), level, r); }
  if (roll < 0.88) { const list = Object.keys(CHARMS).filter((k) => CHARMS[k][2] <= level && CHARMS[k][2] >= level - 1 && (!d || better(charm(k), ch, d))); if (list.length) return charm(pick(list, r)); }
  return scrollFor(pick(spells.filter((a) => COST[a.cost][1] <= level), r));
}

// ---------- Markets ----------

export const SHELVES = { weapon: ['Weapons', 'wpn'], armor: ['Armor', 'wpn.shield'], potion: ['Potions', 'cra'], magic: ['Magic', 'mag'] };
export const shelfOf = (i) => (i.kind === 'weapon' ? 'weapon' : ['armor', 'shield'].includes(i.kind) ? 'armor' : ['charm', 'scroll'].includes(i.kind) ? 'magic' : drinking(i.name) ? 'potion' : 'other');
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const made = new Map();
// Everything on sale. The same market gives the same goods on every device.
export function stock({ seed, size = 2, level = 1, sells }) {
  const key = [seed, size, level, sells].join();
  if (made.has(key)) return made.get(key);
  const r = seeded(hash(key)), out = [], add = (item, one = false) => out.push({ id: `g${hash(item.name).toString(36)}`, item: { bonus: 0, qty: 1, ...item }, one });
  const top = [6, 8, 12][size - 1], strong = Math.max(1, Math.min(5, level + size - 2));
  if (sells.includes('weapon')) {
    const plain = PLAIN.filter(([, i]) => i.kind === 'weapon' && +i.die.slice(1) <= top + (size === 2 ? 2 : 0));
    for (const p of plain) add(magical(p));
    for (const p of some(plain, size + 1, r)) add(blade(p, Math.max(2, strong), r), true);
  }
  if (sells.includes('armor')) {
    const plain = PLAIN.filter(([, i]) => ['armor', 'shield'].includes(i.kind) && !(size === 1 && i.armor === 'heavy'));
    for (const p of plain) add(magical(p));
    for (const p of some(plain, size, r)) add(blade(p, Math.max(2, strong), r), true);
  }
  if (sells.includes('potion')) {
    HEALING.slice(0, Math.max(1, Math.min(3, strong))).forEach((d) => add({ name: `Healing potion (${d})`, kind: 'other' }));
    MAGIC.slice(0, Math.max(1, Math.min(3, strong))).forEach((d) => add({ name: `Magic potion (${d})`, kind: 'other' }));
    for (const k of some(Object.keys(BREWS).filter((x) => BREWS[x][1] <= strong), size + 1, r)) add({ name: k, kind: 'other' });
  }
  if (sells.includes('magic')) {
    for (const k of some(Object.keys(CHARMS).filter((x) => CHARMS[x][2] <= strong && CHARMS[x][2] >= strong - 2), 2 + size, r)) add(charm(k), true);
    for (const a of some(spells.filter((x) => COST[x.cost][1] <= strong), 2 + size, r)) add(scrollFor(a), true);
  }
  const seen = new Set(), list = out.filter((g) => !seen.has(g.id) && seen.add(g.id));
  if (made.size > 40) made.clear();
  made.set(key, list);
  return list;
}
export const onSale = (w) => (w?.market ? stock(w.market).filter((g) => !g.one || !(w.sold || []).includes(`${w.market.seed}:${g.id}`)) : []);
export { purse };
