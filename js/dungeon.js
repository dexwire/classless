// Dungeon maps: a square grid of rock, floor and water, with marks on top and a
// list of rooms. Everything here works on plain data, so it is easy to save.
import { die } from './dice.js';
import { ENEMIES, WEIGHT } from './bestiary.js';
import { pick, trap, loot } from './ideas.js';

export { trap, loot };

export const SIZE = 24;
export const ROCK = '.', FLOOR = '#', WATER = '~';
export const MARKS = { door: 'Door', secret: 'Secret door', stairs: 'Stairs', trap: 'Trap', loot: 'Treasure', enemy: 'Enemy', pillar: 'Pillar', fire: 'Fire', altar: 'Altar', party: 'The party' };
const at = (x, y) => y * SIZE + x;
const uid = () => `r${die(1e9)}`;
const between = (a, b) => a + die(b - a + 1) - 1;

export const THEMES = {
  crypt: { hue: 285, pic: 'e.skeleton', name: 'Crypt', kinds: ['Undead'], water: 0, rooms: ['Guard Room|Two stone knights lean on their swords. One is empty inside.', 'Hall of Names|Every wall is covered in names. The last few are still wet.', 'Bone Store|Shelves of neatly sorted bones. One shelf is missing.', 'Chapel|A broken altar and rows of benches, all turned to face the door.', 'Embalming Room|Hooks, jars and a smell of cloves.', 'Family Tomb|Six coffins. Five are closed.', 'Mourning Room|Dry flowers that turn to follow your light.', 'Candle Room|Hundreds of candles. They were lit very recently.', 'Collapsed Tunnel|Roots hang through the ceiling and drip.'], boss: 'Throne of the Dead|A long table is set for a feast, and somebody is sitting at the far end.' },
  cave: { hue: 200, pic: 'e.giant-spider', name: 'Cave', kinds: ['Beasts', 'Monsters'], water: 0.35, rooms: ['Dripping Cave|Water falls into a pool so clear that it looks empty.', 'Mushroom Grove|Mushrooms as tall as people glow a soft blue.', 'Bat Roost|The ceiling is moving.', 'Narrow Squeeze|You have to turn sideways. Something was dragged through here.', 'Crystal Pocket|Your light comes back in a hundred colors.', 'Old Camp|A cold fire, a torn blanket and one boot.', 'Echo Chamber|Every sound comes back a little different.', 'Painted Wall|Handprints. One has six fingers.', 'Nest|Straw, fur and pieces of shell.'], boss: 'The Deep Lair|The cave opens wide. The floor is covered in bones, and the bones shift.' },
  goblins: { hue: 130, pic: 'e.goblin', name: 'Goblin hideout', kinds: ['Raiders'], water: 0.1, rooms: ['Lookout|A bell on a string, and a stool still warm.', 'Kitchen|A pot bubbles. Do not ask.', 'Bunks|Twelve hammocks tied so badly that it must be a trap.', 'Loot Pile|Forty left shoes and one good sword.', 'Beast Pen|A chewed gate, standing open.', 'War Room|A map drawn in mustard. Your village is on it.', 'Fighting Pit|Benches around a sandy ring. Somebody left their bets.', 'Prison|Three cages. One of them says "hello?"', 'Workshop|Half built machines with too many blades.'], boss: 'The Big Chair|A throne made of stolen doors, and someone very proud of it.' },
  castle: { hue: 240, pic: 't.place', name: 'Castle', kinds: ['People', 'Magic'], water: 0, rooms: ['Gatehouse|The gate is up. The chain has been cut.', 'Armory|Racks for forty spears. There are eleven.', 'Kitchen|Bread still warm, knives missing.', 'Library|One book has no dust on it.', 'Servants\' Hall|A row of bells. One is ringing.', 'Portrait Gallery|The faces have all been cut out but one.', 'Bedroom|The bed is made. There is somebody under it.', 'Chapel|Colored light falls on a stain.', 'Wine Cellar|One barrel sounds hollow.'], boss: 'Great Hall|Banners, long shadows and a voice that has been expecting you.' },
  temple: { hue: 350, pic: 't.altar', name: 'Lost temple', kinds: ['Demons', 'Magic', 'Undead'], water: 0.25, rooms: ['Hall of Steps|Worn stairs lead down to where the water starts.', 'Offering Room|Bowls of coins. A sign asks you to leave some.', 'Room of Masks|A hundred masks. One has eyes.', 'Star Room|Holes in the ceiling show stars, though it is day.', 'Priest\'s Cell|A bed, a cup and a wall of tally marks.', 'Bell Room|A bell with a rope of hair.', 'Bath|The water is warm and slightly too red.', 'Hall of Statues|You count nine. Later there are ten.', 'Scroll Room|Shelves of ash. One scroll did not burn.'], boss: 'Inner Shrine|A circle of fire burns without wood, and something in it stands up.' },
  dragon: { hue: 35, pic: 'e.dragon', name: 'Dragon\'s mountain', kinds: ['Giants and dragons', 'Raiders'], water: 0.15, rooms: ['Scorched Gate|Two iron doors, melted like candles.', 'Hall of Giants|The chairs are ten feet tall.', 'Bone Slide|A slope of old armor. The people are still in it.', 'Hot Spring|Steam hides the far side of the room.', 'Servants\' Den|Somebody has been polishing the coins.', 'Broken Forge|The hammer needs four people to lift it.', 'Egg Chamber|One warm egg, and one broken one.', 'Watch Ledge|You can see three kingdoms from here.', 'Tribute Room|Carts of gifts with polite letters.'], boss: 'The Hoard|Gold as far as your light goes. It rises and falls, slowly, like breathing.' },
};
export const themeNames = Object.keys(THEMES);
export const SIZES = { small: ['Small', 5], medium: ['Medium', 8], large: ['Large', 12] };

export const emptyMap = (name) => ({ id: uid(), name, theme: 'crypt', cells: ROCK.repeat(SIZE * SIZE), marks: {}, rooms: [] });
export const paint = (map, indexes, tile) => { const c = [...map.cells]; for (const i of indexes) c[i] = tile; map.cells = c.join(''); };
export const roomAt = (map, i) => map.rooms.find((r) => i % SIZE >= r.x && i % SIZE < r.x + r.w && Math.floor(i / SIZE) >= r.y && Math.floor(i / SIZE) < r.y + r.h);
export function box(a, b) {
  const [x1, x2] = [a % SIZE, b % SIZE].sort((m, n) => m - n);
  const [y1, y2] = [Math.floor(a / SIZE), Math.floor(b / SIZE)].sort((m, n) => m - n);
  const cells = [];
  for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) cells.push(at(x, y));
  return { x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1, cells };
}

export function addRoom(map, rect) {
  paint(map, rect.cells, FLOOR);
  const room = { id: uid(), x: rect.x, y: rect.y, w: rect.w, h: rect.h, name: `Room ${map.rooms.length + 1}`, text: '', foes: [], trap: '', loot: '', seen: false };
  map.rooms.push(room);
  return room;
}
export function erase(map, indexes) {
  paint(map, indexes, ROCK);
  for (const i of indexes) delete map.marks[i];
  map.rooms = map.rooms.filter((r) => box(at(r.x, r.y), at(r.x + r.w - 1, r.y + r.h - 1)).cells.some((i) => map.cells[i] !== ROCK));
}

// Enemies worth about "points" in all, as [id, how many] pairs.
// "most" is the strongest single enemy allowed, so a big number means more enemies
// and not one that nobody can hurt.
export function encounter(points, kinds, pool = [...ENEMIES.values()], most = Infinity) {
  const fits = pool.filter((e) => (!kinds || kinds.includes(e.kind)) && WEIGHT[e.danger] <= Math.max(1, Math.min(points, most)));
  if (!fits.length) return encounter(points, null, pool, most);
  // Prefer a handful of enemies to a crowd of tiny ones.
  const good = fits.filter((e) => WEIGHT[e.danger] * 6 >= points);
  const main = pick(good.length ? good : fits.filter((e) => e.danger === Math.max(...fits.map((f) => f.danger))));
  const n = Math.max(1, Math.min(6, between(1, Math.max(1, Math.round(points / WEIGHT[main.danger])))));
  const found = [[main.id, n]];
  const left = points - n * WEIGHT[main.danger];
  const more = fits.filter((e) => e !== main && WEIGHT[e.danger] <= left && WEIGHT[e.danger] * 5 >= left);
  if (more.length) { const second = pick(more); found.push([second.id, Math.min(5, Math.max(1, Math.floor(left / WEIGHT[second.danger])))]); }
  return found;
}

export function fillRoom(map, room, { power, tier }, boss = false) {
  const theme = THEMES[map.theme];
  const used = map.rooms.map((r) => r.name);
  const fresh = theme.rooms.filter((r) => !used.includes(r.split('|')[0]));
  const [name, text] = (boss ? theme.boss : pick(fresh.length ? fresh : theme.rooms)).split('|');
  const roll = die(10);
  Object.assign(room, { name, text, foes: [], trap: '', loot: '' });
  if (boss) Object.assign(room, { foes: encounter(power * 1.6, theme.kinds), loot: loot(tier, true) });
  else if (roll <= 5) Object.assign(room, { foes: encounter(power * (0.5 + die(6) / 10), theme.kinds), loot: die(3) === 1 ? loot(tier) : '' });
  else if (roll <= 7) { const t = trap(tier); Object.assign(room, { trap: `${t.name}. ${t.text}`, loot: die(2) === 1 ? loot(tier) : '' }); }
  else if (roll === 8) room.loot = loot(tier);
  markRoom(map, room);
}

// Puts a room's trap, treasure and enemies on the map, clear of the corners.
export function markRoom(map, room) {
  const inside = box(at(room.x, room.y), at(room.x + room.w - 1, room.y + room.h - 1)).cells;
  for (const i of inside) if (['trap', 'loot', 'enemy'].includes(map.marks[i])) delete map.marks[i];
  const label = at(room.x, room.y);
  const free = inside.filter((i) => i !== label && !map.marks[i] && map.cells[i] === FLOOR);
  for (const [has, mark] of [[room.foes.length, 'enemy'], [room.trap, 'trap'], [room.loot, 'loot']]) {
    if (has && free.length) map.marks[free.splice(die(free.length) - 1, 1)[0]] = mark;
  }
}

// The cheapest way between two rooms: follow corridors, avoid scraping walls.
function dig(map, from, to) {
  const inRoom = (i) => !!roomAt(map, i);
  const near = (i) => [1, -1, SIZE, -SIZE].some((d) => inRoom(i + d));
  const cost = new Map([[from, 0]]);
  const back = new Map();
  const open = new Set([from]);
  while (open.size) {
    let i = null;
    for (const o of open) if (i === null || cost.get(o) < cost.get(i)) i = o;
    if (i === to) break;
    open.delete(i);
    const x = i % SIZE, y = Math.floor(i / SIZE);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 1 || ny < 1 || nx >= SIZE - 1 || ny >= SIZE - 1) continue;
      const n = at(nx, ny);
      const price = cost.get(i) + (inRoom(n) ? 1.5 : map.cells[n] === FLOOR ? 1 : near(n) ? 6 : 2);
      if (price < (cost.get(n) ?? Infinity)) { cost.set(n, price); back.set(n, i); open.add(n); }
    }
  }
  const path = [];
  for (let i = to; i !== undefined; i = back.get(i)) path.unshift(i);
  const fresh = path.filter((i) => map.cells[i] === ROCK);
  paint(map, fresh, FLOOR);
  path.forEach((i, n) => {
    const crossing = !inRoom(i) && ((n && inRoom(path[n - 1])) || (n < path.length - 1 && inRoom(path[n + 1])));
    if (crossing && ![i, i + 1, i - 1, i + SIZE, i - SIZE].some((j) => ['door', 'secret'].includes(map.marks[j]))) map.marks[i] = die(12) === 1 ? 'secret' : 'door';
  });
}

export function generate({ theme, size, power, tier }) {
  const map = { ...emptyMap(`${THEMES[theme].name}`), theme };
  const wanted = SIZES[size][1];
  for (let tries = 0; tries < 1500 && map.rooms.length < wanted; tries++) {
    const big = wanted > 8 ? 5 : 6;
    const w = between(3, big), h = between(3, big), x = between(1, SIZE - w - 1), y = between(1, SIZE - h - 1);
    if (map.rooms.some((r) => x < r.x + r.w + 2 && r.x < x + w + 2 && y < r.y + r.h + 2 && r.y < y + h + 2)) continue;
    addRoom(map, box(at(x, y), at(x + w - 1, y + h - 1)));
  }
  const mid = (r) => at(r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2));
  const far = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  // Join each room to the closest one already joined, then add a shortcut.
  const joined = [map.rooms[0]];
  const waiting = map.rooms.slice(1);
  while (waiting.length) {
    const [a, b] = joined.flatMap((j) => waiting.map((w) => [j, w])).sort((p, q) => far(...p) - far(...q))[0];
    dig(map, mid(a), mid(b));
    joined.push(b);
    waiting.splice(waiting.indexOf(b), 1);
  }
  if (joined.length > 4) dig(map, mid(joined[1]), mid(joined.at(-1)));
  const [entry, ...rest] = joined;
  const last = rest.sort((a, b) => far(entry, a) - far(entry, b)).at(-1);
  map.rooms = [entry, ...rest];
  map.marks[mid(entry)] = 'stairs';
  for (const r of map.rooms) {
    if (THEMES[theme].water && r !== entry && Math.random() < THEMES[theme].water && r.w > 3 && r.h > 3) paint(map, box(at(r.x + 1, r.y + 1), at(r.x + r.w - 2, r.y + r.h - 3)).cells, WATER);
    if (r === last) map.marks[mid(r)] = theme === 'castle' || theme === 'goblins' ? 'pillar' : 'altar';
    fillRoom(map, r, { power, tier }, r === last);
  }
  Object.assign(entry, { foes: [], trap: '', seen: true });
  markRoom(map, entry);
  return map;
}
