import test from 'node:test';
import assert from 'node:assert/strict';

const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: (k) => saved.delete(k) };

const { ENEMIES, WEIGHT } = await import('../js/bestiary.js');
const M = await import('../js/dungeon.js');
const C = await import('../js/campaign.js');
const D = await import('../js/dice.js');
const { IDEAS } = await import('../js/ideas.js');
const pictures = (await import('../js/dmicons.js')).default;
const { add, useSlot, store } = await import('../js/store.js');

test('every enemy has a picture, dice that roll and sensible numbers', () => {
  for (const e of ENEMIES.values()) {
    assert.ok(pictures[`e.${e.id}`], e.id);
    assert.ok(e.danger >= 1 && e.danger <= 10 && e.hp > 0 && e.ac > 5 && e.attacks.length && e.text, e.id);
    for (const a of e.attacks) if (a.dmg) assert.ok(D.parse(a.dmg), `${e.id}: ${a.dmg}`);
  }
  for (const k of [...Object.keys(IDEAS), ...Object.keys(M.MARKS).filter((k) => k !== 'door' && k !== 'secret')]) assert.ok(pictures[`t.${k}`], k);
});

test('every idea fills in all its blanks', () => {
  for (const [, make] of Object.values(IDEAS)) for (let i = 0; i < 40; i++) { const x = make(1 + (i % 5)); assert.doesNotMatch(`${x.title} ${x.text}`, /[{}]|undefined|NaN/); }
});

test('rolled fights stay near the strength asked for', () => {
  for (const points of [1, 2, 4, 9, 20, 60]) for (let i = 0; i < 60; i++) {
    const total = M.encounter(points, null).reduce((sum, [id, n]) => sum + WEIGHT[ENEMIES.get(id).danger] * n, 0);
    assert.ok(total >= 1 && total <= Math.max(1, points * 1.6), `${points}: ${total}`);
  }
});

test('every room of a rolled dungeon can be reached, and it survives saving', () => {
  for (const theme of Object.keys(M.THEMES)) for (const size of Object.keys(M.SIZES)) {
    const m = M.generate({ theme, size, power: 4, tier: 1 });
    const seen = new Set();
    const open = [m.rooms[0].y * M.SIZE + m.rooms[0].x];
    while (open.length) { const i = open.pop(); if (seen.has(i) || m.cells[i] === M.ROCK) continue; seen.add(i); open.push(i + 1, i - 1, i + M.SIZE, i - M.SIZE); }
    assert.equal(seen.size, [...m.cells].filter((c) => c !== M.ROCK).length);
    assert.deepEqual(C.cleanTable({ maps: [m] }).maps[0], JSON.parse(JSON.stringify(m)));
  }
});

test('a fight: turns skip the fallen, sheets stay in step, and undo works', () => {
  const moss = add({ v: 2, name: 'Moss', hp: 20, xp: 0 });
  const t = C.getTable();
  t.party.push({ id: 'p1', charId: moss.id, name: 'Moss', ac: 10, max: 20, hp: 20, level: 1, init: 30, conditions: [] });
  const [a, b] = C.addFoes('goblin', 2);
  assert.deepEqual([a.name, b.name], ['Goblin 1', 'Goblin 2']);
  assert.equal(a.init, b.init);
  C.startFight();
  assert.equal(t.turn, 'p1');
  C.hurt(a, 99);
  C.nextTurn();
  assert.equal(t.turn, b.id);
  C.nextTurn();
  assert.deepEqual([t.turn, t.round], ['p1', 2]);
  C.nextTurn(-1);
  assert.deepEqual([t.turn, t.round], [b.id, 1]);
  const before = C.snapshot();
  C.hurt(t.party[0], 7);
  C.remember(before);
  assert.equal(moss.hp, 13);
  C.undo();
  assert.equal(moss.hp, 20);
  C.awardXp(2);
  C.endFight();
  assert.deepEqual([moss.xp, C.getTable().foes.length, C.getTable().party[0].init], [2, 0, null]);
});

test('damaged or hostile tables are made safe, and signing in keeps the game', () => {
  const t = C.cleanTable({ foes: [{ ref: 'nope' }, { ref: 'goblin', id: '"><x', max: 'NaN', hp: 1e9 }], maps: [{ cells: 'x', marks: { 5: 'constructor', '<b>': 'door' }, rooms: [{ x: 99, w: 99 }] }], party: 'no', turn: '<i>' });
  assert.match(t.foes[0].id, /^[\w-]+$/);
  assert.deepEqual([t.foes.length, t.foes[0].hp, t.maps[0].marks, t.maps[0].rooms[0].w, t.party], [1, 1, {}, 1, []]);
  C.getTable().notes = 'The duke did it';
  C.saveTable();
  useSlot('someone');
  assert.equal(store.key, 'classless.account.someone');
  assert.equal(C.getTable().notes, 'The duke did it');
  assert.equal(saved.has('classless.guest.dm'), false);
});
