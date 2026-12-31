// Things a dungeon master can roll up in one tap when the players go somewhere
// nobody planned for. {braces} pull a random entry from another list.
import { die } from './dice.js';
import { treasure, phrase } from './goods.js';

export const pick = (list) => list[die(list.length) - 1];
const rows = (text) => text.trim().split('\n').map((s) => s.trim());

const LISTS = {
  first: 'Ada Bram Corin Dessa Edda Finn Greta Hob Ilsa Joss Kerra Lorn Mabel Ned Orla Pim Quill Rosa Sten Tilda Ugo Vera Wren Yara Zeb Anselm Birdie Cassia Dov Elke Fitch Gwen Halla Ivo Juniper Kit Lark Milo Nessa Osric'.split(' '),
  last: 'Ashdown Barrow Copperpot Dunmore Eelwright Fairweather Greenhill Hollis Ironwood Jarrow Kettle Longstride Mudd Nightingale Oakes Pennywhistle Quickly Redfern Saltmarsh Thistle Underhill Vane Whitlock Yarrow'.split(' '),
  job: ['baker', 'ferry pilot', 'retired soldier', 'fortune teller', 'tax collector', 'gravedigger', 'stable hand', 'mapmaker', 'smuggler', 'priest', 'beekeeper', 'traveling actor', 'locksmith', 'runaway noble', 'fishmonger', 'healer', 'night watch', 'book thief', 'miner', 'candle maker'],
  manner: ['whispers everything', 'laughs at the wrong moments', 'never looks you in the eye', 'keeps checking the door', 'talks to a pet mouse', 'answers questions with questions', 'is always eating', 'remembers every name', 'hates silence', 'counts coins while talking', 'is far too friendly', 'wears one glove', 'quotes a grandmother', 'smells of smoke', 'yawns constantly'],
  want: ['wants a letter delivered without questions', 'owes money to bad people', 'is looking for a lost sibling', 'knows a way in', 'saw something in the woods', 'wants to leave town tonight', 'is hiding a stolen ring', 'needs someone brave and not too clever', 'is in love with the wrong person', 'is a spy, and not a good one', 'wants revenge on the mayor', 'thinks you are somebody else'],
  color: ['Rusty', 'Golden', 'Drunken', 'Silver', 'Crooked', 'Laughing', 'Sleeping', 'Black', 'Blue', 'Last', 'Hungry', 'Lucky'],
  thing: ['Goose', 'Anchor', 'Lantern', 'Kettle', 'Dragon', 'Boot', 'Crown', 'Badger', 'Moon', 'Barrel', 'Widow', 'Trout'],
  drink: ['a plum brandy that makes you hiccup sparks', 'black beer thick enough to stand a spoon in', 'mushroom tea', 'cider from a haunted orchard', 'goat milk with honey and pepper', 'something green'],
  gossip: ['the well has started to hum at night', 'the old mill is lit up, and nobody lives there', 'the lord has not been seen in a month', 'sheep are vanishing, one every full moon', 'there is a door under the chapel', 'the bridge troll takes riddles instead of coins now', 'somebody is paying gold for teeth', 'the new priest casts no shadow', 'a ship came in with no crew', 'the statue in the square used to face the other way', 'the miners dug into something hollow', 'the king has a twin'],
  place: ['an abandoned lighthouse', 'a flooded chapel', 'a goblin market', 'the old silver mine', 'a tower with no door', 'a village where everyone is asleep', 'a ship stuck in a tree', 'a library under the lake', 'the grave of a giant', 'a castle that appears at dusk', 'a bridge between two cliffs', 'a garden that is always in winter'],
  prize: ['a missing child', 'a stolen crown', 'a cure', 'the last page of a book', 'a dragon egg', 'a prisoner who may be innocent', 'a map tattooed on a thief', 'a bell that must not ring', 'a sword that chose the wrong owner', 'a sleeping prince'],
  villain: ['a smiling duchess', 'a failed hero', 'a necromancer with good manners', 'a talking wolf', 'the town\'s favorite uncle', 'a priest of a dead god', 'a dragon in human shape', 'a queen of thieves', 'an old friend of the party', 'a child who made a wish'],
  goal: ['wants to live forever', 'wants to end a war by winning it', 'is trying to bring somebody back', 'believes the world is a mistake', 'only wants to be loved', 'must feed something in the cellar', 'is collecting seven keys', 'wants the throne', 'plans to put out the sun', 'is paying off a very old debt'],
  weakness: ['cannot refuse a bet', 'is afraid of mirrors', 'has a brother who knows everything', 'loses all power on running water', 'trusts one person too much', 'must always tell the truth', 'keeps their heart in a box', 'has never been told no'],
  gem: ['a cloudy ruby', 'three river pearls', 'a jade frog', 'an amber bead with a wasp in it', 'a cracked sapphire', 'a silver thimble', 'a gold tooth', 'a tiny painted portrait', 'an ivory comb', 'a signet ring'],
  odd: ['a key that is always warm', 'half of a treasure map', 'a love letter, never sent', 'a jar of somebody else\'s breath', 'a tooth as long as a finger', 'a coin with your own face on it', 'a bell with no sound', 'a list of names, and yours is last', 'a doll that looks at you', 'a book in a language that changes'],
};
const TRAPS = rows(`
Pit | The floor gives way to a 15 ft drop | Dex | bludgeoning
Dart wall | Holes in the wall spit darts when a tile clicks | Dex | piercing
Swinging blade | A blade drops across the corridor and keeps swinging | Dex | slashing
Poison gas | The door seals and green gas hisses in | Con | poison
Rolling stone | A boulder fills the whole corridor and picks up speed | Dex | bludgeoning
Fire jets | Stone lion heads breathe fire in turns | Dex | fire
Falling net | A net drops, and a bell rings somewhere | Str | bludgeoning
Crushing walls | The walls move together, one foot each round | Str | bludgeoning
Lightning floor | Copper tiles spark when stepped on in the wrong order | Dex | lightning
Whispering mirror | The mirror tells you your worst memory | Wis | psychic
Flooding room | The door locks and water pours in. It is full in 5 rounds | Str | bludgeoning
Cursed chest | A ghostly hand grabs whoever opens the lid | Con | cold`).map((r) => r.split(' | '));
const PUZZLES = rows(`
Four statues hold out their hands. Each wants the thing it lost: a sword, a cup, a book and a feather. All four are somewhere in this place.
A door asks a riddle: "I have cities but no houses, rivers but no water. What am I?" The answer is a map.
A door asks a riddle: "The more you take, the more you leave behind. What are they?" The answer is footsteps.
A door asks a riddle: "I speak without a mouth and hear without ears. I come alive with wind." The answer is an echo.
Five levers and a painting of a sunset. Pull them in the order of the colors, from the ground up.
The floor is a chessboard. Only a knight's move is safe.
A scale blocks the way. It opens when both sides hold the same weight, and one side holds a skull.
Music plays from nowhere. The tune is missing its last three notes, and there is a row of bells on the wall.
A room with no exit until every torch is put out. The door can only be seen in the dark.
Two guards. One always lies and one always tells the truth. You may ask one question.
The mirror shows this room with one thing different. Make the real room match.
A river of lava and stepping stones with letters on them. The safe path spells the name on the tomb outside.`);
const ITEMS = rows(`
Lantern of Honest Light | Lies told in its light come out as smoke. Three times a day.
Boots of the Goat | You never slip, and you can climb as fast as you walk.
Thirsty Sword | A d8 sword. The first hit each day deals 2d6 more, and it sighs.
Ring of One More | Once a day, when a roll fails, roll it again.
Cloak of Moths | Once a day, turn into a cloud of moths and fly 60 ft.
Bottomless Mug | Fills with any drink you have tasted before.
Shield of Loud Regret | +1 armor. It apologizes to whoever hits it.
Needle of the North | Points to whatever you last lost.
Healer's Gloves | Any healing you do with your hands restores 1d6 more.
Rope of Good Behavior | 50 ft long. Ties, unties and climbs when asked politely.
Coin of the Crossroads | Flip it, and it always gives the more interesting answer.
Bone Whistle | Calls one friendly skeleton for ten minutes, once a day.
Helmet of Second Thoughts | You cannot be surprised or charmed while you wear it.
Pocket Door | A small brass door. Stick it to a wall and open it, once a week.
Star Arrow | One arrow that never misses and deals 6d6. It comes back at dawn.`);
const ROAD = rows(`
A broken cart blocks the road. The driver is a little too calm.
Rain, thunder and one lit window far from any village.
A traveling fair, packing up in a hurry.
A knight will let nobody pass without a duel or a good joke.
Fresh footprints walk beside the party. Nobody is making them.
An old woman sells apples. She knows all your names.
A hanging cage at the crossroads. The prisoner says it was a mistake.
Wolves follow at a distance all day and never attack.
A child asks to be walked home. Home burned down years ago.
Soldiers are checking everyone for a mark on the left hand.
A toll gate run by three kobolds in one long coat.
A shooting star lands just over the hill.`);
const TWISTS = rows(`
The person who hired you is the one behind it.
The monster is protecting something.
Somebody got here first, and is still here.
The treasure is a person.
It was a test, and somebody is watching.
The way out has closed.
Two groups want the same thing, and both are half right.
The dead one is not dead.
The clock was wrong. There is much less time.
An old enemy offers to help.
It has all happened before.
The magic only works if somebody stays behind.`);
const WEATHER = rows(`
Clear and cold. Sound carries a long way.
Thick fog. Nobody can see farther than 30 ft.
Steady rain. Tracks wash away and fires go out.
A dry wind full of dust.
Heavy heat, and thunder by evening.
Snow. Every step leaves a trail.
Perfect, which makes the old folk nervous.
A red moon. Animals will not settle.`);

export const fill = (text) => text.replace(/\{(\w+)\}/g, (_, key) => pick(LISTS[key]));
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const DICE = ['1d6', '2d6', '3d6', '5d6', '7d6'];
const coins = (tier) => (die(6) + die(6) + die(6)) * [3, 8, 20, 50, 120][tier - 1];

export function trap(tier = 1) {
  const [name, text, save, type] = pick(TRAPS);
  return { name, text: `${text}. Spot it with a ${11 + tier}. Resist with ${save}, ${11 + tier} or more. ${DICE[tier - 1]} ${type}.` };
}
// Now and then there is gear, picked for somebody in the party if it is known who they are.
export function loot(tier = 1, rich = false, party = []) {
  const found = [`${coins(tier) * (rich ? 3 : 1)} silver`, fill('{gem}')];
  if (die(10) <= (rich ? 7 : 3)) found.push(phrase(treasure(tier, party)));
  else if (die(3) === 1 || rich) found.push(pick(['a healing potion (2d4+2)', `a healing potion (${tier > 2 ? '4d4+4' : '2d4+2'})`, `a magic potion (${tier > 2 ? '2d4+2' : '1d4+1'})`, 'a potion of speed', 'a potion of luck', 'fine clothes']));
  if (die(3) === 1) found.push(fill('{odd}'));
  return `${cap(found.slice(0, -1).join(', '))} and ${found.at(-1)}.`;
}

// Each idea is a title and a line or two that can be read out or adapted.
export const IDEAS = {
  names: ['A person', () => ({ title: fill('{first} {last}'), text: fill('A {job} who {manner} and {want}.') })],
  lootroll: ['Loot', (tier) => ({ title: 'They find', text: loot(tier) })],
  item: ['Magic item', () => { const [title, text] = pick(ITEMS).split(' | '); return { title, text }; }],
  traps: ['A trap', (tier) => { const t = trap(tier); return { title: t.name, text: t.text }; }],
  puzzle: ['A puzzle', () => ({ title: 'A puzzle', text: pick(PUZZLES) })],
  quest: ['A quest', () => ({ title: 'A quest', text: fill('{first} {last}, a {job}, begs for help. Somebody must bring back {prize} from {place}. Behind it all is {villain}.') })],
  villain: ['A villain', () => ({ title: `The villain is ${pick(LISTS.villain)}`, text: fill('This one {goal}, but {weakness}.') })],
  tavern: ['A tavern', () => ({ title: fill('The {color} {thing}'), text: fill('Run by {first} {last}, who {manner}. Known for {drink}. People here say {gossip}.') })],
  shop: ['A shop', () => ({ title: fill('{last} and Daughters'), text: fill('The owner {manner}. On the shelf: {odd}, {gem} and plenty of rope. The owner {want}.') })],
  rumor: ['A rumor', () => ({ title: 'They say', text: `${cap(fill('{gossip}.'))} ${pick(['It is true.', 'It is half true.', 'It is a lie, and somebody is paying for it.'])}` })],
  road: ['On the road', () => ({ title: 'On the road', text: pick(ROAD) })],
  place: ['A place', () => ({ title: cap(pick(LISTS.place)), text: `${fill('They say {gossip}.')} ${pick(TWISTS)}` })],
  twist: ['A twist', () => ({ title: 'A twist', text: pick(TWISTS) })],
  weather: ['Weather', () => ({ title: 'Weather', text: pick(WEATHER) })],
};
