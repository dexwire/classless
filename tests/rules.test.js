import test from 'node:test';
import assert from 'node:assert/strict';

const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: (k) => saved.delete(k) };
saved.set('tabletopTraitState', JSON.stringify({ characters: [{ name: 'Old Hand', race: 'Elf', xp: 2, traits: { magic: { pyromancer: 3 }, weapons: { melee: 1 } } }] }));

const { ABILITIES, PATHS } = await import('../js/traits.js');
const { ROOT, NODES, trailTo } = await import('../js/tree.js');
const R = await import('../js/rules.js');
const D = await import('../js/dice.js');
const { clean, store } = await import('../js/store.js');
const get = (id) => ABILITIES.get(id);
const fresh = (extra) => clean({ v: 2, name: 'Test', ...extra });

test('every path forks the same way and names only real skills, saves and dice', () => {
  for (const p of PATHS.values()) {
    assert.equal(p.abilities.length, 14, p.id);
    if (p.skill) assert.ok(R.SKILLS[p.skill], p.skill);
    const opened = (a) => p.abilities.filter((b) => b.needs === a);
    assert.equal(opened(p.abilities[0]).length, 3, p.id);
    for (const b of p.branches) assert.deepEqual(opened(p.abilities[b.first]).map((a) => a.step).sort((x, y) => x - y), b.rest, `${p.id} ${b.label}`);
  }
  for (const a of ABILITIES.values()) {
    for (const s of [...a.adv, ...a.expert]) assert.ok(R.SKILLS[s], `${a.id}: ${s}`);
    if (a.save) assert.ok(R.SAVES.some(([n]) => n === a.save), a.id);
    for (const dice of [a.dmg, a.heal, a.unarmed].filter(Boolean)) assert.ok(D.parse(dice), `${a.id}: ${dice}`);
  }
});

test('everyone starts from the same place', () => {
  const d = R.derive(fresh());
  assert.deepEqual([d.maxHp, d.maxMp, d.ac, d.speed, d.prof], [20, 0, 10, 30, 2]);
  assert.ok(Object.values(d.scores).every((s) => s === 10));
});

test('learning follows the path, costs XP and can be traded back from the end', () => {
  const ch = fresh({ xp: 6 });
  const goal = get('mag.fire.burning-weapons');
  assert.deepEqual(R.route(ch, goal).map((a) => a.name), ['Spark', 'Firewall', 'Burning Weapons']);
  assert.equal(R.learn(ch, goal), false);
  for (const a of R.route(ch, goal)) assert.ok(R.learn(ch, a));
  assert.equal(ch.xp, 0);
  assert.equal(ch.mp, 9);
  assert.equal(R.refund(ch, get('mag.fire.spark')), false);
  assert.ok(R.refund(ch, goal));
  assert.deepEqual([ch.xp, ch.mp], [3, 6]);
});

test('mastery opens at six abilities and holds on to them', () => {
  const p = PATHS.get('mag.fire');
  const last = p.abilities.at(-1);
  const ch = fresh({ xp: 50 });
  const steps = R.route(ch, last);
  assert.equal(steps.length, 7);
  assert.equal(R.learn(ch, last), false);
  for (const a of steps) assert.ok(R.learn(ch, a), a.name);
  assert.equal(R.canRefund(ch, steps[5]), false);
  assert.equal(clean({ ...ch, owned: ch.owned.slice(1) }).owned.includes(last.id), false);
  assert.ok(R.refund(ch, last) && R.refund(ch, steps[5]));
});

test('ability names are never used twice', () => {
  const names = [...ABILITIES.values()].map((a) => a.name);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});

test('scores, proficiency and training feed the sheet', () => {
  const owned = PATHS.get('dex.stealth').abilities.slice(0, 7).map((a) => a.id);
  const d = R.derive(fresh({ owned }));
  assert.deepEqual([d.scores.dex, d.mods.dex, d.spent, d.prof], [17, 3, 16, 3]);
  assert.equal(d.skills.find((s) => s.name === 'Stealth').mod, 9);
  assert.equal(d.saves.find((s) => s.key === 'dex').mod, 6);
});

test('armor and weapons need training', () => {
  const items = [{ name: 'Plate', kind: 'armor', armor: 'heavy', equipped: true }, { name: 'Sword', kind: 'weapon', die: 'd8', equipped: true }];
  const raw = R.derive(fresh({ items }));
  assert.equal(raw.ac, 17);
  assert.deepEqual([raw.attacks[1].hit, raw.attacks[1].mode], [0, -1]);
  const owned = ['con.armor.light-armor', 'con.armor.medium-armor', 'con.armor.heavy-armor', 'wpn.melee.common-weapons', 'wpn.melee.rare-weapons'];
  const trained = R.derive(fresh({ items, owned }));
  assert.deepEqual([trained.attacks[1].hit, trained.attacks[1].mode, trained.untrained.length], [3, 0, 0]);
});

test('every choice opens three more until it reaches a path, and no path is missed', () => {
  for (const n of NODES.values()) if (n.children) assert.equal(n.children.length, 3, n.id);
  assert.equal(new Set(ROOT.paths).size, PATHS.size);
  assert.equal(ROOT.paths.length, PATHS.size);
  assert.deepEqual(trailTo('mag.fire'), ['power', 'mag', 'elements', 'mag.fire']);
});

test('characters saved before abilities got cheaper are paid the difference once', () => {
  const old = clean({ name: 'Early', xp: 1, owned: ['mag.light.guiding-bolt', 'mag.light.smite', 'mag.light.banish-undead', 'mag.light.sunburst'] });
  assert.equal(old.xp, 3);
  assert.equal(clean(old).xp, 3);
});

test('damage, healing, rests and limited uses', () => {
  const ch = fresh({ owned: PATHS.get('wis.insight').abilities.map((a) => a.id) });
  ch.temp = 5;
  R.damage(ch, 8);
  assert.deepEqual([ch.temp, ch.hp], [0, 17]);
  const intent = get('wis.insight.read-intent');
  const soul = get('wis.insight.old-soul');
  assert.ok(R.spend(ch, intent) && R.spend(ch, intent) && R.spend(ch, soul));
  assert.equal(R.spend(ch, intent), false);
  R.rest(ch, false);
  assert.deepEqual([R.usesLeft(ch, intent), R.usesLeft(ch, soul), ch.hp], [2, 0, 20]);
  R.rest(ch, true);
  assert.equal(R.usesLeft(ch, soul), 1);
  R.damage(ch, 99);
  R.damage(ch, 1);
  assert.deepEqual([ch.hp, ch.death.fail], [0, 1]);
  R.heal(ch, 3);
  assert.deepEqual([ch.hp, ch.death.fail], [3, 0]);
});

test('dice stay in range and bad rolls are refused', () => {
  for (let i = 0; i < 500; i++) {
    const r = D.roll('2d6+3').total;
    assert.ok(r >= 5 && r <= 15);
    const c = D.d20(2, -1);
    assert.ok(c.natural >= 1 && c.natural <= 20 && c.total === c.natural + 2);
  }
  const mixed = D.roll('2d6+1d8+1');
  assert.deepEqual(mixed.dice.map((x) => x.sides), [6, 6, 8]);
  assert.equal(mixed.total, mixed.dice.reduce((sum, x) => sum + x.value, 1));
  const best = D.d20(0, 1);
  assert.equal(best.dice.find((x) => !x.dropped).value, best.natural);
  assert.match(D.roll('2d6', { crit: true }).detail, /^4d6/);
  for (const bad of ['', 'd', '2x6', '999d6', '1d1', '2d6++1', '2d6+']) assert.equal(D.parse(bad), null, bad);
});

test('damaged or hostile saves are made safe', () => {
  const ch = clean({ id: '"><x', name: 5, xp: 'NaN', hp: 1e9, owned: ['mag.fire.explosion', 'mag.fire.spark', 'nope'], conditions: ['constructor'], items: [{ kind: 'armor', armor: '__proto__' }, null], uses: null });
  assert.match(ch.id, /^[\w-]+$/);
  assert.deepEqual([ch.name, ch.xp, ch.hp, ch.owned, ch.conditions, ch.items[0].armor], ['Unnamed', 0, 20, ['mag.fire.spark'], [], 'light']);
  R.derive(ch);
});

test('characters from the first version arrive with their XP back', () => {
  assert.deepEqual(store.characters.map((c) => [c.name, c.ancestry, c.xp]), [['Old Hand', 'Elf', 9]]);
  assert.ok(saved.has('tabletopTraitState.backup'));
});

test('nothing can be learned that the character cannot use', () => {
  for (const a of ABILITIES.values()) {
    const ch = fresh({ xp: 200 });
    for (const s of R.route(ch, a)) { assert.equal(R.lacks(ch, s), '', `${a.id} via ${s.id}`); assert.ok(R.learn(ch, s), `${a.id} via ${s.id}`); }
    assert.ok(R.canUse(ch, a), `${a.id} costs more magic than its owner has`);
    // Bending or recovering magic is only for those who have some, or it does something else as well.
    if (a.path.disc.key !== 'mag' && (a.mp || a.gain)) assert.ok(a.heal || ch.mp > 0, a.id);
    if (/\bspells? you (know|cast)\b|\byour spell/i.test(a.text)) assert.ok(a.req || a.needs?.req || a.dmg || ch.owned.some((id) => R.route(fresh(), get(id)).some((s) => s.req)) || a.path.disc.key === 'mag', a.id);
  }
  const ch = fresh({ xp: 20 });
  assert.equal(R.canLearn(ch, get('int.spellshaping.loose-thread')), false);
  R.learn(ch, get('mag.fire.spark'));
  assert.ok(R.learn(ch, get('int.spellshaping.loose-thread')));
  assert.equal(R.canLearn(ch, get('int.spellshaping.widen')), false, 'Spark covers no area');
  assert.ok(R.canLearn(ch, get('int.spellshaping.quiet-casting')));
  assert.equal(R.canRefund(ch, get('mag.fire.spark')), false, 'the last spell stays while something builds on it');
});

test('abilities bought before that cannot be used are given back', () => {
  const ch = fresh({ xp: 1, owned: ['int.spellshaping.loose-thread', 'int.spellshaping.widen', 'int.spellshaping.careful-shape', 'cra.runes.glowing-rune', 'cra.runes.bind-rune'] });
  assert.deepEqual(ch.owned, ['cra.runes.glowing-rune', 'cra.runes.bind-rune']);
  assert.equal(ch.xp, 7);
  assert.equal(clean(ch).xp, 7);
});
