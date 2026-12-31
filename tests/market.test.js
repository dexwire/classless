import test from 'node:test';
import assert from 'node:assert/strict';

const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: (k) => saved.delete(k) };

const W = await import('../js/world.js');
const G = await import('../js/goods.js');
const A = await import('../js/atlas.js');
const { PLAIN, RUNES, CHARMS, BREWS, drinking } = await import('../js/gear.js');
const { gifts } = await import('../js/powers.js');
const { clean, cleanItem } = await import('../js/store.js');
const { derive, purse } = await import('../js/rules.js');
const { loot } = await import('../js/ideas.js');

const hero = (name, more = {}) => clean({ v: 2, id: `c-${name}`, name, ancestry: 'Elf', hp: 20, updatedAt: 5, items: [], coins: { silver: 0 }, ...more });
const ALL = ['weapon', 'armor', 'potion', 'magic'];
const shop = (more = {}) => { const w = W.newWorld({}); const ann = W.addHero(w, hero('ann', { coins: { gold: 100 } }), 'seat-a'), bob = W.addHero(w, hero('bob'), 'seat-b'); w.market = { seed: 'here-0-0', name: 'Ashford', size: 3, level: 3, sells: ALL, ...more }; return { w, ann, bob, bag: w.sheets[ann.charId] }; };

test('gear found in a chest can be used by somebody in the party', () => {
  const ch = hero('ann'), d = derive(ch);
  for (let level = 1; level <= 5; level++) for (let i = 0; i < 400; i++) {
    const t = G.treasure(level, [ch]), again = G.gearFrom(G.phrase(t));
    assert.deepEqual(cleanItem({ ...again, id: 'x' }), cleanItem({ ...t, id: 'x' }), G.phrase(t));
    assert.equal(G.untrained(cleanItem(t), d), '', t.name);
  }
  // Now and then, not every time.
  const gear = Array.from({ length: 2000 }, () => loot(2, false, [ch])).filter((s) => s.replace(/\.$/, '').split(/, | and /).some((x) => G.gearFrom(x))).length;
  assert.ok(gear > 400 && gear < 800, `${gear}`);
});

test('a weapon from a chest is put on when it is better, and the old one is kept', () => {
  const { w, ann, bag } = shop();
  bag.items = [cleanItem({ id: 'old', name: 'Dagger', kind: 'weapon', die: 'd4', equipped: true })];
  const p = { id: 'chest1', k: 'chest', x: ann.x + 1, y: ann.y, used: false, loot: '12 silver, a frozen dagger +1, a scroll of Hop and a healing potion (2d4+2).' };
  w.props = [p];
  assert.equal(W.act(w, 'seat-a', { do: 'use', unit: ann.id, id: 'chest1' }), '');
  const [old, blade, scroll, potion] = w.sheets[ann.charId].items;
  assert.ok(!old.equipped && blade.equipped && blade.magic === 'frost' && scroll.kind === 'scroll' && drinking(potion.name).heal);
  const a = derive(w.sheets[ann.charId]).attacks.find((x) => x.name === blade.name);
  assert.equal(a.dice, '1d4+1d4'); assert.equal(a.untrained, false);
  assert.equal(W.act(w, 'seat-a', { do: 'wear', unit: ann.id, id: blade.id }), ''); assert.ok(!w.sheets[ann.charId].items[1].equipped);
});

test('buying takes the price, selling gives half back, and single things sell out', () => {
  const { w, ann, bob, bag } = shop();
  const goods = G.onSale(w), one = goods.find((g) => g.one && g.item.kind === 'charm' && G.buyPrice(g.item, bag) <= 1000), plain = goods.find((g) => g.item.name === 'Dagger');
  assert.ok(ALL.every((k) => goods.some((g) => G.shelfOf(g.item) === k)));
  assert.match(W.act(w, 'seat-b', { do: 'buy', unit: bob.id, id: plain.id }), /enough silver/);
  assert.match(W.act(w, 'seat-b', { do: 'buy', unit: ann.id, id: plain.id }), /not your character/);
  const was = purse(bag), price = G.buyPrice(one.item, bag);
  assert.equal(W.act(w, 'seat-a', { do: 'buy', unit: ann.id, id: one.id }), '');
  assert.equal(purse(bag), was - price);
  assert.match(W.act(w, 'seat-a', { do: 'buy', unit: ann.id, id: one.id }), /sold already/);
  assert.equal(W.cleanWorld(structuredClone(w)).sold.length, 1);
  assert.deepEqual(G.onSale(W.cleanWorld(structuredClone(w))), G.onSale(w));
  assert.deepEqual(G.onSale(W.cleanWorld(W.forPlayers(w))).map((g) => g.id), G.onSale(w).map((g) => g.id));
  const mine = bag.items.at(-1);
  assert.equal(W.act(w, 'seat-a', { do: 'sell', unit: ann.id, id: mine.id }), '');
  assert.equal(purse(bag), was - price + Math.floor(price / 2));
  assert.match(W.act(w, 'seat-a', { do: 'sell', unit: ann.id, id: mine.id }), /gone/);
  W.master.rest(w); assert.equal(w.nights, 1);
  w.market = null;
  assert.match(W.act(w, 'seat-a', { do: 'buy', unit: ann.id, id: plain.id }), /no market/);
});

test('nobody can make money by buying and selling, not even at half price', () => {
  const cheap = clean({ v: 2, id: 'c-h', name: 'h', owned: ['cha.persuasion.haggler'] });
  for (const { item } of G.stock({ seed: 'a', size: 3, level: 5, sells: ALL })) { assert.ok(G.sellPrice(cleanItem(item)) <= G.buyPrice(item, cheap), item.name); assert.ok(G.sellPrice(cleanItem(item)) <= G.worth(item) / 2); }
});

test('every potion and every scroll on sale does something', () => {
  const names = new Set(), items = [];
  for (let i = 0; i < 80; i++) for (const { item } of G.stock({ seed: `s${i}`, size: 3, level: 1 + (i % 5), sells: ['potion', 'magic'] })) if (!names.has(item.name)) { names.add(item.name); items.push(item); }
  assert.ok(items.filter((i) => i.kind === 'scroll').length > 60, `${items.filter((i) => i.kind === 'scroll').length}`);
  for (const k of [...Object.keys(BREWS), 'Healing potion (2d4+2)', 'Magic potion (2d4+2)']) assert.ok(names.has(k), k);
  for (const item of items.filter((i) => i.kind !== 'charm')) {
    const { w, ann, bob, bag } = shop();
    const foe = W.addFoe(w, 'skeleton', { x: ann.x + 2, y: ann.y }), it = cleanItem({ ...item, id: 'it' });
    foe.hp = foe.max = 200; bag.items = [it]; bag.hp = ann.hp = 10; w.sheets[bob.charId].hp = bob.hp = 5; ann.conditions = ['Poisoned'];
    Object.assign(w, { mode: 'fight', turn: ann.id, order: [ann.id, foe.id, bob.id], round: 1 }); for (const u of w.units) Object.assign(u, { did: [], act: 1, steps: 6 });
    const tries = item.kind === 'other' ? [{ do: 'drink', id: 'it' }] : [{ x: foe.x, y: foe.y, target: foe.id }, { target: ann.id, x: ann.x, y: ann.y + 1 }, { target: bob.id, x: ann.x - 1, y: ann.y }, { target: foe.id, x: ann.x + 1, y: ann.y }].map((t) => ({ do: 'scroll', id: 'it', ...t }));
    const said = []; let ok = false;
    for (const t of tries) { const wrong = W.act(w, 'seat-a', { unit: ann.id, ...t }); said.push(wrong); if (!wrong) { ok = true; break; } }
    assert.ok(ok || said.some((s) => /Only|no trap|no lock|nothing|need|next to|undead|people|beasts|door|already|not a|living/i.test(s)), `${item.name}: ${said.join(' / ')}`);
    if (ok) assert.ok(!w.sheets[ann.charId].items.some((x) => x.id === 'it'), `${item.name} is used up`);
  }
});

test('magic things work while they are worn, three at a time', () => {
  const ch = hero('ann'), plain = derive(ch), keys = Object.keys(CHARMS), put = (k) => { const i = cleanItem({ id: k, name: CHARMS[k][0], kind: 'charm', magic: k }); ch.items.push(i); return i; };
  for (const k of keys) {
    ch.items = []; G.wear(ch, put(k));
    const d = derive(ch), g = gifts(ch), changed = ['ac', 'maxHp', 'speed', 'init'].some((x) => d[x] !== plain[x]) || JSON.stringify(g, (_, v) => (v instanceof Set ? [...v] : v)) !== JSON.stringify(gifts(hero('bob')), (_, v) => (v instanceof Set ? [...v] : v));
    assert.ok(changed || CHARMS[k][4].mp, k);
    G.wear(ch, ch.items[0]); assert.equal(derive(ch).ac, plain.ac);
  }
  ch.items = []; for (const k of keys.slice(0, 3)) assert.equal(G.wear(ch, put(k)), '');
  assert.match(G.wear(ch, put(keys[3])), /3 magic things/);
  assert.equal(cleanItem({ kind: 'charm', magic: 'constructor' }).kind, 'other'); assert.equal(cleanItem({ kind: 'scroll', spell: 'no' }).kind, 'other'); assert.ok(!cleanItem({ kind: 'weapon', magic: 'no' }).magic);
  assert.equal(new Set([...PLAIN.map(([n]) => n), ...Object.values(RUNES).map(([n]) => n), ...Object.values(CHARMS).map(([n]) => n)]).size, PLAIN.length + Object.keys(RUNES).length + keys.length);
});

test('there is a market where the party stands in a town, and it sells what its buildings sell', () => {
  const m = A.makeAtlas({ seed: 7 }), town = m.sites.find((s) => s.k === 'town' || s.k === 'city' || s.k === 'port');
  m.party = null; assert.equal(A.marketOf(m), null);
  A.walkTo(m, m.sites.find((s) => !A.SAFE.includes(s.k))); assert.equal(A.marketOf(m), null);
  A.walkTo(m, town); assert.deepEqual(A.marketOf(m).sells, ALL);
  town.town = { town: true, w: 8, h: 6, land: [], sites: [{ id: 'a', k: 'smith', x: 1, y: 1 }], party: { x: 3, y: 3 } };
  A.walkTo(m, town); assert.deepEqual(A.marketOf(m).sells, ['weapon', 'armor']);
  town.town.sites[0].k = 'house'; assert.equal(A.marketOf(m), null);
});
