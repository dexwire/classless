import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const W = await import('../js/world.js');
const V = await import('../js/decide.js');
const A = await import('../js/atlas.js');
const T = await import('../js/town.js');
const { clean } = await import('../js/store.js');
const { PLACES } = await import('../js/places.js');

const party = (n, opts) => { const w = W.newWorld(opts); for (let i = 0; i < n; i++) W.addHero(w, clean({ v: 2, id: `c${i}`, name: `P${i}`, hp: 20, updatedAt: 5 }), `s${i}`); return w; };
const does = (w, i, intent) => W.act(w, `s${i}`, { unit: w.units.find((u) => u.owner === `s${i}`).id, ...intent });

test('a door opens only once the party has agreed on it', () => {
  const w = party(3);
  const [a, b] = w.doors;
  const u = w.units[0];
  Object.assign(u, W.plan ? [...W.reach(w, u).values()].find((c) => W.far(c, a) <= 1 && (c.x === a.x || c.y === a.y)) : {});
  assert.equal(does(w, 0, { do: 'door', id: a.id }), '');
  assert.ok(a.state !== 'open' && w.vote.votes[u.id] === a.id && !w.ask);
  assert.notEqual(does(w, 1, { do: 'choose', id: 'nowhere' }), '');
  does(w, 1, { do: 'choose', id: b.id });
  assert.equal(w.vote.won, null);
  // Somebody whose phone is off does not hold up the rest.
  w.away = ['s2'];
  does(w, 1, { do: 'choose', id: a.id });
  assert.equal(w.vote.won, a.id);
  assert.equal(does(w, 0, { do: 'door', id: a.id }), '');
  assert.ok(w.ask?.door === a.id || a.state === 'open' || w.log.at(-1).text.includes('lock'));
  // The dungeon master is never held back, and one player alone has nobody to ask.
  assert.ok(!V.mustAgree(party(1)));
});

test('a tie is settled by a change of mind, a coin or rock paper scissors', () => {
  for (const how of ['change', 'flip', 'hands']) {
    const w = party(2), [a, b] = w.doors;
    does(w, 0, { do: 'vote', kind: 'door' });
    does(w, 0, { do: 'choose', id: a.id }); does(w, 1, { do: 'choose', id: b.id });
    assert.equal(w.vote.tied.length, 2);
    if (how === 'change') does(w, 1, { do: 'choose', id: a.id });
    if (how === 'flip') { assert.notEqual(does(w, 0, { do: 'flip' }), ''); W.act(w, null, { do: 'flip' }); }
    if (how === 'hands') { does(w, 1, { do: 'settle' }); does(w, 0, { do: 'pick', hand: 'rock' }); does(w, 1, { do: 'pick', hand: 'scissors' }); assert.equal(w.vote.won, a.id); }
    assert.ok([a.id, b.id].includes(w.vote.won) && w.agreed === w.vote.won, how);
  }
});

test('rock paper scissors keeps picks secret and always ends with one winner', () => {
  for (let n = 2; n <= 9; n++) for (let run = 0; run < 6; run++) {
    const w = party(n);
    assert.equal(does(w, 0, { do: 'hands', who: w.units.map((u) => u.id) }), '');
    if (n > 1) { does(w, 0, { do: 'pick', hand: 'paper' }); assert.ok(!w.hands.groups.find((g) => g.includes(w.units[0].id))[1] || !JSON.stringify(W.forPlayers(w).hands).includes('paper')); }
    for (let i = 0; i < 2000 && !w.hands.winner; i++) {
      const k = i % n, before = w.hands.alive.length;
      does(w, k, { do: 'pick', hand: ['rock', 'paper', 'scissors'][Math.floor(Math.random() * 3)] });
      assert.ok(w.hands.alive.length <= before && w.hands.alive.length > 0);
      if (i === 5) Object.assign(w, V.cleanDecisions(JSON.parse(JSON.stringify(w)), w.units));
    }
    assert.ok(w.hands.winner, `${n} players finish`);
  }
  // The rules themselves.
  for (const [a, b, wins] of [['rock', 'scissors', 0], ['paper', 'rock', 0], ['scissors', 'paper', 0], ['rock', 'paper', 1]]) { const w = party(2); does(w, 0, { do: 'hands', who: w.units.map((u) => u.id) }); does(w, 0, { do: 'pick', hand: a }); does(w, 1, { do: 'pick', hand: b }); assert.equal(w.hands.winner, w.units[wins].id); }
});

test('somebody leaving does not leave the others waiting', () => {
  const w = party(4);
  does(w, 0, { do: 'hands', who: w.units.map((u) => u.id) });
  does(w, 0, { do: 'vote', kind: 'door' });
  for (const i of [0, 1, 2]) does(w, i, { do: 'choose', id: w.doors[0].id });
  for (const u of w.units.slice(1).reverse()) W.removeUnit(w, u.id);
  assert.ok(w.vote.won && w.hands.winner === w.units[0].id);
});

test('every kind of world has towns, a sea of names and places to go inside', () => {
  for (const kind of Object.keys(A.WORLDS)) for (const size of Object.keys(A.WIDTHS)) {
    const m = A.makeAtlas({ kind, size, seed: 7 });
    assert.deepEqual([m.land.length, m.land[0].length], [m.h, m.w]);
    assert.ok(m.sites.length > 5, `${kind} ${size}`);
    assert.deepEqual(A.clean(JSON.parse(JSON.stringify(m))), m);
    const at = m.sites.filter((s) => s.k !== 'label').map((s) => `${s.x},${s.y}`);
    assert.equal(new Set(at).size, at.length);
  }
  for (const p of Object.values(A.FITS)) assert.ok(PLACES[p]);
});

test('players see the map without its secrets, and vote on where to go', () => {
  const w = party(2), m = A.makeAtlas({ kind: 'island', size: 'small', seed: 3 });
  const town = m.sites.find((s) => s.k !== 'label');
  m.party = null;
  Object.assign(town, { hidden: true, name: 'The Hidden One', note: 'a secret' });
  const go = m.sites.filter((s) => s.k !== 'label' && s !== town).slice(0, 2);
  go[0].note = 'my notes'; go[0].game = 'g1';
  w.atlas = A.forTable(m, 'g1');
  assert.doesNotMatch(JSON.stringify(W.forPlayers(w)), /Hidden One|a secret|my notes/);
  assert.deepEqual(w.atlas.party, { x: go[0].x, y: go[0].y });
  assert.notEqual(does(w, 0, { do: 'vote', kind: 'place' }), '');
  assert.equal(W.act(w, null, { do: 'vote', kind: 'place', among: go.map((s) => s.id) }), '');
  assert.equal(V.choices(w).length, 2);
  for (const i of [0, 1]) does(w, i, { do: 'choose', id: go[1].id });
  assert.equal(w.vote.won, go[1].id);
  assert.equal(W.cleanWorld(JSON.parse(JSON.stringify(W.forPlayers(w)))).vote.won, go[1].id);
});

test('the party takes its health and its lobby to another dungeon', () => {
  const a = party(3), b = W.newWorld({ place: 'cave' });
  a.code = 'ABC234';
  a.sheets.c1.hp = 3; W.act(a, null, { do: 'hands', who: a.units.map((u) => u.id) });
  W.moveParty(a, b);
  assert.equal(b.code, 'ABC234'); assert.equal(a.code, '');
  assert.deepEqual([a.units.length, Object.keys(a.sheets).length, b.units.length, b.sheets.c1.hp], [0, 0, 3, 3]);
  assert.equal(new Set(b.units.map((u) => `${u.x},${u.y}`)).size, 3);
  assert.ok(b.n > a.n && W.cleanWorld(b).units.length === 3);
  W.moveParty(b, a);
  assert.equal(a.units.length, 3);
});

test('a town can be drawn from any place, built on, and hides nothing it should show', () => {
  const m = A.makeAtlas({ seed: 11 });
  for (const s of m.sites.filter((x) => A.TOWNS.includes(x.k))) for (let seed = 1; seed <= 12; seed++) {
    const t = T.makeTown(m, s, seed);
    assert.deepEqual(A.clean(JSON.parse(JSON.stringify(t)), true), t);
    assert.ok(t.sites.length > 6, `${s.k} ${seed} has only ${t.sites.length}`);
    assert.ok(t.sites.some((x) => x.k === 'dungeon') && t.sites.some((x) => x.k === 'inn'), `${s.k} ${seed}`);
    assert.equal(new Set(t.sites.map((x) => `${x.x},${x.y}`)).size, t.sites.length);
    for (const x of t.sites) { if (!['dock', 'ship'].includes(x.k)) assert.notEqual(t.land[x.y][x.x], '~'); assert.equal(t.road[x.y][x.x], '0'); }
  }
  for (const k of Object.keys(A.SPOTS)) if (k !== 'label') assert.ok(A.FITS[k], k);
  const s = m.sites.find((x) => x.k === 'city'), t = T.blankTown(m, s);
  assert.equal(t.sites.length, 0);
  assert.ok(A.paint(t, 'c', 5, 5, 0)); assert.ok(t.land.every((r) => /^c+$/.test(r)), 'the bucket fills it all');
  for (const what of ['road', 'river', 'wall']) assert.ok(A.paint(t, what, 3, 3));
  A.paint(t, '~', 3, 3); assert.deepEqual([t.road[3][3], t.river[3][3], t.wall[3][3]], ['0', '0', '0']);
  assert.ok(!A.paint(t, 'm', 1, 1) && !A.paint(m, 'wall', 1, 1) && !A.paint(m, 'c', 1, 1));
  assert.ok(A.paint(m, 'j', 1, 1));
});

test('a dungeon built in a town before it had streets is still there afterwards', () => {
  const m = A.makeAtlas({ seed: 5 }), s = m.sites.find((x) => A.TOWNS.includes(x.k));
  s.game = 'g7'; s.town = T.makeTown(m, s, 2); s.game = null;
  const again = A.clean(JSON.parse(JSON.stringify(m))), x = A.findGame(again, 'g7');
  assert.equal(x.home.id, s.id); assert.equal(A.everywhere(again).filter((y) => y.s.game === 'g7').length, 1);
  // A map from before towns had streets is read as it was.
  const old = JSON.parse(JSON.stringify(A.makeAtlas({ seed: 5 }))); delete old.inTown;
  assert.equal(A.clean(old).sites.length, A.makeAtlas({ seed: 5 }).sites.length);
});

test('players see the streets of the town they are in, and no other, without secrets', () => {
  const m = A.makeAtlas({ seed: 9 }), [a, b] = m.sites.filter((x) => A.TOWNS.includes(x.k)), w = party(2);
  a.town = T.makeTown(m, a, 1); b.town = T.makeTown(m, b, 2);
  const [inn, d, spy] = [a.town.sites.find((x) => x.k === 'inn'), a.town.sites.find((x) => x.k === 'dungeon'), a.town.sites.find((x) => x.k === 'temple')];
  inn.note = 'a killer sleeps here'; d.game = 'g1'; Object.assign(spy, { hidden: true, name: 'Secret Shrine' });
  A.walkTo(m, d, a);
  let t = A.forTable(m, 'g1');
  assert.equal(t.inTown, a.id); assert.equal(t.out, false);
  assert.ok(t.sites.find((x) => x.id === a.id).town && !t.sites.find((x) => x.id === b.id).town);
  assert.doesNotMatch(JSON.stringify(t), /killer|Secret Shrine|g1/);
  w.atlas = t;
  assert.equal(W.act(w, null, { do: 'vote', kind: 'place', among: [inn.id, d.id] }), ''); assert.equal(V.choices(w).length, 2);
  A.walkTo(m, inn, a); t = A.forTable(m, 'g1'); assert.equal(t.out, true);
  A.walkTo(m, b); t = A.forTable(m, 'g1'); assert.equal(t.inTown, b.id); assert.ok(t.out);
});
