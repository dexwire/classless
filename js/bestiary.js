// Enemies, as plain text so they are easy to read and rebalance.
//
//   @ Kind | hue
//   Name | danger 1-10 | icon | what it resists well | changes | attacks | what makes it special
//
// Danger sets health, armor, aim and turn order. Changes adjust one creature:
//   x0.6 health, ac+2, speed40, flies, swims
// Attacks are separated by semicolons: "Bite 1d6+1 piercing". "far" marks a
// ranged attack. "Dex:" means the target rolls to resist instead of being aimed at.
const SOURCE = `
@ Beasts | 95
Giant Rat | 1 | rat | Dex | x0.7 | Bite 1d4+1 piercing | Never alone. Best of 2 to hit when a friend is beside the target.
Wild Dog | 1 | sniffing-dog | Dex | speed40 | Bite 1d4+1 piercing | Runs away once half its pack has fallen.
Swarm of Bats | 1 | bat-wing | Dex | flies | Many Bites 1d4 piercing | Blows out torches as it passes.
Snake | 1 | snake | Dex | x0.7 | Fangs 1d4 piercing; Venom Con: 1d6 poison | Hides in baskets, beds and boots.
Boar | 2 | boar | Con | speed40 | Tusks 1d8+1 slashing | Deals double damage if it runs 20 ft first.
Wolf | 2 | wolf-head | Dex | speed40 | Bite 1d6+2 piercing | A bitten target must resist with Strength or fall prone.
Giant Beetle | 2 | scarab-beetle | Con | ac+3 x0.8 | Pincers 1d8 slashing | Its shell glows, and sells for good money.
Giant Wasp | 2 | wasp-sting | Dex | flies x0.7 | Sting 1d4+1 piercing; Venom Con: 2d6 poison | Smoke makes it sleepy.
Giant Spider | 3 | hanging-spider | Dex | speed40 | Bite 1d8+2 piercing; Web Dex: 0 stuck | Walks on walls and drops from above.
Alligator | 3 | croc-jaws | Str | swims ac+1 | Jaws 1d10+2 piercing | Whoever it bites is grabbed and dragged under.
Giant Scorpion | 4 | scorpion | Con | ac+2 | Claws 1d8+3 slashing; Sting Con: 3d6 poison | Holds you with a claw, then stings.
Bear | 4 | bear-head | Str Con | speed40 | Claws 2d6+3 slashing; Bite 1d8+3 piercing | Will take food over a fight.
Giant Squid | 6 | giant-squid | Str Con | swims | Tentacles 2d8+4 bludgeoning; Ink Con: 0 blinded | Pulls small boats under.

@ People | 35
Bandit | 1 | bandit | Dex | | Club 1d4+1 bludgeoning; Sling far 1d4+1 bludgeoning | Wants your purse, not a fight to the death.
Town Guard | 1 | static-guard | Con | ac+2 | Spear 1d6+1 piercing | Blows a whistle. Two more arrive in 3 rounds.
Cultist | 1 | cultist | Wis | | Dagger 1d4+1 piercing | Cannot be frightened, and will not explain the robes.
Pirate | 2 | pirate-captain | Dex | | Cutlass 1d8+1 slashing; Pistol far 1d10 piercing | The pistol takes a full turn to reload.
Archer | 2 | archer | Dex | x0.8 | Bow far 1d8+2 piercing; Knife 1d4+2 piercing | Climbs to a high place first.
Thief | 2 | robber | Dex | speed40 x0.8 | Knife 1d6+2 piercing; Smoke Bomb Con: 0 blinded | Grabs one item and runs.
Village Witch | 3 | witch-face | Wis Int | x0.8 | Hex Wis: 2d6 psychic; Broom 1d4 bludgeoning | Trades favors. Always keeps her word, exactly.
Veteran Soldier | 4 | black-knight-helm | Str Con | ac+2 | Longsword 1d10+3 slashing; Shield Bash Str: 1d6 bludgeoning | Attacks twice each turn.
Fire Mage | 4 | wizard-face | Int Wis | x0.7 | Fire Bolt far 2d8 fire; Fireball Dex: 5d6 fire | One Fireball per fight. Protect the books.
Hired Killer | 5 | hooded-assassin | Dex Wis | x0.8 speed40 | Poisoned Blade 2d8+4 piercing; Throwing Knives far 2d6+3 piercing | The first hit from hiding deals double damage.
Pit Champion | 5 | barbarian | Str Con | x1.2 ac-1 | Greataxe 2d10+4 slashing | Below half health, hits get 1d6 harder.
Bandit Lord | 6 | crown-of-thorns | Str Cha | ac+1 | Two Swords 2d8+5 slashing; Orders Cha: 0 frightened | Once a round, shouts and an ally attacks at once.
Archmage | 8 | warlock-hood | Int Wis Cha | x0.7 | Lightning Dex: 8d6 lightning; Force Dart far 4d6+4 force | Blocks one spell each round. Teleports 30 ft when hurt.

@ Raiders | 130
Kobold | 1 | lizard-tongue | Dex | x0.6 | Spear 1d4+1 piercing | Small, clever and very good at traps.
Goblin | 1 | goblin-head | Dex | | Rusty Blade 1d6+1 slashing; Shortbow far 1d6 piercing | Can hide after every attack.
Goblin Shaman | 2 | goblin-camp | Wis | x0.8 | Green Fire far 1d8+1 fire; Curse Wis: 1d6 psychic | Heals one goblin for 1d8 each round.
Orc | 2 | orc-head | Str Con | | Axe 1d8+2 slashing | Moves toward an enemy for free each turn.
Lizard Hunter | 2 | lizardman | Con | swims | Spear 1d8+1 piercing; Javelin far 1d6+1 piercing | Can stay under water for an hour.
Gnoll | 3 | hyena-head | Str | speed40 | Bite 1d8+2 piercing; Longbow far 1d8+1 piercing | When it drops someone, it moves and bites again.
Orc Champion | 4 | horned-helm | Str Con | | Great Axe 2d8+3 slashing | The first time it falls, it gets up with 1 health.
Minotaur | 5 | minotaur | Str Con | speed40 | Horns 2d8+4 piercing; Charge Str: 3d6 bludgeoning | Never gets lost in a maze.
Goblin King | 5 | goblin | Cha Dex | | Golden Mace 2d6+4 bludgeoning; Get Them far 1d10+3 piercing | Pulls a goblin in front of him to take a hit.
Orc Warlord | 6 | viking-head | Str Con Cha | x1.1 | Double Axe 2d10+5 slashing | Every orc who can hear him hits for 1d4 more.

@ Undead | 285
Skeleton | 1 | skeleton | Dex | ac+1 | Old Sword 1d6+1 slashing; Bow far 1d6 piercing | Hammers and fists deal double damage to it.
Zombie | 1 | shambling-zombie | Con | x1.4 ac-3 speed20 | Slam 1d6 bludgeoning | When it falls, roll a d6. On 5 or 6 it gets up with 1 health.
Crawling Hand | 1 | half-dead | Dex | x0.4 ac+2 | Choke 1d4 bludgeoning | Holds on until somebody pulls it off.
Ghoul | 2 | raise-zombie | Dex | | Claws 1d8+1 slashing; Numbing Touch Con: 0 paralyzed | Smells the dying from a mile away.
Shadow | 3 | shadow-follower | Dex | x0.7 speed40 | Cold Touch 1d8+2 cold | Almost invisible in the dark. Hates bright light.
Ghost | 4 | ghost | Wis Cha | x0.7 flies | Grave Chill 2d6+2 cold; Wail Wis: 2d6 psychic | Walks through walls. Leaves when its last wish is done.
Mummy | 4 | mummy-head | Con Wis | x1.2 speed20 | Rotting Fist 2d6+3 bludgeoning; Dread Wis: 0 frightened | Burns easily. Fire deals double damage.
Grave Knight | 6 | skull-crack | Str Con | ac+2 | Black Sword 2d8+5 slashing; Hellfire Dex: 5d6 fire | Undead near it cannot be turned away.
Vampire | 7 | vampire-dracula | Dex Cha Wis | speed40 | Bite 2d8+5 piercing; Charm Wis: 0 charmed | Heals as much as it bites. Sunlight stops the healing.
Undead King | 9 | crowned-skull | Con Int Wis | x0.8 | Death Ray Con: 8d8 dark; Frozen Touch 4d6+5 cold | Comes back in seven days unless you find and break its heart jar.

@ Monsters | 345
Slime | 1 | slime | Con | x1.3 ac-4 speed20 | Acid Touch 1d6 acid | Cut it with a blade and it becomes two smaller slimes.
Walking Mushroom | 1 | mushroom | Con | speed20 | Slap 1d4 bludgeoning; Spores Con: 1d6 poison | Friendly if you bring it something rotten.
Mimic | 3 | mimic-chest | Con | x1.2 speed20 | Bite 1d10+2 piercing | Looks exactly like a chest. Whoever touches it is stuck.
Harpy | 3 | harpy | Cha | flies x0.8 | Talons 1d8+2 slashing; Song Wis: 0 charmed | Charmed targets walk toward the voice, even off a cliff.
Cave Watcher | 3 | eyestalk | Wis | flies x0.8 | Gaze Wis: 2d6 psychic | Sees everything. Cannot be surprised.
Werewolf | 5 | werewolf | Str Dex | speed40 | Claws 2d8+4 slashing; Bite 2d6+4 piercing | Heals 5 each round unless hurt by silver or fire.
Griffin | 5 | griffin-symbol | Str Dex | flies | Beak 2d6+4 piercing; Dive Dex: 3d6 slashing | Can be tamed from an egg.
Stone-Eyed Lady | 6 | medusa-head | Wis Cha | | Snake Hair 2d8+4 poison; Stone Gaze Con: 0 stone | Look at her and you may turn to stone. Mirrors work.
Tentacle Horror | 7 | floating-tentacles | Int Wis | flies | Lash 2d10+5 bludgeoning; Mind Blast Int: 6d6 psychic | Speaks inside your head, politely.
Giant Worm | 8 | worm-mouth | Str Con | x1.2 | Swallow Dex: 5d10 acid; Tail 3d10+6 bludgeoning | Comes up from below. Can be cut open from inside.
Hydra | 8 | hydra | Str Con | | Many Heads 4d8+6 piercing | Cut off a head and two grow back, unless you burn the stump.

@ Magic | 200
Living Broom | 1 | witch-flight | Dex | x0.5 flies | Whack 1d4+1 bludgeoning | Only wants the floor to be clean.
Will-o'-Wisp | 2 | sparky-bomb | Dex | x0.5 ac+4 flies | Shock 1d8 lightning | Leads travelers into bogs.
Living Armor | 3 | visored-helm | Con | ac+3 x0.8 | Gauntlet 1d10+2 bludgeoning | Stands still until somebody turns their back.
Gargoyle | 4 | gargoyle | Con | ac+2 flies | Claws 2d6+3 slashing | Looks like a statue. Blades do half damage.
Fire Spirit | 5 | fire-dash | Dex | speed40 | Burning Touch 2d8+3 fire; Flare Dex: 4d6 fire | Water hurts it. Fire heals it.
Ice Golem | 5 | ice-golem | Con Str | x1.2 | Frozen Fist 2d10+4 cold | Whoever it hits is slowed for a round.
Walking Tree | 6 | ent-mouth | Str Con | x1.3 speed20 | Branch 3d6+5 bludgeoning; Roots Str: 2d8 bludgeoning | Guards one forest and knows every bird in it.
Stone Golem | 7 | rock-golem | Str Con | ac+2 x1.1 speed20 | Slam 3d8+6 bludgeoning | Spells slide off it. It obeys the last order it was given.
Storm Spirit | 7 | cloud-ring | Dex | flies speed40 | Thunder Fist 3d8+4 thunder; Lightning Dex: 6d6 lightning | Leaves when the weather clears.
Living Volcano | 9 | volcano | Str Con | | Lava Fist 4d10+6 fire; Eruption Dex: 8d8 fire | The ground around it burns for 10 each turn.

@ Demons | 5
Imp | 2 | imp | Dex Cha | flies x0.7 | Sting 1d6+1 piercing; Bad Idea Wis: 1d8 psychic | Turns invisible. Offers terrible bargains.
Hell Hound | 3 | hound | Dex Con | speed40 | Bite 1d8+2 fire; Fire Breath Dex: 3d6 fire | Follows a scent between worlds.
Horned Demon | 5 | horned-skull | Str Con | | Pitchfork 2d8+4 piercing; Fear Wis: 0 frightened | Fire does nothing to it.
Temptress of Lies | 6 | duality-mask | Cha Wis | flies x0.8 | Kiss of Ash Con: 5d6 dark; Command Wis: 0 charmed | Looks like someone you trust.
Pit Lord | 9 | devil-mask | Str Con Cha | flies | Burning Whip 4d8+7 fire; Hellstorm Dex: 9d6 fire | Say its true name and it must stop for a round.

@ Giants and dragons | 60
Ogre | 3 | ogre | Str Con | x1.3 ac-2 | Tree Club 2d6+3 bludgeoning | Easy to trick. Hard to stop.
Baby Dragon | 4 | sea-dragon | Con Dex | flies | Bite 1d10+3 piercing; Small Flame Dex: 3d6 fire | Its mother is close.
Troll | 5 | troll | Str Con | x1.1 | Claws 2d8+4 slashing | Heals 8 each turn unless it was burned.
Cyclops | 6 | cyclops | Str Con | ac-1 x1.2 | Club 3d6+5 bludgeoning; Boulder far 3d8+4 bludgeoning | Bad at judging distance. Worst of 2 beyond 30 ft.
Wyvern | 6 | wyvern | Dex Con | flies speed40 | Bite 2d8+4 piercing; Tail Sting Con: 5d6 poison | Snatches people and drops them.
Frost Giant | 7 | giant | Str Con | x1.1 | Ice Axe 3d10+6 slashing; Boulder far 3d8+6 bludgeoning | Respects anyone who can out-drink it.
Sea Serpent | 8 | sea-serpent | Str Con | swims x1.1 | Bite 4d8+6 piercing; Wave Str: 6d6 bludgeoning | Wraps around ships.
Dragon | 9 | dragon-head | Str Con Wis | flies ac+1 | Bite 4d8+7 piercing; Fire Breath Dex: 10d6 fire | Breathes fire on every third turn. Loves to talk about itself.
Ancient Dragon | 10 | double-dragon | Str Con Wis Cha | flies ac+1 x1.2 | Bite 5d10+8 piercing; Fire Breath Dex: 14d6 fire; Tail Dex: 6d8 bludgeoning | Acts twice each round. Knows why you came.
`;

//                 danger: 1   2   3   4   5   6   7    8    9    10
const HEALTH = [0, 7, 14, 24, 38, 55, 75, 100, 130, 170, 230];
const ARMOR = [0, 11, 12, 13, 14, 15, 15, 16, 17, 18, 19];
const AIM = [0, 3, 4, 5, 5, 6, 7, 8, 9, 10, 11];
// How much of a fight one of these is. A new character counts as 1.
export const WEIGHT = [0, 1, 2, 3, 5, 7, 10, 14, 19, 26, 36];
// What everyone in the room gets when one of these falls: 1 for weak enemies, 2 for
// tougher ones, 3 for dangerous ones and 5 for a boss.
export const STEPS = [['Weak', 1, 2], ['Tougher', 3, 5], ['Dangerous', 6, 10]];
export const xpFor = (danger, boss = false) => (boss ? 5 : STEPS.findIndex(([, , hi]) => danger <= hi) + 1);
// Damage and numbers for an enemy that somebody makes up on the spot.
export const DEFAULT_DAMAGE = ['', '1d6', '1d8+1', '1d10+2', '2d6+3', '2d8+4', '2d10+5', '3d8+5', '4d8+6', '4d10+7', '5d10+8'];
export const typical = (danger) => ({ hp: HEALTH[danger], ac: ARMOR[danger] });
export const DANGER = ['', 'Weak', 'Weak', 'Fair', 'Tough', 'Tough', 'Strong', 'Strong', 'Deadly', 'Deadly', 'Legendary'];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function parseAttack(text) {
  const m = text.trim().match(/^(.+?) (far |(?:Str|Dex|Con|Int|Wis|Cha): )?(\d+d\d+(?:[+-]\d+)?|0) (\w+)$/);
  if (!m) throw new Error(`Unknown attack: ${text}`);
  const how = (m[2] || '').trim();
  return { name: m[1], far: how === 'far', save: how.endsWith(':') ? how.slice(0, 3) : null, dmg: m[3] === '0' ? null : m[3], type: m[4] };
}

// Numbers for any creature of a given danger. "changes" uses the words above.
export function build({ name, danger, pic, resists = '', changes = '', attacks, text = '', kind = 'Yours', hue = 45, id }) {
  const words = changes.split(' ').filter(Boolean);
  const find = (re) => words.map((w) => w.match(re)).find(Boolean)?.[1];
  return {
    id: id || slug(name), name, danger, pic, kind, hue, text, attacks,
    hp: Math.max(1, Math.round(HEALTH[danger] * +(find(/^x([\d.]+)$/) || 1))), ac: ARMOR[danger] + +(find(/^ac([+-]\d+)$/) || 0),
    speed: +(find(/^speed(\d+)$/) || 30), moves: words.find((w) => w === 'flies' || w === 'swims') || '',
    aim: AIM[danger], dc: 10 + Math.ceil(danger * 0.7), init: Math.floor(danger / 3) + (resists.includes('Dex') ? 2 : 0),
    resists: Object.fromEntries(['Str', 'Dex', 'Con', 'Int', 'Wis', 'Cha'].map((s) => [s, resists.includes(s) ? 2 + Math.ceil(danger / 2) : Math.floor(danger / 3)])),
  };
}

export const KINDS = [];
export const ENEMIES = new Map();
for (const line of SOURCE.split('\n').map((l) => l.trim()).filter(Boolean)) {
  const parts = line.replace(/^@ /, '').split('|').map((s) => s.trim());
  if (line.startsWith('@')) { KINDS.push({ name: parts[0], hue: +parts[1] }); continue; }
  const [name, danger, pic, resists, changes, attacks, text] = parts;
  const { name: kind, hue } = KINDS.at(-1);
  const e = build({ name, danger: +danger, pic, resists, changes, attacks: attacks.split(';').map(parseAttack), text, kind, hue });
  ENEMIES.set(e.id, e);
}
