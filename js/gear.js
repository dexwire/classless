// What gear is: the ordinary kinds, the magic it can carry, and what each
// potion does. Plain data, so rules, abilities and shops can all read it.

// Name, kind and what it takes to use it, then the price in silver.
export const PLAIN = [
  ['Dagger', { kind: 'weapon', die: 'd4' }, 10], ['Club', { kind: 'weapon', die: 'd4' }, 8], ['Shortsword', { kind: 'weapon', die: 'd6' }, 30], ['Spear', { kind: 'weapon', die: 'd6' }, 25], ['Handaxe', { kind: 'weapon', die: 'd6' }, 28],
  ['Longsword', { kind: 'weapon', die: 'd8' }, 80], ['Warhammer', { kind: 'weapon', die: 'd8' }, 75], ['Halberd', { kind: 'weapon', die: 'd10' }, 150], ['Greataxe', { kind: 'weapon', die: 'd12' }, 250], ['Greatsword', { kind: 'weapon', die: 'd12' }, 260],
  ['Sling', { kind: 'weapon', die: 'd4', style: 'ranged' }, 8], ['Shortbow', { kind: 'weapon', die: 'd6', style: 'ranged' }, 35], ['Longbow', { kind: 'weapon', die: 'd8', style: 'ranged' }, 90], ['Heavy crossbow', { kind: 'weapon', die: 'd10', style: 'ranged' }, 160], ['Greatbow', { kind: 'weapon', die: 'd12', style: 'ranged' }, 270],
  ['Leather armor', { kind: 'armor', armor: 'light' }, 60], ['Chain shirt', { kind: 'armor', armor: 'medium' }, 220], ['Plate armor', { kind: 'armor', armor: 'heavy' }, 600], ['Shield', { kind: 'shield' }, 50],
];

// Magic on a weapon: the dice it adds, their kind, the price it adds, and the
// strength of party (1 to 5) it belongs to.
export const RUNES = {
  flame: ['Flaming', '1d4', 'fire', 220, 1], frost: ['Frozen', '1d4', 'cold', 220, 1], storm: ['Thundering', '1d6', 'lightning', 600, 2], venom: ['Venomous', '1d6', 'poison', 600, 2],
  holy: ['Radiant', '1d8', 'light', 1300, 3], shadow: ['Shadowy', '1d8', 'dark', 1300, 3], star: ['Starforged', '2d6', 'magic', 3200, 4], dragon: ['Dragonfire', '2d8', 'fire', 5000, 5],
};

// Magic things that are worn. "add" goes on the character sheet, and "on" works
// exactly like an ability that is always on.
export const CHARMS = {
  quick: ['Quick Boots', 160, 1, 'You move 2 steps farther.', { speed: 10 }], vigor: ['Amulet of Health', 180, 1, '6 more health.', { hp: 6 }], watch: ['Brooch of Watching', 140, 1, 'You act earlier in fights: +4.', { init: 4 }],
  shadow: ['Cloak of Shadows', 170, 1, '+4 to hide in a fight.', {}, [['hide', '4']]], thief: ['Gloves of the Thief', 150, 1, '+4 to open locks and to make traps safe.', {}, [['lock', '4'], ['trap', '4']]], owl: ['Owl Goggles', 150, 1, 'You always notice traps, and secrets more often.', {}, [['trapsee'], ['find', '5']]],
  tongue: ['Silver Tongue Pin', 170, 1, '+3 to win enemies over, trick them or frighten them.', {}, [['talk', '3'], ['trick', '3'], ['scare', '3']]],
  ward: ['Ring of Protection', 350, 2, '+1 armor.', { ac: 1 }], mend: ['Ring of Mending', 380, 2, 'You heal 2d6 after every fight.', {}, [['endheal', '2d6']]], thorns: ['Bracers of Thorns', 340, 2, 'Whoever hits you up close takes 1d6.', {}, [['thorns', '1d6']]],
  spells: ['Pendant of Magic', 360, 2, '4 more magic for casting spells.', { mp: 4 }], drake: ['Drakescale Cloak', 400, 2, 'You take half damage from fire and cold.', {}, [['res', 'fire,cold']]], calm: ['Helm of Clear Thoughts', 420, 2, 'You cannot be frightened or charmed.', {}, [['immune', 'Frightened,Charmed']]],
  luck: ['Magpie Charm', 420, 2, 'You find more in every chest.', {}, [['loot', '1']]],
  stone: ['Belt of Stone', 950, 3, 'Every hit does 2 less damage to you.', {}, [['soak', '2']]], blur: ['Cloak of Blurring', 1100, 3, 'The first attack against you in every fight misses.', {}, [['evade']]], winged: ['Winged Boots', 850, 3, 'You move 4 steps farther, and rubble never slows you.', { speed: 20 }, [['rubble']]],
  life: ['Amulet of Life', 1000, 3, '15 more health.', { hp: 15 }], blood: ['Ring of Thirst', 1200, 3, 'You heal 3 with every blow that hits.', {}, [['leech', '3']]],
  guard: ['Cloak of Protection', 3000, 4, '+2 armor.', { ac: 2 }], regrow: ['Ring of Regrowth', 3200, 4, 'You heal 4 at the start of each turn.', {}, [['regen', '4']]], sage: ['Ring of the Archmage', 3400, 4, '10 more magic, and your spells are harder to resist.', { mp: 10 }, [['spelldc', '2']]],
  giant: ['Heart of a Giant', 6500, 5, '35 more health.', { hp: 35 }], phoenix: ['Crown of the Phoenix', 8000, 5, 'You heal 6 at the start of each turn, and take half damage from fire.', {}, [['regen', '6'], ['res', 'fire']]], aegis: ['Mantle of Stars', 9000, 5, '+3 armor, and critical hits against you are normal hits.', { ac: 3 }, [['nocrit']]],
};
export const WORN = 3;

// Potions that do more than heal: what drinking one does, in codes the abilities use too.
export const BREWS = {
  'Potion of strength': [70, 1, '1d6 more with every weapon hit, for this fight', ['each', '9', '1d6']], 'Potion of speed': [50, 1, 'move twice as far for 5 turns', ['quick', '5']], 'Potion of cleansing': [45, 1, 'ends poison and every other condition', ['shake']],
  'Potion of hiding': [90, 2, 'unseen until you attack', ['invis']], 'Potion of stone skin': [140, 2, 'half damage for 5 turns', ['halve', '5']], 'Potion of luck': [120, 2, 'your next 2 failed rolls are rolled again', ['luck', '2']],
};
export const HEALING = ['2d4+2', '4d4+4', '8d4+8'];
export const MAGIC = ['1d4+1', '2d4+2', '4d4+4'];

// What drinking something does: { heal }, { mp } or { code }. Nothing for things nobody can drink.
export function drinking(name) {
  const brew = Object.keys(BREWS).find((k) => name.toLowerCase().includes(k.toLowerCase()));
  if (brew) return { name: brew, code: BREWS[brew][3], text: BREWS[brew][2] };
  const dice = name.match(/potion.*?(\d+d\d+(?:\+\d+)?)/i)?.[1];
  if (!dice) return null;
  return /magic potion|potion of magic|mana/i.test(name) ? { name: 'Magic potion', mp: dice, text: `gives back ${dice} magic` } : { name: 'Healing potion', heal: dice, text: `heals ${dice}` };
}

const inUse = (ch) => (ch.items || []).filter((i) => i.equipped && i.magic && CHARMS[i.magic] && i.kind === 'charm').slice(0, WORN);
// What worn magic adds to a number on the sheet, and the always-on effects it brings.
export const worn = (ch, key) => inUse(ch).reduce((s, i) => s + (CHARMS[i.magic][4][key] || 0), 0);
export const wornOn = (ch) => inUse(ch).flatMap((i) => CHARMS[i.magic][5] || []);
export const rune = (i) => (i.kind === 'weapon' && RUNES[i.magic]) || null;
