// The places a dungeon can lead to. The first six share their rooms with the
// map maker in dungeon.js. "look" tells paint.js how to draw them.
import { THEMES } from './dungeon.js';

const LOOKS = {
  crypt: { floor: 'slab', wall: 'brick', color: '#77718a', stone: '#4b4560', pool: '#3c6b66', light: '#b9a7ff', props: 'coffin coffin bones pillar torch torch statue web skulls' },
  cave: { floor: 'rock', wall: 'rock', color: '#7d7062', stone: '#4d443b', pool: '#2f7f93', light: '#9fe8ff', props: 'rocks rocks mushroom mushroom crystal bones web stalagmite', shape: 'cave' },
  goblins: { floor: 'dirt', wall: 'rock', color: '#8d6d45', stone: '#54432f', pool: '#5b7a35', light: '#ffb35c', props: 'crate crate barrel bones tent fire rack skulls', shape: 'cave' },
  castle: { floor: 'check', wall: 'brick', color: '#9096a8', stone: '#565d70', pool: '#3a78a8', light: '#ffd58a', props: 'table chair shelf bed rug statue barrel torch torch pillar rack' },
  temple: { floor: 'mosaic', wall: 'brick', color: '#b09a6a', stone: '#6f5f41', pool: '#a03d4c', light: '#ffc46b', props: 'pillar pillar statue torch torch column rug bones' },
  dragon: { floor: 'rock', wall: 'rock', color: '#7a5648', stone: '#44302b', pool: '#ff7a1f', light: '#ff9a4a', props: 'coins bones egg rocks column skulls stalagmite coins', molten: true },
};

const place = (hue, pic, name, kinds, water, look, rooms, boss) => ({ hue, pic, name, kinds, water, look, rooms: rooms.trim().split('\n').map((s) => s.trim()), boss });

export const PLACES = {
  ...Object.fromEntries(Object.entries(THEMES).map(([k, t]) => [k, { ...t, look: LOOKS[k] }])),
  forest: place(140, 'p.forest', 'Deep forest', ['Beasts', 'Raiders'], 0.35, { floor: 'grass', wall: 'trees', color: '#6c9a45', stone: '#2f5a33', pool: '#3a8fa8', light: '#e8ffb0', props: 'tree pine bush bush rocks mushroom grass grass log', shape: 'cave', open: true }, `
    Quiet Clearing|The birds stop all at once.
    Ring of Stones|Seven stones. The grass inside the ring is shorter.
    Fallen Giant|A tree so big that somebody has carved a door in it.
    Deer Path|Hoof prints, and beside them, bare feet.
    Bramble Hollow|The thorns lean toward you, just a little.
    Old Well|A rope goes down. Something is holding the other end.
    Lantern Trees|Tiny lights hang in the branches and go out as you look at them.`, 'Heart of the Woods|The oldest tree opens one eye.'),
  swamp: place(110, 'p.swamp', 'Black swamp', ['Beasts', 'Undead', 'Monsters'], 0.8, { floor: 'mud', wall: 'trees', color: '#6d7548', stone: '#38452c', pool: '#4a6b45', light: '#c8ff9a', props: 'reeds reeds deadtree mushroom log bones grass rocks', shape: 'cave', open: true }, `
    Sinking Path|Every step makes a sound like a kiss.
    Hut on Legs|The hut has turned around since you first saw it.
    Drowned Road|Milestones stick up out of the water, counting down.
    Firefly Bank|The lights blink in a pattern. It is counting too.
    Leaning Graves|The stones tilt toward one spot.
    Rotten Pier|A boat is tied here, dry and freshly painted.`, 'The Black Pool|The water does not move, even when you throw a stone in.'),
  ice: place(220, 'p.ice', 'Frozen halls', ['Beasts', 'Magic', 'Giants and dragons'], 0.4, { floor: 'ice', wall: 'rock', color: '#b7d6e6', stone: '#6f93ad', pool: '#3f7fb0', light: '#d5f3ff', props: 'icicle icicle crystal rocks bones column statue', shape: 'cave' }, `
    Blue Corridor|There are shapes in the ice. One has its hand up.
    Snowed-in Camp|The tents are full of snow, and the beds are made.
    Singing Ice|The floor hums when you walk. It stops a moment after you do.
    Mirror Lake|Your reflection arrives late.
    Wind Gate|The wind says a name. Not yours, luckily.
    Mammoth Wall|A frozen beast, bigger than a church, with a spear in its side.`, 'The White Throne|A chair of ice, and breath in the air beside it.'),
  desert: place(70, 'p.desert', 'Buried city', ['Undead', 'Beasts', 'Magic'], 0.12, { floor: 'sand', wall: 'brick', color: '#dcb873', stone: '#9c7746', pool: '#2f9aa0', light: '#ffe2a0', props: 'cactus column column bones statue rocks jar jar skulls' }, `
    Half a Street|Doors open onto sand. One opens onto a kitchen.
    Hall of Jars|Forty jars. One of them breathes.
    Sun Court|A sundial that shows a different time from the sun.
    Glass Dunes|Lightning has turned the sand to green glass.
    Scribe House|Clay tablets of complaints about a neighbor.
    Dry Fountain|Coins at the bottom, all with the same worried face.`, 'Tomb of the Sun Queen|Gold walls, a stone lid, and the lid is moving.'),
  sewer: place(150, 'p.sewer', 'Under the city', ['Beasts', 'People', 'Monsters'], 0.7, { floor: 'slab', wall: 'brick', color: '#76806a', stone: '#475041', pool: '#6b8a2f', light: '#e5f07a', props: 'barrel crate web bones rocks torch mushroom pillar' }, `
    Main Drain|It is louder than you expected, and warmer.
    Smugglers' Shelf|Crates marked "Turnips". They clink.
    Rat Parliament|Nine rats in a circle. They look up, annoyed.
    Lost and Found|Everything the city ever dropped: rings, keys, a wooden leg.
    Bricked-up Door|Fresh mortar, and scratching behind it.
    Beggars' Hall|A long table, candles, and rules written on the wall.`, 'The Great Junction|Six tunnels meet, and something fills the middle.'),
  tavern: place(30, 'p.tavern', 'Tavern and town', ['People', 'Raiders'], 0, { floor: 'plank', wall: 'wood', color: '#a9773f', stone: '#66431f', pool: '#8a5a22', light: '#ffc870', props: 'table table chair chair barrel barrel shelf rug bed fire' }, `
    Common Room|The music stops. Then somebody laughs, and it starts again.
    Cellar|One barrel has a keyhole.
    Room Number Seven|The guest paid for a month and has never been seen.
    Back Alley|A cat, a locked door and a very nervous man.
    Card Table|The pot is a deed to a castle.
    Attic|Forty years of forgotten luggage.
    Kitchen|The cook is crying, and it is not the onions.`, 'The Owner\'s Office|A big desk, two guards and a contract with your name on it.'),
  ship: place(210, 'p.ship', 'Ship at sea', ['People', 'Monsters'], 0, { floor: 'plank', wall: 'wood', color: '#9a7a55', stone: '#5a3f28', pool: '#256a9c', light: '#ffdc9a', props: 'barrel crate crate cannon rope mast barrel table coins' }, `
    Main Deck|The wheel turns by itself, gently, like someone humming.
    Cargo Hold|Crates from a port that burned down years ago.
    Galley|Soup still warm, bowls for thirty. You have met six people.
    Captain's Cabin|The last page of the log is dated tomorrow.
    Gun Deck|One cannon is loaded. It points inward.
    Hammocks|They swing together, though the sea is calm.`, 'The Bow|Something has climbed over the rail, and it is still climbing.'),
  stars: place(300, 'p.stars', 'Between the stars', ['Magic', 'Demons', 'Monsters'], 0.45, { floor: 'glass', wall: 'void', color: '#5a4f9a', stone: '#2c2560', pool: '#120e33', light: '#ff9af0', props: 'orb orb crystal column pillar statue shelf', chasm: true }, `
    Floating Stair|The steps arrive as you need them. Mostly.
    Room Without a Floor|There is glass. You check twice.
    Library of Unwritten Books|One has your name on it, and a last page.
    Clock Garden|Every flower opens at a different hour. One opens at yours.
    The Waiting Room|Chairs, a bell and a sign: "They know you are here."
    Moon Balcony|The moon is close enough to touch, and slightly warm.`, 'The Last Door|It stands alone in the dark. Something knocks from the other side.'),
};
export const placeNames = Object.keys(PLACES);
