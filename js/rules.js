// Character rules. Everything here is a plain function of the character, so the
// sheet never stores a number it could work out.
import { DISCIPLINES, ABILITIES, MASTERY_NEEDS, SPELLS } from './traits.js';
import { worn as magic, rune } from './gear.js';

export const SAVES = [['Str', 'str'], ['Dex', 'dex'], ['Con', 'con'], ['Int', 'int'], ['Wis', 'wis'], ['Cha', 'cha']];

export const SKILLS = {
  Acrobatics: 'dex', Alchemy: 'cra', 'Animal Handling': 'wis', Arcana: 'int', Athletics: 'str', Deception: 'cha',
  Endurance: 'con', History: 'int', Insight: 'wis', Intimidation: 'cha', Investigation: 'int', Medicine: 'wis',
  Nature: 'int', Perception: 'wis', Performance: 'cha', Persuasion: 'cha', Religion: 'int', 'Sleight of Hand': 'dex',
  Smithing: 'cra', Stealth: 'dex', Survival: 'wis', Tinkering: 'cra',
};

// attack / check: the roll has disadvantage while the condition lasts.
export const CONDITIONS = {
  Blinded: { attack: true, text: 'You cannot see. Attacks against you have advantage.' },
  Charmed: { text: 'You cannot attack whoever charmed you.' },
  Deafened: { text: 'You cannot hear.' },
  Frightened: { attack: true, check: true, text: 'You cannot move closer to what scares you.' },
  Grappled: { text: 'Your speed is 0.', speed0: true },
  Invisible: { text: 'You cannot be seen. Your attacks have advantage.', attackAdv: true },
  Paralyzed: { text: 'You cannot move or act. Hits from beside you are critical.', speed0: true },
  Poisoned: { attack: true, check: true, text: 'You feel terrible.' },
  Prone: { attack: true, text: 'Standing up costs half your speed.' },
  Restrained: { attack: true, dexSave: true, speed0: true, text: 'Attacks against you have advantage.' },
  Stunned: { text: 'You cannot move or act.', speed0: true },
  Unconscious: { text: 'You drop what you hold and fall prone.', speed0: true },
};

export const ARMOR = {
  light: { label: 'Light armor', ac: (dex) => 11 + dex },
  medium: { label: 'Medium armor', ac: (dex) => 14 + Math.min(2, dex) },
  heavy: { label: 'Heavy armor', ac: () => 17 },
};

export const DICE = ['d4', 'd6', 'd8', 'd10', 'd12'];

const RANKS = [[0, 2], [15, 3], [40, 4], [80, 5], [130, 6]];

const average = (dice) => { const [n, s] = dice.split('d').map((x) => +x || 1); return (n * (s + 1)) / 2; };

export function derive(ch) {
  const owned = ch.owned.map((id) => ABILITIES.get(id));
  const scores = {};
  const mods = {};
  const counts = {};
  for (const d of DISCIPLINES) {
    counts[d.key] = owned.filter((a) => a.path.disc === d).length;
    scores[d.key] = Math.min(20, 10 + counts[d.key]);
    mods[d.key] = Math.floor((scores[d.key] - 10) / 2);
  }
  const spent = owned.reduce((sum, a) => sum + a.cost, 0);
  const prof = RANKS.findLast(([xp]) => spent >= xp)[1];
  const nextRank = RANKS.find(([xp]) => spent < xp) || null;
  const bonus = (k) => owned.reduce((sum, a) => sum + (a.bonus[k] || 0), 0) + magic(ch, k);
  const has = (list, name) => owned.some((a) => a[list].includes(name));
  const conditions = ch.conditions.map((c) => CONDITIONS[c]);
  const under = (flag) => conditions.some((c) => c[flag]);

  const worn = ch.items.find((i) => i.kind === 'armor' && i.equipped);
  const shield = ch.items.find((i) => i.kind === 'shield' && i.equipped);
  const untrained = [worn && !has('train', worn.armor) && ARMOR[worn.armor].label.toLowerCase(), shield && !has('train', 'shield') && 'shield'].filter(Boolean);
  const clumsy = untrained.length > 0;
  const ac = (worn ? ARMOR[worn.armor].ac(mods.dex) + worn.bonus : 10 + mods.dex) + (shield ? 2 + shield.bonus : 0) + bonus('ac');

  const skills = Object.entries(SKILLS).map(([name, key]) => {
    const expert = has('expert', name);
    const trained = expert || owned.some((a) => a.path.skill === name);
    const mode = Math.sign((has('adv', name) ? 1 : 0) - (under('check') || (clumsy && (key === 'str' || key === 'dex')) ? 1 : 0));
    return { name, key, trained, expert, mode, mod: mods[key] + (expert ? prof * 2 : trained ? prof : 0) };
  });
  const saves = SAVES.map(([name, key]) => {
    const trained = counts[key] >= 4;
    const dis = (key === 'dex' && under('dexSave')) || (clumsy && (key === 'str' || key === 'dex'));
    return { name, key, trained, mod: mods[key] + (trained ? prof : 0), mode: dis ? -1 : 0 };
  });

  const attackMods = {
    melee: Math.max(mods.str, mods.wpn),
    ranged: Math.max(mods.dex, mods.wpn),
    unarmed: Math.max(mods.str, mods.dex, mods.wpn),
    spell: mods.mag,
  };
  const attackMode = (under('attackAdv') ? 1 : 0) - (under('attack') || clumsy ? 1 : 0);
  const best = (style, base) => owned.filter((a) => a[style]).map((a) => a[style]).sort((a, b) => average(b) - average(a))[0] || base;
  const trainedDie = { melee: best('melee', 'd4'), ranged: best('ranged', 'd4') };
  const unarmed = best('unarmed', '1d4');
  const attacks = [{ name: 'Unarmed strike', dice: unarmed, mod: attackMods.unarmed, hit: attackMods.unarmed + prof, mode: attackMode, style: 'unarmed' }];
  for (const item of ch.items.filter((i) => i.kind === 'weapon' && i.equipped)) {
    const known = DICE.indexOf(item.die) <= DICE.indexOf(trainedDie[item.style]);
    const mod = attackMods[item.style];
    attacks.push({
      name: item.name, dice: `1${item.die}${rune(item) ? `+${rune(item)[1]}` : ''}`, mod: mod + item.bonus, hit: mod + item.bonus + (known ? prof : 0),
      mode: Math.sign(attackMode - (known ? 0 : 1)), untrained: !known, style: item.style,
    });
  }

  const checkMode = (key) => (under('check') || (clumsy && (key === 'str' || key === 'dex')) ? -1 : 0);
  return {
    owned, counts, scores, mods, spent, prof, nextRank, skills, saves, attacks, attackMods, attackMode, ac, untrained, checkMode,
    maxHp: 20 + counts.con * 3 + bonus('hp'),
    maxMp: counts.mag * 3 + (counts.mag ? magic(ch, 'mp') : 0),
    trainedDie, trains: (what) => has('train', what),
    speed: under('speed0') ? 0 : 30 + bonus('speed'),
    init: mods.dex + bonus('init'),
    passive: 10 + skills.find((s) => s.name === 'Perception').mod,
    deathAdv: ch.owned.includes('con.endurance.stubborn'),
  };
}

export const abilityDC = (d, a) => 8 + d.prof + d.mods[a.path.disc.key];

// How many abilities of a path are known, not counting its mastery.
export const known = (ch, path) => path.abilities.filter((a) => !a.mastery && ch.owned.includes(a.id)).length;

// Whether everything an ability builds on is there, such as a spell to bend.
const backed = (owned, a) => !a.req || owned.some((id) => SPELLS[a.req][1](ABILITIES.get(id)));
export const lacks = (ch, a) => (backed(ch.owned, a) ? '' : SPELLS[a.req][0]);

// Gives back the XP for abilities that can no longer be used.
export function tidy(ch) {
  const kept = (a) => backed(ch.owned, a) && (a.mastery ? known(ch, a.path) >= MASTERY_NEEDS : !a.needs || ch.owned.includes(a.needs.id));
  for (let bad; (bad = ch.owned.map((id) => ABILITIES.get(id)).find((a) => !kept(a)));) {
    ch.owned = ch.owned.filter((id) => id !== bad.id);
    ch.xp = Math.min(9999, ch.xp + bad.cost);
    delete ch.uses[bad.id];
  }
  return ch;
}

// The unowned steps that lead to an ability, in the order you would buy them. A
// spell it needs comes first, the cheapest one there is.
export function route(ch, ability) {
  const steps = [];
  for (const a of climb(ch, ability)) {
    const owned = [...ch.owned, ...steps.map((s) => s.id)];
    if (!backed(owned, a)) {
      const ways = [...ABILITIES.values()].filter((s) => !s.mastery && SPELLS[a.req][1](s)).map((s) => climb({ ...ch, owned }, s));
      steps.push(...ways.sort((x, y) => x.reduce((n, s) => n + s.cost, 0) - y.reduce((n, s) => n + s.cost, 0))[0]);
    }
    steps.push(a);
  }
  return steps;
}
function climb(ch, ability) {
  if (ability.mastery && !ch.owned.includes(ability.id)) {
    const missing = Math.max(0, MASTERY_NEEDS - known(ch, ability.path));
    // The cheapest way there, always buying what an ability needs first.
    const steps = [];
    const has = (a) => ch.owned.includes(a.id) || steps.includes(a);
    while (steps.length < missing) {
      steps.push(ability.path.abilities.filter((a) => !a.mastery && !has(a) && (!a.needs || has(a.needs))).sort((a, b) => a.cost - b.cost)[0]);
    }
    return [...steps, ability];
  }
  const steps = [];
  for (let a = ability; a && !ch.owned.includes(a.id); a = a.needs) steps.unshift(a);
  return steps;
}

export const canLearn = (ch, a) => !ch.owned.includes(a.id) && backed(ch.owned, a) && (a.mastery ? known(ch, a.path) >= MASTERY_NEEDS : !a.needs || ch.owned.includes(a.needs.id));
export const canRefund = (ch, a) => ch.owned.includes(a.id) && ch.owned.every((id) => backed(ch.owned.filter((x) => x !== a.id), ABILITIES.get(id)) || id === a.id) && (a.mastery || (
  !a.path.abilities.some((b) => b.needs === a && ch.owned.includes(b.id))
  && (known(ch, a.path) > MASTERY_NEEDS || !ch.owned.includes(a.path.abilities.at(-1).id))));

export function learn(ch, a) {
  if (!canLearn(ch, a) || ch.xp < a.cost) return false;
  const before = derive(ch);
  ch.xp -= a.cost;
  ch.owned.push(a.id);
  const after = derive(ch);
  // New capacity arrives full, so learning mid-fight is never a letdown.
  if (ch.hp > 0) ch.hp += after.maxHp - before.maxHp;
  ch.mp += after.maxMp - before.maxMp;
  if (ch.goal === a.id) ch.goal = null;
  return true;
}

export function refund(ch, a) {
  if (!canRefund(ch, a)) return false;
  ch.owned = ch.owned.filter((id) => id !== a.id);
  ch.xp += a.cost;
  delete ch.uses[a.id];
  clamp(ch);
  return true;
}

export function clamp(ch) {
  const d = derive(ch);
  ch.hp = Math.min(ch.hp, d.maxHp);
  ch.mp = Math.min(ch.mp, d.maxMp);
}

export function damage(ch, amount) {
  if (amount <= 0) return;
  if (ch.hp === 0) { ch.death.fail = Math.min(3, ch.death.fail + 1); return; }
  const soaked = Math.min(ch.temp, amount);
  ch.temp -= soaked;
  ch.hp = Math.max(0, ch.hp - (amount - soaked));
}

export function heal(ch, amount) {
  if (amount <= 0) return;
  ch.hp = Math.min(derive(ch).maxHp, ch.hp + amount);
  ch.death = { pass: 0, fail: 0 };
}

// Coins count in silver: 1 gold is 10 silver, and 10 copper are 1 silver.
export const purse = (ch) => ch.coins.gold * 10 + ch.coins.silver + ch.coins.copper / 10;
export function pay(ch, silver) {
  let left = Math.round((purse(ch) - silver) * 10);
  if (left < 0) return false;
  ch.coins.gold = Math.floor(left / 100); left %= 100;
  ch.coins.silver = Math.floor(left / 10); ch.coins.copper = left % 10;
  return true;
}
export function earn(ch, silver) {
  const all = Math.round(silver * 10) + ch.coins.copper;
  ch.coins.silver = Math.min(9999999, ch.coins.silver + Math.floor(all / 10)); ch.coins.copper = all % 10;
}
export function rest(ch, long) {
  const d = derive(ch);
  ch.hp = long ? d.maxHp : Math.min(d.maxHp, ch.hp + Math.ceil(d.maxHp / 2));
  ch.mp = long ? d.maxMp : Math.min(d.maxMp, ch.mp + Math.ceil(d.maxMp / 2));
  ch.death = { pass: 0, fail: 0 };
  if (long) { ch.temp = 0; ch.uses = {}; }
  else for (const id of Object.keys(ch.uses)) if (ABILITIES.get(id)?.uses?.per === 'rest') delete ch.uses[id];
  ch.resting = true;
}

export const usesLeft = (ch, a) => (a.uses ? a.uses.max - (ch.uses[a.id] || 0) : Infinity);
export const canUse = (ch, a) => ch.mp >= (a.mp || 0) && usesLeft(ch, a) > 0;

export function spend(ch, a) {
  if (!canUse(ch, a)) return false;
  ch.mp -= a.mp || 0;
  if (a.uses) ch.uses[a.id] = (ch.uses[a.id] || 0) + 1;
  if (a.hurt) damage(ch, a.hurt);
  if (a.gain) ch.mp = Math.min(derive(ch).maxMp, ch.mp + a.gain);
  if (a.temp) ch.temp = Math.max(ch.temp, a.temp);
  return true;
}
