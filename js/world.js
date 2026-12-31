// The dungeon crawl itself: rooms that are built as the party explores, and the
// turns, steps, attacks and abilities that happen in them. The dungeon master's
// device runs all of this. Players' devices only ask for things and draw what
// they are allowed to see. Everything is plain data, so it can be saved and sent.
import { PLACES, placeNames } from './places.js';
import { xpFor } from './bestiary.js';
import { encounter } from './dungeon.js';
import { trap, loot, pick, IDEAS } from './ideas.js';
import { ABILITIES, DISCIPLINES } from './traits.js';
import { RACES } from './sigil.js';
import { enemy } from './campaign.js';
import { newId, num, str, safeId, clean, cleanItem } from './store.js';
import * as V from './decide.js';
import { clean as cleanAtlas } from './atlas.js';
import { gifts, powerOf, petOf } from './powers.js';
import * as R from './rules.js';
import * as G from './goods.js';
import { drinking } from './gear.js';
import * as D from './dice.js';

export const STYLES = { ink: 'Ink map', painted: 'Painted', anime: 'Anime', pixel: 'Pixel' };
export const SHAPES = { rect: 'Square', cave: 'Rough', round: 'Round', cross: 'Cross', ell: 'Corner', island: 'Island', bridge: 'Bridge', hall: 'Corridor' };
export const SIZES = { small: ['Small', 5, 6], medium: ['Medium', 7, 9], large: ['Large', 10, 13] };
export const INSIDE = { surprise: 'Surprise me', easy: 'Easy fight', fair: 'Fair fight', hard: 'Hard fight', boss: 'Boss', trap: 'Trap', treasure: 'Treasure', rest: 'Safe rest', puzzle: 'Something odd', empty: 'Nothing' };
// b: blocks the way. use: what a player can do with it. glow: gives off light.
export const PROPS = {
  chest: { name: 'Chest', b: 1, use: 'Open the chest' }, fountain: { name: 'Fountain', b: 1, use: 'Drink from the fountain' }, altar: { name: 'Altar', b: 1, use: 'Touch the altar', glow: 1 },
  shelf: { name: 'Bookshelf', b: 1, use: 'Search the shelves' }, fire: { name: 'Fire', b: 1, use: 'Rest by the fire', glow: 1 }, lever: { name: 'Lever', b: 1, use: 'Pull the lever' },
  crate: { name: 'Crate', b: 1, use: 'Break the crate' }, barrel: { name: 'Barrel', b: 1, use: 'Break the barrel' }, jar: { name: 'Jar', b: 1, use: 'Break the jar' }, coins: { name: 'Coins', use: 'Take the coins' },
  stairs: { name: 'Stairs down', use: 'Go down the stairs' }, up: { name: 'Stairs up', use: 'Go up the stairs' }, trapdoor: { name: 'Trap door', use: 'Climb down the trap door' }, ladder: { name: 'Ladder up', use: 'Climb up the ladder' }, portal: { name: 'Door to elsewhere', use: 'Go through the door' }, exit: { name: 'Way out', use: 'Leave for the world map', glow: 1 },
  torch: { name: 'Torch', b: 1, glow: 1 }, crystal: { name: 'Crystal', b: 1, glow: 1 }, orb: { name: 'Star', b: 1, glow: 1 }, mushroom: { name: 'Mushrooms', glow: 1 },
  coffin: { name: 'Coffin', b: 1 }, pillar: { name: 'Pillar', b: 1 }, column: { name: 'Broken column', b: 1 }, statue: { name: 'Statue', b: 1 }, table: { name: 'Table', b: 1 }, chair: { name: 'Chair' }, bed: { name: 'Bed', b: 1 }, rack: { name: 'Weapon rack', b: 1 }, tent: { name: 'Tent', b: 1 },
  rocks: { name: 'Rocks', b: 1 }, stalagmite: { name: 'Stalagmite', b: 1 }, icicle: { name: 'Ice spike', b: 1 }, tree: { name: 'Tree', b: 1 }, pine: { name: 'Pine', b: 1 }, deadtree: { name: 'Dead tree', b: 1 }, bush: { name: 'Bush' }, log: { name: 'Log', b: 1 }, cactus: { name: 'Cactus', b: 1 },
  cannon: { name: 'Cannon', b: 1 }, mast: { name: 'Mast', b: 1 }, egg: { name: 'Egg', b: 1 }, rug: { name: 'Rug' }, web: { name: 'Web' }, bones: { name: 'Bones' }, skulls: { name: 'Skulls' }, grass: { name: 'Tall grass' }, reeds: { name: 'Reeds' }, rope: { name: 'Rope' },
};
// Ways off this floor: how many floors down they lead, and what stands at the other end to come back by.
const WAYS = { stairs: [1, 'up'], up: [-1, 'stairs'], trapdoor: [1, 'ladder'], ladder: [-1, 'trapdoor'], portal: [0, 'portal'] };
export const floorName = (n) => (n > 0 ? `floor ${n}` : `${1 - n} floor${n ? 's' : ''} up`);
export const HERO_COLORS = [200, 25, 140, 310, 85, 260, 0, 170];
const WALL = '.', FLOOR = '#', POOL = '~', RUBBLE = ':';
const DIRS = { e: [1, 0], w: [-1, 0], s: [0, 1], n: [0, -1] };
const BACK = { e: 'w', w: 'e', n: 's', s: 'n' };
const at = (x, y) => `${x},${y}`;
const between = (a, b) => a + D.die(b - a + 1) - 1;
const shuffle = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = D.die(i + 1) - 1; [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const far = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const REACH = 12;

// ---------- Reading the grid ----------

// Looking things up by square. Rebuilt for each action, which is quick because
// a floor is a few thousand squares at most.
export function grid(w, seenOnly = false) {
  const cells = new Map();
  for (const r of w.rooms) if (!seenOnly || r.seen) r.rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== WALL) cells.set(at(r.x + i, r.y + j), { t: row[i], room: r }); });
  const doors = new Map(w.doors.map((d) => [at(d.x, d.y), d]));
  const solid = new Set(w.props.filter((p) => PROPS[p.k].b && !(p.used && ['crate', 'barrel', 'jar'].includes(p.k))).map((p) => at(p.x, p.y)));
  return { cells, doors, solid };
}
const open = (g, x, y) => {
  const d = g.doors.get(at(x, y));
  if (d) return d.state === 'open';
  const c = g.cells.get(at(x, y));
  return !!c && c.t !== POOL && !g.solid.has(at(x, y));
};
const alive = (u) => !u.out;
// Heroes and whoever fights beside them are on one side, enemies on the other.
const foeOf = (u) => u.kind === 'foe';
const ours = (w, all = false) => w.units.filter((u) => u.kind === 'hero' && (all || upright(u)));
const own = (w, u) => (u.kind === 'hero' && w.sheets[u.charId] ? gifts(w.sheets[u.charId]) : NONE);
const NONE = gifts({ owned: [] });
export const upright = (u) => alive(u) && u.hp > 0;
// Somebody standing comes before somebody lying on the same square.
export const unitAt = (w, x, y) => { const here = w.units.filter((u) => alive(u) && u.x === x && u.y === y); return here.find((u) => u.hp > 0) || here[0]; };
export const roomOf = (w, u) => w.rooms.find((r) => r.rows[u.y - r.y]?.[u.x - r.x] && r.rows[u.y - r.y][u.x - r.x] !== WALL) || null;

// In an open doorway you stand between rooms, and both sides can see you.
export const shown = (w, o) => { const r = roomOf(w, o); return r ? r.seen : w.doors.some((d) => d.x === o.x && d.y === o.y && d.state === 'open'); };

// Every square a unit can get to, with the number of steps and the way back.
export function reach(w, u, steps = Infinity, g = grid(w, u.kind === 'hero')) {
  const easy = own(w, u);
  const found = new Map([[at(u.x, u.y), { x: u.x, y: u.y, n: 0, from: null }]]);
  const block = new Map(w.units.filter((o) => alive(o) && o !== u).map((o) => [at(o.x, o.y), o]));
  let edge = [found.get(at(u.x, u.y))];
  while (edge.length) {
    const next = [];
    for (const c of edge) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = c.x + dx, y = c.y + dy, k = at(x, y);
      if (found.has(k) || !open(g, x, y)) continue;
      // No squeezing diagonally past a corner or through a doorway.
      if (dx && dy && (!open(g, c.x, y) || !open(g, x, c.y) || g.doors.has(k) || g.doors.has(at(c.x, c.y)))) continue;
      const who = block.get(k);
      if (who && foeOf(who) !== foeOf(u) && who.hp > 0 && !easy.through) continue;
      const cost = c.n + (g.cells.get(k)?.t === RUBBLE && !easy.rubble && !fxOf(u, 'rubble') ? 2 : 1);
      if (cost > steps) continue;
      const step = { x, y, n: cost, from: c, taken: !!who && who.hp > 0 };
      found.set(k, step);
      next.push(step);
    }
    edge = next;
  }
  return found;
}
// The square to stop on when walking toward somebody as far as steps allow.
export function toward(w, u, targets, steps, g = grid(w, u.kind === 'hero')) {
  const ways = [...reach(w, u, Infinity, g).values()].filter((c) => !c.taken);
  let best = null;
  for (const c of ways) if (targets.some((t) => far(t, c) === 1) && (!best || c.n < best.n)) best = c;
  if (!best) for (const c of ways) if (!best || far(targets[0], c) < far(targets[0], best)) best = c;
  while (best && (best.n > steps || best.taken)) best = best.from;
  return best?.n ? best : null;
}
const pathTo = (c) => { const p = []; for (let s = c; s; s = s.from) p.unshift([s.x, s.y]); return p; };

export function sees(w, a, b, g = grid(w)) {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 1; i < n; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / n), y = Math.round(a.y + ((b.y - a.y) * i) / n);
    const d = g.doors.get(at(x, y));
    if (d ? d.state !== 'open' : !g.cells.has(at(x, y))) return false;
  }
  return true;
}

// ---------- Making rooms ----------

function shapeOf(shape, w, h) {
  const mid = [(w - 1) / 2, (h - 1) / 2];
  const rows = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
    if (shape === 'round') return ((x - mid[0]) / (w / 2)) ** 2 + ((y - mid[1]) / (h / 2)) ** 2 <= 1.02 ? FLOOR : WALL;
    if (shape === 'cross') return Math.abs(x - mid[0]) <= w / 5 || Math.abs(y - mid[1]) <= h / 5 ? FLOOR : WALL;
    if (shape === 'ell') return x < w / 2 || y >= h / 2 ? FLOOR : WALL;
    if (shape === 'island') return x > 0 && y > 0 && x < w - 1 && y < h - 1 && (x === 1 || y === 1 || x === w - 2 || y === h - 2) && w > 5 && h > 5 ? POOL : FLOOR;
    if (shape === 'bridge') return w > h ? (Math.abs(y - mid[1]) < 1 || x === 0 || x === w - 1 ? FLOOR : POOL) : (Math.abs(x - mid[0]) < 1 || y === 0 || y === h - 1 ? FLOOR : POOL);
    return FLOOR;
  }));
  if (shape === 'cave') {
    // Bite uneven pieces out of the edge.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y);
      const corner = Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y);
      if (corner < 1 || (corner < 2 && D.die(3) > 1) || (edge === 0 && D.die(4) === 1)) rows[y][x] = WALL;
    }
  }
  if (shape === 'island') { rows[Math.round(mid[1])][1] = FLOOR; rows[Math.round(mid[1])][w - 2] = FLOOR; }
  return rows;
}
// Digs a straight way from one square of a room to its middle, so no part is cut off.
function join(rows, x, y) {
  const mx = Math.floor(rows[0].length / 2), my = Math.floor(rows.length / 2);
  let [cx, cy] = [x, y];
  rows[cy][cx] = FLOOR;
  while (cx !== mx || cy !== my) {
    if (Math.abs(cx - mx) >= Math.abs(cy - my)) cx += Math.sign(mx - cx); else cy += Math.sign(my - cy);
    rows[cy][cx] = FLOOR;
  }
}
const around = (x, y) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => at(x + dx, y + dy)));

// How much one character can take on, by XP put to use. It grows with every
// few XP rather than only at a new rank, so the next dungeon is always a match.
const MIGHT = [[0, 0.8], [6, 1.1], [15, 2], [40, 4.5], [80, 10], [130, 17], [260, 30]];
export function might(xp) {
  const i = Math.max(1, MIGHT.findIndex(([x]) => x > xp)), [[x0, y0], [x1, y1]] = xp >= 260 ? MIGHT.slice(-2) : MIGHT.slice(i - 1, i + 1);
  return y0 + ((Math.min(xp, 400) - x0) / (x1 - x0)) * (y1 - y0);
}
const crew = (w) => w.units.filter((u) => u.kind === 'hero' && w.sheets[u.charId]).map((u) => w.sheets[u.charId]);
export function power(w) {
  // XP that is not spent yet counts for half: it is strength they could have.
  const worth = w.units.filter((u) => u.kind === 'hero' && w.sheets[u.charId]).map((u) => { const ch = w.sheets[u.charId]; return R.derive(ch).spent + ch.xp / 2; });
  const n = worth.length;
  if (!n) return { power: 4, tier: 1, most: 4 };
  const mean = worth.reduce((s, x) => s + x, 0) / n;
  return { power: worth.reduce((s, x) => s + might(x), 0), tier: [15, 40, 80, 130].filter((x) => mean >= x).length + 1, most: might(Math.max(...worth)) * 2 + n / 2 };
}
const TARGET = { easy: 0.5, fair: 1, hard: 1.7, boss: 1.5 };
// In a game the app runs, a dungeon starts gently and gets harder on the way to
// its boss, and each one the party has cleared makes the next a little harder.
export const pace = (w) => (w.auto.rooms ? (0.5 + 0.35 * Math.min(1, w.rooms.length / Math.max(2, w.goal))) * (1 + 0.05 * Math.min(6, w.won)) : 1);

// Works out one possible room behind a door without adding it to the world.
export function plan(w, door, { place = w.place, size = 'medium', shape = '', inside = 'surprise', not = [], ways = null } = {}) {
  const p = PLACES[place] || PLACES.crypt;
  const [dx, dy] = door ? DIRS[door.dir] : [0, 0];
  const g = grid(w);
  const waiting = new Map(w.doors.filter((d) => !d.to && d !== door).map((d) => [at(d.x, d.y), d]));
  if (inside === 'surprise') inside = pick(['easy', 'fair', 'fair', 'hard', 'trap', 'treasure', 'treasure', 'puzzle', 'rest', 'empty']);
  const natural = p.look.shape === 'cave' ? ['cave', 'cave', 'cave', 'round', 'island'] : ['rect', 'rect', 'rect', 'cross', 'ell', 'round', 'island', 'bridge', 'hall'];
  for (let tries = 0; tries < 60; tries++) {
    const step = Math.floor(tries / 15);
    const sizes = ['large', 'medium', 'small'];
    const [, lo, hi] = SIZES[sizes[Math.min(2, sizes.indexOf(size) + step)]];
    let form = shape && step < 2 ? shape : step > 2 ? 'rect' : pick(natural);
    // Fights and treasure need more space than a corridor has.
    if (form === 'hall' && !shape && (TARGET[inside] || inside === 'treasure')) form = 'rect';
    let [cw, ch] = step > 2 ? [3, 3] : [between(lo, hi), between(lo, hi)];
    if (form === 'hall') { const long = between(5, 9); [cw, ch] = (door ? dx : D.die(2) === 1) ? [long, 2] : [2, long]; }
    if (form === 'bridge' && Math.min(cw, ch) < 4) form = 'rect';
    const rows = shapeOf(form, cw, ch);
    // Slide the room along until its edge meets the door.
    let ox = 0, oy = 0, ex, ey;
    if (door) {
      const slide = dx ? ch : cw;
      const off = form === 'bridge' || form === 'cross' ? Math.floor(slide / 2) : between(0, slide - 1);
      ex = dx > 0 ? 0 : dx < 0 ? cw - 1 : off;
      ey = dy > 0 ? 0 : dy < 0 ? ch - 1 : off;
      ox = door.x + dx - ex; oy = door.y + dy - ey;
      join(rows, ex, ey);
    } else join(rows, 0, Math.floor(ch / 2));
    const mine = new Map();
    rows.forEach((row, y) => row.forEach((t, x) => { if (t !== WALL) mine.set(at(ox + x, oy + y), t); }));
    let fits = true;
    const links = [];
    for (const k of mine.keys()) {
      const [x, y] = k.split(',').map(Number);
      if (around(x, y).some((n) => g.cells.has(n) || (g.doors.has(n) && n !== at(door?.x, door?.y) && !waiting.has(n)))) { fits = false; break; }
    }
    if (!fits) continue;
    // Doors that already pointed here lead into this room as well.
    for (const d of waiting.values()) {
      const [ax, ay] = DIRS[d.dir];
      const lands = at(d.x + ax, d.y + ay);
      if (mine.has(lands)) { links.push(d.id); const [lx, ly] = lands.split(',').map(Number); join(rows, lx - ox, ly - oy); }
      else if (mine.has(at(d.x, d.y)) || around(d.x, d.y).some((n) => mine.has(n))) { fits = false; break; }
    }
    if (!fits) continue;
    // New ways out, on any side that still has space behind it.
    const exits = [];
    const wanted = inside === 'boss' ? 0 : ways !== null ? ways : form === 'hall' ? between(1, 2) : w.rooms.length < 2 ? between(2, 3) : between(1, 3);
    const spots = shuffle([...mine.keys()].flatMap((k) => {
      const [x, y] = k.split(',').map(Number);
      return Object.entries(DIRS).filter(([dir]) => !door || dir !== BACK[door.dir]).map(([dir, [ax, ay]]) => ({ x: x + ax, y: y + ay, dir, ix: x - ox, iy: y - oy }));
    }));
    for (const e of spots) {
      if (exits.length >= wanted) break;
      const [ax, ay] = DIRS[e.dir];
      const side = [at(e.x + ay, e.y + ax), at(e.x - ay, e.y - ax), at(e.x, e.y)];
      if (side.some((k) => mine.has(k) || g.cells.has(k) || g.doors.has(k))) continue;
      // Leave room for at least a small chamber behind it.
      let clear = true;
      for (let n = 1; n <= 5 && clear; n++) for (let s = -2; s <= 2; s++) { const k = at(e.x + ax * n + ay * s, e.y + ay * n + ax * s); if (g.cells.has(k) || g.doors.has(k) || (n < 4 && mine.has(k))) { clear = false; break; } }
      if (!clear || exits.some((o) => far(o, e) < 4) || (door && far(door, e) < 2)) continue;
      join(rows, e.ix, e.iy);
      exits.push(e);
    }
    if (door) join(rows, ex, ey);
    const wet = p.water && !['island', 'bridge', 'hall'].includes(form) && Math.random() < p.water && cw > 4 && ch > 4;
    if (wet) puddle(rows, exits, door ? [ex, ey] : null);
    const names = [...w.rooms.map((r) => r.name), ...not];
    const fresh = p.rooms.filter((r) => !names.includes(r.split('|')[0]));
    const [name, text] = (inside === 'boss' ? p.boss : form === 'hall' ? 'Corridor|It bends just enough that you cannot see the end.' : pick(fresh.length ? fresh : p.rooms)).split('|');
    const room = { id: newId(), place, inside, name, text, x: ox, y: oy, rows: rows.map((r) => r.join('')), seen: false, trap: null };
    return fill(w, { room, links, exits: exits.map(({ x, y, dir }) => ({ id: newId(), x, y, dir, from: room.id, to: null, state: D.die(9) === 1 ? 'locked' : 'shut' })), props: [], foes: [] }, door);
  }
  return null;
}
function puddle(rows, exits, entry) {
  const h = rows.length, w = rows[0].length;
  const [cx, cy, rad] = [between(1, w - 2), between(1, h - 2), 1.2 + Math.random() * 1.6];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (rows[y][x] === FLOOR && Math.hypot(x - cx, (y - cy) * 1.2) < rad) rows[y][x] = POOL;
  for (const e of exits) join(rows, e.ix, e.iy);
  if (entry) join(rows, ...entry);
  // Ground that the water cut off goes under too, so nothing ever stands out of reach.
  const lands = [], seen = new Set();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (rows[y][x] !== FLOOR || seen.has(at(x, y))) continue;
    const land = [[x, y]]; seen.add(at(x, y));
    for (const [i, j] of land) for (const [ax, ay] of Object.values(DIRS)) if (rows[j + ay]?.[i + ax] === FLOOR && !seen.has(at(i + ax, j + ay))) { seen.add(at(i + ax, j + ay)); land.push([i + ax, j + ay]); }
    lands.push(land);
  }
  for (const land of lands.sort((a, b) => b.length - a.length).slice(1)) if (!land.some(([x, y]) => exits.some((e) => e.ix === x && e.iy === y) || (entry && entry[0] === x && entry[1] === y))) for (const [x, y] of land) rows[y][x] = POOL;
}

// Furniture, enemies, traps and treasure for a planned room.
function fill(w, plan, door) {
  const { room } = plan;
  const p = PLACES[room.place];
  const { power: strength, tier, most } = power(w);
  const cells = [];
  room.rows.forEach((row, y) => [...row].forEach((t, x) => { if (t === FLOOR) cells.push({ x: room.x + x, y: room.y + y }); }));
  const floor = new Set(cells.map((c) => at(c.x, c.y)));
  const gates = [...plan.exits, ...(door ? [door] : []), ...w.doors.filter((d) => plan.links.includes(d.id))];
  const mid = { x: room.x + Math.floor(room.rows[0].length / 2), y: room.y + Math.floor(room.rows.length / 2) };
  const used = new Set();
  // The straight ways between doors stay clear, so furniture never seals a room.
  for (const d of gates) for (const c of cells) if (far(c, d) <= 1) used.add(at(c.x, c.y));
  const solid = new Set();
  const connected = () => {
    const start = cells.find((c) => gates[0] && far(c, gates[0]) <= 1 && (c.x === gates[0].x || c.y === gates[0].y)) || cells.find((c) => !solid.has(at(c.x, c.y)));
    const seen = new Set([at(start.x, start.y)]);
    const todo = [start];
    while (todo.length) { const c = todo.pop(); for (const [ax, ay] of Object.values(DIRS)) { const k = at(c.x + ax, c.y + ay); if (floor.has(k) && !solid.has(k) && !seen.has(k)) { seen.add(k); todo.push({ x: c.x + ax, y: c.y + ay }); } } }
    return seen.size === floor.size - solid.size;
  };
  const edge = (c) => Object.values(DIRS).some(([ax, ay]) => !floor.has(at(c.x + ax, c.y + ay)));
  const spot = (want) => shuffle(cells).sort((a, b) => want(b) - want(a)).filter((c) => !used.has(at(c.x, c.y)));
  const put = (k, want = () => 0, more = {}) => {
    for (const c of spot(want).slice(0, 8)) {
      const key = at(c.x, c.y);
      if (PROPS[k].b) { solid.add(key); if (!connected()) { solid.delete(key); continue; } }
      used.add(key);
      const prop = { id: newId(), k, ...c, used: false, ...more };
      plan.props.push(prop);
      return prop;
    }
    return null;
  };
  const near = (c) => -far(c, mid), back = (c) => (door ? far(c, door) : near(c));
  const area = cells.length;
  if (room.inside === 'boss') { put(w.auto.rooms ? 'exit' : pick(['stairs', 'stairs', 'trapdoor']), back); put(pick(['altar', 'statue', 'coins']), back); put('chest', back, { loot: loot(tier, true, crew(w)) }); }
  if (room.inside === 'treasure') { put('chest', back, { loot: loot(tier, D.die(4) === 1, crew(w)) }); if (D.die(3) === 1) put('coins'); }
  if (room.inside === 'rest') { put('fire', near); if (D.die(2) === 1) put('fountain'); }
  if (room.inside === 'puzzle') { put(pick(['altar', 'fountain', 'shelf']), near); put(pick(['shelf', 'chest', 'lever', 'statue']), back, { loot: loot(tier, false, crew(w)) }); }
  if (room.inside === 'trap' || (room.inside === 'treasure' && D.die(3) === 1)) {
    const t = trap(tier);
    const n = (re, d) => +(t.text.match(re)?.[1] || d);
    const c = spot((q) => -far(q, mid))[0];
    if (c) room.trap = { name: t.name, text: t.text, x: c.x, y: c.y, r: area > 40 ? 1 : 0, find: n(/Spot it with an? (\d+)/, 12), dc: n(/, (\d+) or more/, 12), save: (t.text.match(/Resist with (\w{3})/)?.[1] || 'Dex').toLowerCase(), dmg: t.text.match(/(\d+d\d+)/)?.[1] || '1d6', type: t.text.match(/\d+d\d+ (\w+)/)?.[1] || 'damage', found: false, done: false };
    if (room.inside === 'trap' && D.die(2) === 1) put('chest', back, { loot: loot(tier, false, crew(w)) });
  }
  // Something hidden, for whoever looks closely.
  if (!['boss', 'trap'].includes(room.inside) && w.rooms.length && D.die(4) === 1) { const c = spot((q) => (edge(q) ? 1 : 0))[0]; if (c) room.secret = { x: c.x, y: c.y, dc: 11 + D.die(5), loot: loot(tier, D.die(3) === 1, crew(w)), found: false }; }
  if (['easy', 'fair', 'hard'].includes(room.inside) && D.die(3) === 1) put('chest', back, { loot: loot(tier, false, crew(w)) });
  const kinds = p.look.props.split(' ');
  const amount = room.inside === 'empty' ? 2 : Math.round(area / 6);
  for (let i = 0; i < amount; i++) {
    const k = pick(kinds);
    put(k, ['torch', 'shelf', 'bed', 'rack', 'web', 'barrel', 'crate', 'tree', 'pine'].includes(k) ? (c) => (edge(c) ? 1 : 0) : k === 'rug' || k === 'table' || k === 'mast' ? near : () => 0);
  }
  if (TARGET[room.inside]) {
    const found = encounter(strength * TARGET[room.inside] * pace(w), p.kinds, undefined, w.auto.rooms ? most : Infinity);
    let boss = room.inside === 'boss';
    for (const [ref, n] of found) for (let i = 0; i < n && plan.foes.length < 12; i++) {
      const c = spot(back)[between(0, 3)] || spot(back)[0];
      if (!c) break;
      used.add(at(c.x, c.y));
      plan.foes.push({ ref, boss, ...c });
      boss = false;
    }
  }
  return plan;
}

export function build(w, door, p) {
  // One way out in a while is hidden, as long as there is another.
  if (w.auto.rooms && p.exits.length > 1 && D.die(3) === 1) Object.assign(p.exits.at(-1), { hidden: true, secret: true, state: 'shut' });
  w.rooms.push(p.room);
  w.doors.push(...p.exits);
  w.props.push(...p.props);
  if (door) door.to = p.room.id;
  for (const d of w.doors) if (p.links.includes(d.id)) d.to = p.room.id;
  for (const f of p.foes) addFoe(w, f.ref, f, f.boss);
  if (w.ask && w.ask.door === door?.id) w.ask = null;
  return p.room;
}
// Three different ideas for what is behind a door.
export function ideas(w, door, opts = {}) {
  const inside = opts.inside && opts.inside !== 'surprise' ? [opts.inside, opts.inside, opts.inside] : [pick(['easy', 'fair', 'hard']), pick(['trap', 'puzzle', 'treasure']), pick(['treasure', 'rest', 'empty', 'puzzle'])];
  const sizes = opts.size ? [opts.size, opts.size, opts.size] : shuffle(['small', 'medium', 'large']);
  const found = [];
  inside.forEach((x, i) => { const p = plan(w, door, { ...opts, inside: x, size: sizes[i], not: found.map((f) => f.room.name) }); if (p) found.push(p); });
  return found;
}

export function newWorld({ name = 'The descent', place = 'crypt', style = 'painted' } = {}) {
  const w = { v: 1, id: newId(), name, place, style, floor: 1, goal: between(5, 7), done: false, won: 0, level: newId(), floors: [], rooms: [], doors: [], props: [], units: [], sheets: {}, mode: 'explore', round: 0, turn: null, order: [], log: [], n: 0, ask: null, scene: null, atlas: null, vote: null, hands: null, agreed: null, away: [], auto: { rooms: false, foes: true, votes: true }, grid: true, dark: true, code: '', started: Date.now() };
  first(w);
  return w;
}
function first(w) {
  const p = plan(w, null, { size: 'medium', shape: 'rect', inside: 'empty' });
  build(w, null, p).seen = true;
  p.room.inside = 'start';
}
// Leaves for a new place. A door there leads back here.
export function travel(w, place) { leave(w, null, 'portal', place); }

// The party goes to another floor. The one it leaves is kept as it is, enemies and
// all, and every way in is also the way back.
const KEEP = 40;
function leave(w, way, kind, place = w.place) {
  const [down, back] = WAYS[kind];
  const from = { level: w.level, prop: way?.id || null };
  const next = w.floors.find((f) => f.level === way?.to?.level);
  const { level, floor, rooms, doors, props } = w;
  const party = w.units.filter((u) => !foeOf(u));
  const here = { level, place: w.place, floor, rooms, doors, props, units: w.units.filter(foeOf) };
  w.floors = [...w.floors.filter((f) => f !== next), here].slice(-KEEP);
  Object.assign(w, next || { level: newId(), place, floor: floor + down, rooms: [], doors: [], props: [], units: [] }, { mode: 'explore', round: 0, turn: null, order: [], ask: null, vote: null, agreed: null });
  if (!next) { w.goal = Math.max(2, w.goal - rooms.length); first(w); }
  let end = next && w.props.find((p) => p.id === way.to.prop);
  if (!end) { end = { id: newId(), k: back, ...wayIn(w), used: false }; w.props.push(end); }
  end.to = from;
  if (way) way.to = { level: w.level, prop: end.id };
  for (const u of party) u.x = null;
  w.units = [...party, ...w.units];
  for (const u of party) Object.assign(u, freeNear(w, end, 8, end) || freeNear(w, end, 99) || { x: end.x, y: end.y });
  say(w, '', `The party ${next ? 'is back' : 'arrives'}. ${PLACES[w.place].name}, ${floorName(w.floor)}.`, { tone: 'scene' });
}
// A free square by the wall of the first room, away from its doors.
function wayIn(w) {
  const room = w.rooms[0], g = grid(w), found = [];
  for (const [k, cell] of g.cells) {
    const [x, y] = k.split(',').map(Number);
    if (cell.room !== room || !open(g, x, y) || w.props.some((p) => p.x === x && p.y === y)) continue;
    const walls = Object.values(DIRS).filter(([ax, ay]) => !g.cells.has(at(x + ax, y + ay))).length;
    const door = w.doors.some((d) => far(d, { x, y }) <= 1);
    found.push({ x, y, n: (door ? -9 : 0) + Math.min(walls, 1) * 2 + (g.cells.has(at(x, y - 1)) ? 0 : 1) - Math.hypot(x - middle(room).x, y - middle(room).y) / 9 });
  }
  const best = found.sort((a, b) => b.n - a.n)[0] || middle(room);
  return { x: best.x, y: best.y };
}
const middle = (r) => ({ x: r.x + Math.floor(r.rows[0].length / 2), y: r.y + Math.floor(r.rows.length / 2) });

// ---------- Units ----------

function freeNear(w, c, max = 8, not = null) {
  const g = grid(w);
  let best = null;
  for (const [k, cell] of g.cells) {
    const [x, y] = k.split(',').map(Number);
    if (!open(g, x, y) || unitAt(w, x, y) || (not && not.x === x && not.y === y) || (cell.room.trap && !cell.room.trap.done && far(cell.room.trap, { x, y }) <= cell.room.trap.r)) continue;
    const n = Math.hypot(x - c.x, y - c.y);
    if (n <= max && (!best || n < best.n)) best = { x, y, n };
  }
  return best && { x: best.x, y: best.y };
}

export function addFoe(w, ref, where, boss = false) {
  const e = enemy(ref);
  const c = where && !unitAt(w, where.x, where.y) ? where : where && freeNear(w, where);
  if (!e || !c || w.units.length >= 80) return null;
  const base = boss ? `${e.name} Boss` : e.name;
  const twins = w.units.filter((u) => u.kind === 'foe' && u.base === base);
  if (twins.length === 1 && twins[0].name === base) twins[0].name = `${base} 1`;
  const hp = e.hp * (boss ? 2 : 1);
  const u = { id: newId(), kind: 'foe', ref, base, boss, name: twins.length ? `${base} ${Math.max(...twins.map((t) => +(t.name.match(/ (\d+)$/)?.[1] || 1))) + 1}` : base, pic: ref.startsWith('own-') ? 't.own' : `e.${ref}`, hue: e.hue, danger: e.danger, x: c.x, y: c.y, hp, max: hp, ac: e.ac + (boss ? 1 : 0), temp: 0, speed: Math.max(1, Math.round(e.speed / 5)), init: null, steps: 0, act: 0, dodge: false, conditions: [], ends: {}, fx: [], out: false };
  w.units.push(u);
  if (w.mode === 'fight' && shown(w, u)) joinFight(w, u);
  return u;
}
export const foeStats = (u) => { const e = enemy(u.ref); return e && { ...e, aim: e.aim + (u.boss ? 2 : 0), dc: e.dc + (u.boss ? 2 : 0) }; };

const faceOf = (ch) => { const r = RACES.find((x) => x.toLowerCase() === (ch.ancestry || '').trim().toLowerCase()); return r ? `r.${r}` : 'r.custom'; };
// Copies what the table needs to see from a character's sheet onto their token.
export function refresh(w, u) {
  const ch = w.sheets[u.charId];
  if (!ch) return;
  const d = R.derive(ch);
  Object.assign(u, { name: ch.name, pic: u.look?.pic || faceOf(ch), hp: ch.hp, max: d.maxHp, temp: ch.temp, ac: d.ac, speed: Math.round(d.speed / 5) + (gifts(ch).steps || 0) + Math.max(0, ...w.units.filter((x) => x.kind === 'hero' && w.sheets[x.charId]).map((x) => gifts(w.sheets[x.charId]).auraspeed || 0)), conditions: [...ch.conditions], level: d.prof - 1, dead: ch.death.fail >= 3 });
}
const touchSheet = (w, u) => { const ch = w.sheets[u.charId]; if (ch) { ch.updatedAt = Math.max(Date.now(), ch.updatedAt + 1); refresh(w, u); } };

export function addHero(w, character, owner = '') {
  const ch = clean(character);
  let u = w.units.find((x) => x.charId === ch.id);
  if (u) { if (u.owner !== owner && u.owner && owner) return null; setSheet(w, ch); u.owner = owner || u.owner; return u; }
  if (w.units.filter((x) => x.kind === 'hero').length >= 12) return null;
  w.sheets[ch.id] = ch;
  const friend = w.units.find((x) => x.kind === 'hero');
  const c = freeNear(w, friend || middle(w.rooms[0]), 99) || { x: 0, y: 0 };
  const taken = w.units.filter((x) => x.kind === 'hero').map((x) => x.hue);
  u = { id: newId(), kind: 'hero', charId: ch.id, owner, hue: HERO_COLORS.find((h) => !taken.includes(h)) ?? 200, look: {}, x: c.x, y: c.y, init: null, steps: 0, act: 0, dodge: false, ends: {}, fx: [], out: false };
  refresh(w, u);
  w.units.push(u);
  pack(w, u);
  if (w.mode === 'fight') joinFight(w, u);
  say(w, u.name, 'joins the party.', { tone: 'good' });
  return u;
}
export function setSheet(w, character) {
  const ch = clean(character);
  const u = w.units.find((x) => x.charId === ch.id);
  if (!u || (w.sheets[ch.id]?.updatedAt || 0) >= ch.updatedAt) return false;
  w.sheets[ch.id] = ch;
  refresh(w, u);
  pack(w, u);
  return true;
}
// ---------- Animals, helpers and summoned friends ----------

const petHp = (hp, level) => Math.round(hp * (1 + (level - 1) * 0.35));
function addPet(w, u, kind, left = 0, near = u) {
  const c = freeNear(w, near, 12), mine = w.units.filter((x) => x.kind === 'pet' && alive(x) && x.by === u.id);
  if (!c || mine.length >= 6 || w.units.length >= 80) return null;
  const d = R.derive(w.sheets[u.charId]), max = petHp(kind.hp, u.level), twins = mine.filter((x) => x.base === kind.name).length;
  const pet = { id: newId(), kind: 'pet', by: u.id, base: kind.name, name: twins ? `${kind.name} ${twins + 1}` : kind.name, pic: kind.pic, hue: kind.hue, dice: kind.dice, shot: !!kind.far, left, aim: d.prof + Math.max(2, d.mods.wis, d.mods.mag, d.mods.cha, d.mods.cra), x: c.x, y: c.y, hp: max, max, ac: 11 + u.level, temp: 0, speed: 7, init: null, steps: 0, act: 0, dodge: false, conditions: [], ends: {}, fx: [], out: false };
  w.units.push(pet);
  if (w.mode === 'fight') { pet.init = u.init; sortOrder(w); }
  return pet;
}
// The companions a hero always has stay close, and come back after a fight.
export function pack(w, u) {
  if (u.x === null || w.mode === 'fight') return;
  const g = own(w, u), mine = w.units.filter((x) => x.kind === 'pet' && x.by === u.id);
  const want = g.pets.map((k, i) => (i || !g.petup.length ? k : { ...k, dice: [k.dice, ...g.petup.map((x) => x.dice)].join('+'), hp: k.hp + g.petup.reduce((s, x) => s + x.hp, 0) }));
  w.units = w.units.filter((x) => !mine.includes(x) || want.some((k) => k.name === x.base && k.dice === x.dice));
  for (const k of want) if (!w.units.some((x) => x.kind === 'pet' && x.by === u.id && x.base === k.name)) addPet(w, u, k);
}
function follow(w, u) {
  for (const p of w.units.filter((x) => x.kind === 'pet' && x.by === u.id && alive(x) && far(x, u) > 2)) {
    p.x = null;
    Object.assign(p, freeNear(w, u, 99) || { x: u.x, y: u.y });
  }
}
// The same party walks out of one dungeon and into another.
export function moveParty(from, to) {
  if (from === to) return;
  if (from.mode === 'fight') calm(from);
  to.n = Math.max(to.n, from.n) + 1;
  Object.assign(to, { won: from.won, code: from.code || to.code, scene: null, nights: from.nights || 0, sold: from.sold || [], market: null, vote: null, agreed: null, hands: null, atlas: from.atlas || to.atlas });
  for (const old of from.units.filter((u) => u.kind === 'hero')) {
    const u = addHero(to, from.sheets[old.charId], old.owner);
    if (u) { u.hue = old.hue; u.look = old.look; }
  }
  from.units = from.units.filter((x) => x.kind !== 'pet');
  for (const u of from.units.filter((x) => x.kind === 'hero')) delete from.sheets[u.charId];
  Object.assign(from, { units: from.units.filter((u) => u.kind !== 'hero'), code: '', vote: null, hands: null, agreed: null, ask: null });
  if (to.units.some((u) => u.kind === 'hero')) say(to, '', `The party arrives at ${to.name}.`, { tone: 'scene' });
}
export function removeUnit(w, id) {
  const u = w.units.find((x) => x.id === id);
  if (!u) return;
  if (u.kind === 'hero') V.forget(w, say, id);
  if (w.turn === id) nextTurn(w);
  if (w.turn === id) w.turn = null;
  w.units = w.units.filter((x) => x !== u);
  w.order = w.order.filter((x) => x !== id);
  if (u.kind === 'hero') { delete w.sheets[u.charId]; w.units = w.units.filter((x) => x.by !== id); w.order = w.order.filter((x) => w.units.some((y) => y.id === x)); }
  settle(w);
}

// ---------- What happened ----------

export function say(w, who, text, { roll = null, tone = '', fx = null } = {}) {
  w.n += 1;
  w.log = [...w.log, { n: w.n, who, text, tone, fx, roll: roll && { label: roll.label || '', total: roll.total, natural: roll.natural || 0, detail: roll.detail, dice: roll.dice.slice(0, 24) } }].slice(-80);
}
const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);

// ---------- Things that last a while ----------

// Each is { k: what, v: how much, n: uses left, r: turns left, by: who }. Without
// uses or turns it lasts until the end of the fight.
const PILES = ['each', 'next', 'burn', 'regen', 'mark', 'doom', 'shape', 'aurafire'];
const fxOf = (u, k) => (u.fx || []).find((f) => f.k === k);
const allOf = (u, k) => (u.fx || []).filter((f) => f.k === k);
function give(w, u, k, { v = '', n = 0, r = 0, by = '' } = {}) {
  const same = (f) => f.k === k && (!PILES.includes(k) || (f.v === v && f.by === by));
  u.fx = [...(u.fx || []).filter((f) => !same(f)), { k, v: String(v), n, r: r ? r + (w.turn === u.id ? 1 : 0) : 0, by }].slice(-24);
}
const drop = (u, f) => { u.fx = u.fx.filter((x) => x !== f); };
// Takes one use. Things without a number of uses are not used up.
function spendFx(u, k) { const f = fxOf(u, k); if (!f) return null; if (f.n > 1) f.n -= 1; else if (f.n === 1) drop(u, f); return f; }
const near = (w, u, n = 2) => ours(w).filter((x) => x !== u && far(x, u) <= n);
// What friends close by share with a hero. Their own gifts of this kind count for them too.
const shared = (w, u, k) => (foeOf(u) ? 0 : Math.max(0, own(w, u)[k] || 0, ...near(w, u).map((x) => own(w, x)[k] || 0)));
const joined = (w, u, k) => (foeOf(u) ? [] : [u, ...near(w, u)].flatMap((x) => [...own(w, x)[k]]));

// Something that happens by itself. Once a round, except for the ones that keep a hero alive.
function react(w, u, on, does = null) {
  const ch = u.kind === 'hero' && w.sheets[u.charId], free = ['drop', 'save'].includes(on[0]);
  if (!ch || helpless(u) || (!free && w.mode === 'fight' && u.did.includes('react'))) return null;
  const a = ch.owned.map((id) => ABILITIES.get(id)).find((x) => { const p = powerOf(x).when; return p && on.includes(p.on) && (!does || does.includes(p.does)) && R.canUse(ch, x); });
  if (!a) return null;
  R.spend(ch, a);
  if (!free) u.did.push('react');
  touchSheet(w, u);
  say(w, u.name, `${a.name}!`, { tone: 'cast', fx: { k: 'cast', x: u.x, y: u.y, from: [u.x, u.y], hue: a.path.hue } });
  return { a, does: powerOf(a).when.does };
}
// Rolls a d20 for somebody, and once more if luck is on their side.
function tryFor(w, u, mod, mode, good) {
  let r = D.d20(mod, Math.sign(mode));
  if (!good(r) && spendFx(u, 'luck')) { say(w, u.name, 'gets another try.', { roll: { ...r, label: 'First roll' }, tone: 'good' }); r = D.d20(mod, Math.sign(mode)); }
  return r;
}

// ---------- Health ----------

const KINDS_OF_HURT = (type) => (type === 'poison' ? 'poison' : type);
function lessened(w, u, n, src) {
  const type = KINDS_OF_HURT(src.type || '');
  if (fxOf(u, 'gone')) return 0;
  const p = fxOf(u, 'proof');
  if (p && (p.v === 'all' || p.v.split(',').includes(type))) n = Math.floor(n / 2);
  if (fxOf(u, 'halve')) n = Math.floor(n / 2);
  if (u.kind !== 'hero') return n;
  const g = own(w, u), ch = w.sheets[u.charId];
  if (g.proof.has(type)) return 0;
  if (g.res.has(type)) n = Math.floor(n / 2);
  if (n >= Math.max(4, u.max * 0.25) || n >= u.hp + u.temp) {
    const x = react(w, u, ['big']);
    if (x?.does === 'none') return 0;
    if (x) n = Math.floor(n / 2);
    if (x?.does === 'proof' && type) give(w, u, 'proof', { v: type });
  }
  const heavy = ch.items.some((i) => i.kind === 'armor' && i.equipped && i.armor === 'heavy');
  n -= (g.soak || 0) + shared(w, u, 'aurasoak') + (u.steps >= u.speed ? g.still || 0 : 0);
  if (heavy && n <= (g.heavysoak || 0)) return 0;
  return Math.max(0, n);
}
function hurt(w, u, n, text = '', fx = {}, src = {}) {
  if (n <= 0 || !alive(u)) return 0;
  if (u.kind === 'hero' && !src.passed) {
    const friend = near(w, u, 1).find((x) => own(w, x).stepin && x.hp > n * 2 && x.hp > u.hp);
    if (friend) { say(w, friend.name, `steps in front of ${u.name}.`, { tone: 'good' }); return hurt(w, friend, n, '', {}, { ...src, passed: true }); }
  }
  const was = u.hp, full = n;
  n = lessened(w, u, n, src);
  if (n < full) text = '';
  if (n <= 0) { say(w, u.name, 'takes no damage.', { tone: 'good' }); return 0; }
  let up = '';
  if (u.kind === 'hero') {
    const ch = w.sheets[u.charId];
    R.damage(ch, n);
    if (ch.hp === 0 && was > 0) {
      const ward = spendFx(u, 'live'), x = !ward && react(w, u, ['drop']);
      if (ward || x) { ch.hp = !x || x.does === '1' ? 1 : x.does === 'full' ? u.max : Math.ceil(u.max / 2); up = ` and should have fallen, but stands with ${ch.hp} health.`; }
    }
    touchSheet(w, u);
  } else {
    const soak = Math.min(u.temp, n);
    u.temp -= soak;
    u.hp = Math.max(0, u.hp - (n - soak));
  }
  const fell = u.hp === 0 && was > 0;
  say(w, u.name, `${text || `takes ${n} damage`}${up || (fell ? (u.kind === 'foe' ? ' and is defeated.' : ' and falls.') : '.')}`, { tone: foeOf(u) ? 'hit' : 'bad', fx: { k: fell ? 'fall' : 'hurt', x: u.x, y: u.y, n, ...fx } });
  u.last = n;
  // Being hurt wakes a sleeper and breaks a charm.
  for (const c of ['Unconscious', 'Charmed']) if (u.ends[c]) relieve(w, u, c);
  const by = src.by && alive(src.by) ? src.by : null;
  if (u.kind === 'hero' && u.hp > 0) {
    const g = own(w, u);
    if (g.payback[0]) give(w, u, 'payback', { v: g.payback[0], n: 1 });
    if (g.mendhit) mend(w, u, Math.min(g.mendhit, u.max - u.hp));
  }
  if (fell && foeOf(u)) { defeated(w, u, by); return n; }
  if (fell && u.kind === 'pet') { u.out = true; if (w.turn === u.id) nextTurn(w); }
  if (by && src.melee && by !== u) {
    const sting = [...own(w, u).thorns, ...allOf(u, 'thorns').map((f) => f.v)].filter(Boolean);
    if (sting.length) hurt(w, by, D.roll(sting.join('+')).total, '', {}, {});
  }
  settle(w);
  return n;
}
function defeated(w, u, by) {
  u.out = true;
  reward(w, u);
  const hero = by?.kind === 'hero' ? by : null;
  if (hero) {
    const g = own(w, hero), ch = w.sheets[hero.charId];
    for (const dice of g.killheal) mend(w, hero, Math.min(D.roll(dice).total, hero.max - hero.hp));
    if (g.killact && w.turn === hero.id && !hero.did.includes('killact')) { hero.did.push('killact'); hero.act += 1; hero.steps += hero.speed; say(w, hero.name, 'keeps going.', { tone: 'good' }); }
    for (const v of g.killnext) give(w, hero, 'next', { v, n: 1 });
    if (g.trophy) { ch.coins.silver += 4 * u.danger; touchSheet(w, hero); say(w, hero.name, `takes a trophy worth ${4 * u.danger} silver.`, { tone: 'good' }); }
  }
  // A curse that jumps finds the closest enemy that is left.
  for (const f of allOf(u, 'mark')) {
    const from = w.units.find((x) => x.id === f.by), next = from && own(w, from).markjump && present(w).sort((a, b) => far(a, u) - far(b, u))[0];
    if (next) give(w, next, 'mark', { v: f.v, by: f.by });
  }
  if (w.turn === u.id) nextTurn(w);
  settle(w);
}
function mend(w, u, n) {
  if (n <= 0 || !alive(u)) return;
  if (u.kind === 'hero') { R.heal(w.sheets[u.charId], n); touchSheet(w, u); } else u.hp = Math.min(u.max, u.hp + n);
  say(w, u.name, `heals ${n}.`, { tone: 'good', fx: { k: 'heal', x: u.x, y: u.y, n } });
}
// Turns are the target's own turns. A boss shakes off the worst of it after one.
function afflict(w, u, name, turns = 2) {
  if (!R.CONDITIONS[name] || !alive(u)) return false;
  const bad = name !== 'Invisible';
  if (bad && !foeOf(u) && (own(w, u).immune.has(name) || joined(w, u, 'auraimmune').includes(name) || (fxOf(u, 'firm') && ['Prone', 'Grappled', 'Restrained'].includes(name)))) { say(w, u.name, `cannot be ${name.toLowerCase()}.`, { tone: 'good' }); return false; }
  if (u.boss && ['Paralyzed', 'Stunned', 'Unconscious', 'Charmed'].includes(name)) turns = 1;
  if (!u.conditions.includes(name)) { if (u.kind === 'hero') { w.sheets[u.charId].conditions.push(name); touchSheet(w, u); } else u.conditions.push(name); }
  if (w.mode === 'fight' || name === 'Invisible') u.ends[name] = Math.max(u.ends[name] || 0, turns + (w.turn === u.id ? 1 : 0));
  return true;
}
function relieve(w, u, name) {
  const rest = (l) => l.filter((c) => c !== name);
  if (u.kind === 'hero') { const ch = w.sheets[u.charId]; ch.conditions = rest(ch.conditions); touchSheet(w, u); } else u.conditions = rest(u.conditions);
  delete u.ends[name];
}

// ---------- Fights ----------

const helpless = (u) => u.conditions.some((c) => ['Paralyzed', 'Stunned', 'Unconscious'].includes(c)) || !!fxOf(u, 'gone');
const PLACE = { hero: 0, pet: 1, foe: 2 };
function rollInit(w, u) {
  const twin = foeOf(u) && w.units.find((x) => x !== u && x.ref === u.ref && x.init !== null && alive(x));
  if (u.kind === 'pet') { u.init = w.units.find((x) => x.id === u.by)?.init ?? 10; return; }
  u.init = twin ? twin.init : D.die(20) + (u.kind === 'hero' ? R.derive(w.sheets[u.charId]).init + (own(w, u).init || 0) + (spendFx(u, 'early') ? 10 : 0) : enemy(u.ref)?.init || 0);
}
const sortOrder = (w) => { const all = w.units; w.order = all.filter((u) => u.init !== null && alive(u)).sort((a, b) => b.init - a.init || PLACE[a.kind] - PLACE[b.kind] || a.name.localeCompare(b.name)).map((u) => u.id); };
function joinFight(w, u) { rollInit(w, u); Object.assign(u, { did: [], hits: 0 }); if (own(w, u).evade) give(w, u, 'guard', { n: 1 }); sortOrder(w); }
const present = (w) => w.units.filter((u) => foeOf(u) && alive(u) && shown(w, u));

export function startFight(w) {
  if (!ours(w, true).length || !present(w).length) return;
  if (w.mode === 'fight') { for (const u of present(w)) if (u.init === null) { rollInit(w, u); u.did = []; } sortOrder(w); return; }
  Object.assign(w, { vote: null, hands: null, mode: 'fight', round: 1 });
  const all = [...ours(w, true), ...w.units.filter((x) => x.kind === 'pet'), ...present(w)];
  for (const u of all) { Object.assign(u, { did: [], hits: 0, was: u.hp }); rollInit(w, u); if (own(w, u).evade) give(w, u, 'guard', { n: 1 }); }
  sortOrder(w);
  say(w, '', 'A fight begins!', { tone: 'fight', fx: { k: 'fight' } });
  begin(w, w.order[0]);
}
function begin(w, id) {
  w.turn = id;
  const u = w.units.find((x) => x.id === id);
  if (!u) return;
  const stuck = u.conditions.some((c) => R.CONDITIONS[c]?.speed0), g = own(w, u);
  const quick = (fxOf(u, 'quick') ? 2 : 1) / (fxOf(u, 'slow') ? 2 : 1), more = allOf(u, 'again').reduce((s, f) => s + Math.max(1, f.n), 0);
  const lost = spendFx(u, 'lose');
  Object.assign(u, { steps: stuck || u.hp === 0 ? 0 : Math.floor(u.speed * quick), act: helpless(u) || lost ? 0 : 1 + more, dodge: false, dashed: false, did: [], went: 0 });
  u.fx = u.fx.filter((f) => f.k !== 'again');
  if (lost) say(w, u.name, 'is still getting over it.', { tone: 'miss' });
  // A friend who stops the bleeding saves a life.
  if (u.kind === 'hero' && u.hp === 0 && near(w, u).some((x) => own(w, x).firstaid)) w.sheets[u.charId].death = { pass: 3, fail: 0 };
  if (u.hp > 0) {
    const heal = (g.regen || 0) + allOf(u, 'regen').reduce((s, f) => s + +f.v, 0);
    if (heal && u.hp < u.max) mend(w, u, heal);
  }
  if (foeOf(u)) {
    const burns = [...allOf(u, 'burn').map((f) => f.v), ...ours(w).filter((x) => far(x, u) <= 1).flatMap((x) => allOf(x, 'aurafire').map((f) => f.v))].filter(Boolean);
    if (burns.length) hurt(w, u, D.roll(burns.join('+')).total, 'burns and is hurt', {}, { type: 'fire' });
  }
}
// Runs out at the end of the turn of whoever it is on.
function endTurn(w, u) {
  if (!alive(u)) return;
  for (const c of Object.keys(u.ends)) { u.ends[c] -= 1; if (u.ends[c] <= 0) relieve(w, u, c); }
  const over = [];
  for (const f of u.fx || []) if (f.r) { f.r -= 1; if (!f.r) over.push(f); }
  u.fx = (u.fx || []).filter((f) => !over.includes(f));
  if (u.kind === 'pet' && u.left) { u.left -= 1; if (!u.left) { u.out = true; say(w, u.name, 'is gone again.', { tone: 'miss' }); } }
  for (const f of over) if (f.k === 'doom') { say(w, u.name, 'feels it all at once.', { tone: 'cast' }); hurt(w, u, D.roll(f.v).total, '', {}, { by: w.units.find((x) => x.id === f.by) }); }
}
export function nextTurn(w) {
  if (w.mode !== 'fight') return;
  const now = w.units.find((x) => x.id === w.turn);
  if (now) { const was = w.turn; w.turn = null; endTurn(w, now); if (w.mode !== 'fight') return; w.turn = was; }
  const heroes = ours(w, true);
  if (heroes.length && heroes.every((u) => u.hp === 0 && (u.dead || w.sheets[u.charId]?.death.pass >= 3))) { calm(w); if (w.auto.rooms) wakeUp(w); else say(w, '', 'Everybody is down. The fight is lost, but the story can go on.', { tone: 'bad' }); return; }
  let i = w.order.indexOf(w.turn);
  for (let n = 0; n < w.order.length; n++) {
    i += 1;
    if (i >= w.order.length) { i = 0; w.round += 1; for (const u of w.units) u.was = u.hp; }
    const u = w.units.find((x) => x.id === w.order[i]);
    if (u && alive(u) && !u.dead) { begin(w, u.id); return; }
  }
}
// The party gets away. Whoever is left behind stays behind a closed door.
function goBack(w, heal) {
  const start = w.rooms[0];
  for (const u of w.units.filter(foeOf)) {
    const room = roomOf(w, u);
    if (!room || room === start) { w.units = w.units.filter((x) => x !== u); continue; }
    room.seen = false;
    for (const d of w.doors) if (d.from === room.id || d.to === room.id) d.state = 'shut';
    Object.assign(u, { conditions: [], ends: {}, fx: [] }, heal ? { hp: u.max } : {});
  }
  const party = w.units.filter((u) => !foeOf(u));
  for (const u of party) u.x = null;
  for (const u of party) {
    Object.assign(u, freeNear(w, middle(start), 99) || middle(start));
    if (heal && u.kind === 'hero') { R.rest(w.sheets[u.charId], true); Object.assign(w.sheets[u.charId], { resting: false, conditions: [] }); touchSheet(w, u); }
  }
  start.seen = true;
}
// With no dungeon master to save them, a beaten party wakes up where it came in.
// Whoever beat them is as strong as before.
function wakeUp(w) {
  goBack(w, true);
  for (const u of ours(w, true)) pack(w, u);
  say(w, '', `The fight is lost. You wake up in ${w.rooms[0].name}, rested. Whoever beat you is still in there.`, { tone: 'bad' });
}
// XP for everyone in the room where an enemy fell. A doorway counts for both rooms,
// and whoever's turn it is counts from anywhere, so a long shot is never for nothing.
function reward(w, foe) {
  const g = grid(w);
  const rooms = (u) => { const d = g.doors.get(at(u.x, u.y)); return d ? [d.from, d.to] : [g.cells.get(at(u.x, u.y))?.room.id]; };
  const here = rooms(foe).filter(Boolean), turn = w.units.find((u) => u.id === w.turn);
  const party = w.units.filter((u) => u.kind === 'hero' && w.sheets[u.charId] && !u.dead);
  const some = party.filter((u) => u.id === w.turn || u.id === turn?.by || rooms(u).some((r) => here.includes(r)));
  if (!some.length) return;
  const n = xpFor(foe.danger, foe.boss);
  for (const u of some) { const ch = w.sheets[u.charId]; ch.xp = Math.min(9999, ch.xp + n); touchSheet(w, u); }
  const names = some.map((u) => u.name);
  const who = names.length === 1 ? names[0] : some.length === party.length ? 'Everyone' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  say(w, '', `${who} ${names.length > 1 && who !== 'Everyone' ? 'get' : 'gets'} ${n} XP.`, { tone: 'good', fx: { k: 'xp', x: foe.x, y: foe.y, n } });
}
// An enemy that gives up counts the same as one that is beaten.
function giveUp(w, u, how = 'gives up and leaves.') {
  say(w, u.name, how, { tone: 'good', fx: { k: 'spot', x: u.x, y: u.y } });
  defeated(w, u, null);
}
// Ends the fight once one side is down, or nobody is left who wants to fight.
function settle(w) {
  if (w.mode !== 'fight') return;
  const left = present(w);
  if (left.length && left.every((u) => !u.boss && (fxOf(u, 'turn') || u.conditions.includes('Charmed')))) { for (const u of left) { say(w, u.name, 'has had enough of fighting and goes home.', { tone: 'good' }); u.out = true; reward(w, u); } } else if (left.length) return;
  const heroes = ours(w);
  calm(w);
  say(w, '', 'The fight is won.', { tone: 'good', fx: { k: 'win' } });
  if (w.auto.rooms) for (const u of w.units) if (u.kind === 'hero' && u.hp === 0 && !u.dead) mend(w, u, 1);
  for (const u of heroes) for (const dice of own(w, u).endheal) if (u.hp < u.max) mend(w, u, D.roll(dice).total);
  finish(w);
}
// A dungeon the app runs is over once its boss is beaten.
export const cleared = (w) => w.rooms.some((r) => r.inside === 'boss' && r.seen) && !w.units.some((u) => foeOf(u) && u.boss && alive(u));
function finish(w) {
  if (!w.auto.rooms || w.done || w.mode === 'fight' || !cleared(w) || !w.units.some((u) => u.kind === 'hero')) return;
  w.done = true;
  w.won += 1;
  say(w, '', `${w.name} is cleared! Take what is left, then use the way out to find more on the world map.`, { tone: 'scene', fx: { k: 'win' } });
}
function calm(w) {
  Object.assign(w, { mode: 'explore', round: 0, turn: null, order: [] });
  // Summoned friends leave with the fight. Companions stay.
  w.units = w.units.filter((u) => alive(u) && !(u.kind === 'pet' && u.left));
  for (const u of w.units) { for (const c of Object.keys(u.ends)) relieve(w, u, c); Object.assign(u, { init: null, steps: 0, act: 0, dodge: false, fx: [], did: [], hits: 0 }); if (u.kind === 'pet') u.hp = u.max; }
  for (const u of ours(w)) pack(w, u);
}

// Best of 2 or worst of 2 for an attack, from both sides.
function edgeOf(w, a, b, base, ranged) {
  const has = (u, ...c) => u.conditions.some((x) => c.includes(x)), A = own(w, a), B = own(w, b);
  let n = base;
  if (has(b, 'Blinded', 'Restrained', 'Paralyzed', 'Stunned', 'Unconscious') || (has(b, 'Prone') && !ranged) || b.hp === 0) n += 1;
  if (b.dodge || has(b, 'Invisible') || (has(b, 'Prone') && ranged)) n -= 1;
  if (ranged && !A.pointblank && w.units.some((u) => upright(u) && foeOf(u) !== foeOf(a) && far(u, a) === 1 && !helpless(u))) n -= 1;
  if (fxOf(b, 'open') || fxOf(b, 'exposed')) n += 1;
  if (fxOf(a, 'weak')) n -= 1;
  if (fxOf(b, 'veil') || (b.kind === 'hero' && ((ranged && (B.veilshot || shared(w, b, 'auraveil'))) || (B.stillveil && u0(b)) || (B.guardback && w.units.filter((x) => foeOf(x) && upright(x) && far(x, b) <= 1).length > 1)))) n -= 1;
  const bait = fxOf(a, 'taunt');
  if (bait && bait.by !== b.id) n -= 1;
  if (a.kind === 'hero') {
    if (!a.hits && A.open) n += 1;
    if (A.low && a.hp * 2 <= a.max) n += 1;
    if (A.markhold && allOf(b, 'mark').some((f) => f.by === a.id)) n += 1;
  }
  return n;
}
const u0 = (u) => u.steps >= u.speed;
const plus = (dice, n) => (n ? `${dice}${n < 0 ? '-' : '+'}${Math.abs(n)}` : dice);
// Armor as it is right now, with help from friends and damage done to it.
export function armorOf(w, u) {
  const g = own(w, u);
  return u.ac - allOf(u, 'soft').reduce((s, f) => s + +f.v, 0) + shared(w, u, 'auraac') + (g.duel && present(w).length === 1 ? g.duel : 0);
}
// One attack. "weapon" is for blows and shots, not spells.
function swing(w, a, b, { name, aim, mode = 0, dice, type = 'damage', ranged, hue, weapon = false, magic = false, fist = false, after = null }) {
  const A = own(w, a), B = own(w, b), hero = a.kind === 'hero', hidden = a.conditions.includes('Invisible'), side = hidden && hero ? 1 : 0;
  const lucky = fxOf(a, 'aim') ? 1 : 0, edge = edgeOf(w, a, b, mode + lucky, ranged) + side, sure = fxOf(a, 'sure'), wasClose = far(a, b) <= 1;
  if (lucky) spendFx(a, 'aim');
  if (sure) spendFx(a, 'sure');
  const add = Math.max(0, ...joined(w, a, 'aurahit').filter((x) => !/d/.test(x)).map(Number));
  const ac = armorOf(w, b), lands = (r) => r.natural === 20 || (r.natural !== 1 && r.total >= ac);
  let r = tryFor(w, a, aim + add, edge, (x) => sure || lands(x)), hit = !!sure || lands(r);
  if (!hit && hero) {
    const x = react(w, a, ['miss']);
    if (x?.does === 'hit') hit = true;
    else if (x) { r = D.d20(aim + add, Math.sign(edge)); hit = lands(r); }
    else if (magic && spendFx(a, 'seek')) { r = D.d20(aim + add, Math.sign(edge)); hit = lands(r); }
  }
  let crit = hit && (r.natural === 20 || (wasClose && b.conditions.some((c) => ['Paralyzed', 'Unconscious'].includes(c))) || !!fxOf(a, 'critnext') || !!fxOf(b, 'critnext') || (hidden && A.surprise > 0));
  let blocked = 0, why = '';
  if (hit && spendFx(b, 'guard')) { hit = false; why = `${b.name} is not where the attack lands.`; }
  if (hit && b.kind === 'hero') {
    const x = react(w, b, [ranged ? 'shot' : 'melee', 'hit']);
    if (x?.does === 'miss') hit = false;
    else if (x?.does === 'block') { blocked = D.roll(x.a.dmg).total; why = `${b.name} blocks ${blocked}.`; }
    else if (x?.does === 'thorn') after = [after, () => hurt(w, a, D.roll(x.a.dmg).total)].filter(Boolean);
    if (hit) for (const f of near(w, b)) if (react(w, f, ranged ? ['allyshot', 'allyhit'] : ['allyhit'])) { hit = false; break; }
  }
  if (!hit) crit = false;
  if (crit && b.kind === 'hero') { const armored = w.sheets[b.charId].items.some((i) => i.kind === 'armor' && i.equipped); if (B.nocrit || (B.nocritarmor && armored) || react(w, b, ['crit'])) crit = false; }
  if (hit) for (const u of [a, b]) spendFx(u, 'critnext');
  a.hits = (a.hits || 0) + (hit ? 1 : 0);
  say(w, a.name, `${name} at ${b.name}: ${crit ? 'critical hit!' : hit ? 'hit!' : 'miss.'}${why ? ` ${why}` : ''}`, { roll: { ...r, label: name }, tone: hit ? 'hit' : 'miss', fx: { k: hit ? (ranged ? 'shot' : 'slash') : 'miss', x: b.x, y: b.y, from: [a.x, a.y], hue } });
  if (hidden && !(magic && A.quietcast)) relieve(w, a, 'Invisible');
  const veil = fxOf(a, 'sanct');
  if (veil) drop(a, veil);
  if (!hit) {
    if (weapon && !ranged) for (const x of A.misshurt) hurt(w, b, D.roll(x).total, '', {}, { by: a });
    if (!ranged && B.counter && upright(b) && !helpless(b) && !b.did.includes('counter') && far(a, b) <= 1 && alive(a)) { b.did.push('counter'); const x = R.derive(w.sheets[b.charId]).attacks.find((q) => q.style !== 'ranged'); swing(w, b, a, { name: `${x.name}, striking back`, aim: x.hit, mode: x.mode, dice: plus(x.dice, x.mod), hue: 190, weapon: true }); }
    return false;
  }
  // Everything that adds dice to this hit.
  const more = [];
  if (hero) {
    const friend = w.units.some((x) => x !== a && !foeOf(x) && upright(x) && far(x, b) <= 1);
    if (weapon) {
      more.push(...A.hit, ...(ranged ? A.shot : []), ...allOf(a, 'each').map((f) => f.v), ...joined(w, a, 'aurahit').filter((x) => /d/.test(x)).slice(0, 1));
      if (a.hits === 1) more.push(...A.first);
      if (A.sneak[0] && !a.did.includes('sneak') && (Math.sign(edge) > 0 || friend)) { a.did.push('sneak'); more.push(A.sneak[0]); }
      if ((a.went || 0) >= 4) more.push(...A.charge);
    }
    if (A.prey[0] && !w.units.some((x) => allOf(x, 'mark').some((f) => f.by === a.id && f.n === 9))) give(w, b, 'mark', { v: A.prey[0], n: 9, by: a.id });
    more.push(...allOf(b, 'mark').filter((f) => f.by === a.id).map((f) => f.v));
    for (const f of [...allOf(a, 'next'), ...allOf(a, 'payback')]) { more.push(f.v); drop(a, f); }
  }
  if (!foeOf(a)) for (const f of allOf(b, 'focus').filter((x) => x.by !== a.id)) { more.push(f.v); drop(b, f); }
  const all = [dice, ...more].filter(Boolean).join('+');
  let dealt = 0;
  if (all) {
    const dmg = D.roll(all, { crit }), total = Math.max(0, Math.floor(dmg.total / (fxOf(a, 'feeble') ? 2 : 1)) - blocked);
    say(w, a.name, `${total} ${type}.`, { roll: { ...dmg, label: `${name} damage` }, tone: 'dice' });
    dealt = hurt(w, b, total, '', {}, { by: a, melee: !ranged, ranged, type });
  }
  for (const f of [after].flat().filter(Boolean)) if (alive(b)) f(true);
  if (hero && w.sheets[a.charId]) {
    const ch = w.sheets[a.charId], drain = spendFx(a, 'drain');
    const heal = (weapon && !ranged ? A.leech || 0 : 0) + (drain ? dealt : 0);
    if (heal) { const to = A.leechall ? near(w, a, 6).filter((x) => x.hp < x.max).sort((x, y) => x.hp / x.max - y.hp / y.max)[0] || a : a; if (to.hp < to.max) mend(w, to, Math.min(heal, to.max - to.hp)); }
    if (r.natural === 20) for (const x of A.critheal) { const to = ours(w).filter((q) => q !== a && q.hp < q.max)[0]; if (to) mend(w, to, D.roll(x).total); }
    if (A.pick && !fxOf(b, 'picked')) { give(w, b, 'picked'); ch.coins.silver += 2 * (b.danger || 1); touchSheet(w, a); say(w, a.name, `takes ${2 * (b.danger || 1)} silver along.`, { tone: 'good' }); }
    if (alive(b)) {
      if (weapon && A.soften && allOf(b, 'soft').reduce((s, f) => s + +f.v, 0) < 3) give(w, b, 'soft', { v: allOf(b, 'soft').reduce((s, f) => s + +f.v, 0) + 1 });
      if (A.focus[0]) give(w, b, 'focus', { v: A.focus[0], by: a.id });
      if (fist && A.knock) shove(w, a, b, 1);
      const f = weapon && fxOf(a, 'rider');
      if (f) { drop(a, f); const [k, v, id] = f.v.split(':'), x = ABILITIES.get(id), p = powerOf(x); if (!p.save || !resist(w, b, p.save, R.abilityDC(R.derive(ch), { ...x, save: p.save }), true)) suffer(w, a, b, x, [k, v]); }
    }
    const wide = fxOf(a, 'burstnext');
    if (wide) { drop(a, wide); for (const x of present(w).filter((q) => q !== b && far(q, b) <= 1)) hurt(w, x, D.roll(wide.v).total, '', {}, { by: a }); }
    if (weapon && !ranged && A.sweep && w.mode === 'fight') { const x = present(w).find((q) => q !== b && far(q, b) <= 1 && far(q, a) <= 2); if (x) hurt(w, x, Math.max(1, Math.floor(dealt / 2)), '', {}, { by: a }); }
  }
  return true;
}

// ---------- Abilities ----------

const HARM = [['Prone', /prone|off (its|their) feet|topple|trips?\b/i], ['Blinded', /blind/i], ['Frightened', /frighten|terrif/i], ['Paralyzed', /paraly/i], ['Restrained', /restrain|pins?\b|tangle|root(s|ed)\b/i], ['Stunned', /stun/i]];
const isSpell = (a) => a.path.disc.key === 'mag';
// What an ability needs from the player before it can be used on the map.
export function aimOf(a, w = null, u = null) {
  const p = powerOf(a), aim = { ...(p.aim || { at: 'self' }) };
  if (w && u) {
    const g = own(w, u);
    if (aim.range === 1) aim.range += g.reach ? 1 : 0;
    if (isSpell(a) && g.farcast && aim.range > 1) aim.range *= 2;
    if (isSpell(a) && aim.radius && allOf(u, 'shape').some((f) => f.v === 'wide')) aim.radius = Math.min(6, aim.radius * 2);
  }
  return aim;
}
const hueOf = (type) => ({ fire: 30, cold: 210, lightning: 260, thunder: 250, poison: 130, acid: 110, necrotic: 300, dark: 300, radiant: 85, psychic: 330, force: 280, water: 220, blood: 10 }[type] ?? 45);
const NEEDS_MASTER = 'That needs a dungeon master. It costs you nothing.';
const FOLK = ['People', 'Raiders', 'Demons', 'Giants and dragons'];
const kindOf = (u) => enemy(u.ref)?.kind || '';
// Which enemies an ability can work on, and what to say about the others.
const ONLY = {
  folk: [(u) => FOLK.includes(kindOf(u)), 'That only works on somebody who understands you.'], beast: [(u) => kindOf(u) === 'Beasts', 'That only works on beasts.'], undead: [(u) => kindOf(u) === 'Undead', 'That only works on the undead.'], magic: [(u) => ['Undead', 'Magic', 'Demons'].includes(kindOf(u)), 'That only works on undead and magical creatures.'],
  low: [(u) => u.hp * 2 < u.max, 'They must be below half health.'], hurt: [(u) => u.hp < u.max, 'They must be wounded first.'], small: [(u) => u.danger <= 3 && !u.boss, 'They are too strong for that.'], scared: [(u) => u.conditions.includes('Frightened'), 'They must be frightened first.'],
  held: [(u) => u.conditions.some((c) => ['Prone', 'Restrained', 'Grappled', 'Paralyzed', 'Stunned', 'Unconscious'].includes(c)), 'They must be held, down or helpless first.'],
};
// Only worth anything while there is a fight.
const FIGHT = ['act', 'steps', 'again', 'guard', 'exposed', 'rewind', 'escape', 'swings', 'taunt', 'surf'];
const LOOK = ['scout', 'search', 'unlock', 'trapoff', 'trapfoe'];

// Moves somebody straight away from a spot, or straight toward it, as far as the floor goes.
function shove(w, from, b, n) {
  if (fxOf(b, 'firm') || !alive(b)) return;
  const g = grid(w), path = [[b.x, b.y]], away = Math.sign(n), dx = Math.sign(b.x - from.x) * away, dy = Math.sign(b.y - from.y) * away;
  let [x, y] = [b.x, b.y];
  for (let i = 0; i < Math.abs(n); i++) {
    if (n < 0 && far(from, { x, y }) <= 1) break;
    const next = [[x + dx, y + dy], [x + dx, y], [x, y + dy]].find(([p, q]) => (p !== x || q !== y) && open(g, p, q) && !unitAt(w, p, q));
    if (!next) break;
    [x, y] = next;
    path.push(next);
  }
  if (path.length < 2) return;
  Object.assign(b, { x, y });
  say(w, b.name, '', { tone: 'move', fx: { k: 'move', id: b.id, path } });
}
function jump(w, u, x, y) {
  const path = [[u.x, u.y], [x, y]];
  Object.assign(u, { x, y });
  say(w, u.name, '', { tone: 'move', fx: { k: 'move', id: u.id, path } });
}
const HOLDS = { prone: 'Prone', blind: 'Blinded', fright: 'Frightened', charm: 'Charmed', para: 'Paralyzed', poison: 'Poisoned', hold: 'Restrained', grab: 'Grappled', stun: 'Stunned', sleep: 'Unconscious' };
const SAID = { Unconscious: 'falls asleep', Charmed: 'does not want to fight', Prone: 'falls over', Restrained: 'is held in place', Grappled: 'is held in place' };

// One effect on an enemy.
function suffer(w, u, x, a, [k, v, ...rest]) {
  if (!alive(x) || x.hp <= 0) return;
  const A = own(w, u), n = +v || 0, by = u.id;
  if (HOLDS[k]) {
    if (x.boss && k === 'charm') { afflict(w, x, 'Stunned', 1) && say(w, x.name, 'hesitates.', { tone: 'cast' }); return; }
    const turns = { stun: 1, para: 1, sleep: 4 }[k] || 2;
    if (afflict(w, x, HOLDS[k], (n || turns) + (['hold', 'grab', 'prone'].includes(k) && A.hold ? 1 : 0))) say(w, x.name, `${SAID[HOLDS[k]] || `is ${HOLDS[k].toLowerCase()}`}.`, { tone: 'cast' });
    return;
  }
  if (['yield', 'pay', 'turn'].includes(k) && x.boss && k !== 'pay') { if (afflict(w, x, 'Stunned', 1)) say(w, x.name, 'hesitates, but only for a moment.', { tone: 'cast' }); return; }
  const dice = rest[0];
  ({
    push: () => shove(w, u, x, n + (A.shove ? 2 : 0)), pull: () => shove(w, u, x, -n),
    yield: () => giveUp(w, x), pay: () => { const ch = w.sheets[u.charId], cost = 10 * x.danger * (x.boss ? 5 : 1); if (!R.pay(ch, cost)) { say(w, x.name, `wants ${cost} silver, and you do not have it.`, { tone: 'miss' }); return; } touchSheet(w, u); giveUp(w, x, `takes ${cost} silver and leaves.`); },
    turn: () => { give(w, x, 'turn', { r: n, by }); say(w, x.name, 'turns on its own side.', { tone: 'cast' }); settle(w); },
    taunt: () => give(w, x, 'taunt', { r: n, by }), weak: () => give(w, x, 'weak', { r: n, by }), open: () => give(w, x, 'open', { r: n, by }), slow: () => give(w, x, 'slow', { r: n, by }), mute: () => give(w, x, 'mute', { r: n, by }), feeble: () => give(w, x, 'feeble', { r: n, by }),
    gone: () => { give(w, x, 'gone', { r: n, by }); say(w, x.name, 'is gone for a moment.', { tone: 'cast' }); },
    soft: () => { give(w, x, 'soft', { v: Math.min(5, n + allOf(x, 'soft').reduce((s, f) => s + +f.v, 0)) }); say(w, x.name, `loses ${n} armor.`, { tone: 'cast' }); },
    lore: () => { give(w, x, 'known'); say(w, x.name, studied(w, x), { tone: 'good' }); }, talkup: () => give(w, x, 'talkup', { v: n }), critnext: () => give(w, x, 'critnext', { n: 1 }),
    burn: () => give(w, x, 'burn', { v: dice || a.dmg, r: n, by }), mark: () => give(w, x, 'mark', { v: a.dmg, by }), slowly: () => give(w, x, 'doom', { v: a.dmg, r: 3, by }),
    dmg: () => { if (v) hurt(w, x, D.roll(v).total, '', {}, { by: u }); }, echo: () => (u.last ? hurt(w, x, u.last, '', {}, { by: u }) : 0),
    steal: () => pinch(w, u, x), swingall: () => { const b = R.derive(w.sheets[u.charId]).attacks.map((q, i) => ({ ...q, i })).filter((q) => q.style !== 'ranged').sort((p, q) => q.hit + q.mod - p.hit - p.mod)[0]; swing(w, u, x, { name: b.name, aim: b.hit, mode: b.mode, dice: plus(b.dice, b.mod), hue: 190, weapon: true, fist: b.style === 'unarmed' }); },
    cure: () => { x.fx = x.fx.filter((f) => !['each', 'regen'].includes(f.k)); },
  }[k] || (() => {}))();
}
// What a hero who knows about monsters can tell about one.
export function studied(w, x) {
  const e = enemy(x.ref), low = e && Object.entries(e.resists).sort((p, q) => p[1] - q[1])[0][0];
  const long = { Str: 'Strength', Dex: 'Dexterity', Con: 'Constitution', Int: 'Intelligence', Wis: 'Wisdom', Cha: 'Charisma' }[low];
  return `${x.hp} of ${x.max} health, armor ${armorOf(w, x)}${long ? `, worst at resisting with ${long}` : ''}.`;
}
// Can this hero see an enemy's numbers?
export const knows = (w, u, x) => !!fxOf(x, 'known') || (u?.kind === 'hero' && !!own(w, u).lore);

// Puts something new in a hero's bag. Equal things share a line.
function gain(ch, what) {
  const item = cleanItem({ ...what, id: newId(), qty: 1, equipped: false });
  const same = ['other', 'scroll'].includes(item.kind) && ch.items.find((i) => i.kind === item.kind && i.name === item.name && i.spell === item.spell && i.qty < 9999);
  if (same) { same.qty += 1; return same; }
  ch.items.push(item);
  G.tryOn(ch, item);
  return item;
}
const WEALTH = [15, 30, 60, 120, 250];
function pocket(w, u, text) {
  const ch = w.sheets[u.charId], things = [];
  for (const [, n, c] of text.matchAll(/(\d+) (gold|silver|copper)/g)) ch.coins[c] = Math.min(9999999, ch.coins[c] + +n);
  for (const s of text.replace(/(\d+) (gold|silver|copper)/g, '').replace(/\.$/, '').split(/, | and (?=[a-z]* ?[a-zA-Z])/).map((x) => x.trim()).filter((x) => x.length > 2)) things.push(s);
  const news = [];
  for (const s of things) if (ch.items.length < 200) news.push(gain(ch, G.gearFrom(s) || { name: s.replace(/^an? (?=.*potion)/i, '').replace(/^./, (c) => c.toUpperCase()), kind: 'other' }));
  touchSheet(w, u);
  // Better gear than what they had is put on at once.
  return news.filter((i) => i.equipped).map((i) => i.name).join(' and ');
}
function pinch(w, u, x) {
  if (fxOf(x, 'robbed')) return false;
  give(w, x, 'robbed');
  const n = x.danger * (5 + D.die(6));
  const found = D.die(4) === 1 ? `${n} silver and a healing potion (2d4+2)` : `${n} silver`;
  pocket(w, u, found);
  say(w, u.name, `takes ${found} from ${x.name}.`, { tone: 'good', fx: { k: 'loot', x: u.x, y: u.y } });
  return true;
}
function potion(w, u, dice) {
  const ch = w.sheets[u.charId], many = own(w, u).doublebrew ? 2 : 1;
  for (let i = 0; i < many; i++) if (ch.items.length < 200) gain(ch, { name: `Healing potion (${dice})`, kind: 'other' });
  touchSheet(w, u);
  say(w, u.name, `has ${many > 1 ? 'two new healing potions' : 'a new healing potion'}.`, { tone: 'good' });
}

// One effect on the hero who uses it, or on a friend.
function help(w, u, x, a, [k, v, ...rest]) {
  if (!alive(x)) return;
  const n = +v || 0, dice = rest[0], ch = w.sheets[x.charId], by = u.id, last = (d = 1) => ({ r: n || d, by });
  ({
    each: () => give(w, x, 'each', { v: dice || a.dmg, ...last() }), next: () => give(w, x, 'next', { v: v || a.dmg, n: 1, by }), halve: () => give(w, x, 'halve', last()), aim: () => give(w, x, 'aim', { n: n || 1 }), exposed: () => give(w, x, 'exposed', last()), sure: () => give(w, x, 'sure', { n: 1 }), critnext: () => give(w, x, 'critnext', { n: 1 }), lose: () => give(w, x, 'lose', { n: 1 }),
    veil: () => give(w, x, 'veil', last()), guard: () => give(w, x, 'guard', { n: n || 1 }), quick: () => { give(w, x, 'quick', last()); if (w.turn === x.id) x.steps += x.speed; }, act: () => { x.act += n || 1; }, steps: () => { x.steps += x.speed * (n || 1); }, swings: () => give(w, x, 'swings', last()),
    shake: () => { for (const c of [...x.conditions]) if (c !== 'Invisible') relieve(w, x, c); x.fx = (x.fx || []).filter((f) => !['weak', 'soft', 'burn', 'slow', 'doom'].includes(f.k)); }, calmed: () => { for (const c of ['Frightened', 'Charmed']) if (x.conditions.includes(c)) relieve(w, x, c); },
    live: () => give(w, x, 'live', { n: 1 }), again: () => (x === u && w.turn === x.id ? (x.act += 1) : give(w, x, 'again', { n: 1 })), ambush: () => give(w, x, 'early', { n: 1 }), rewind: () => { if (x.was > x.hp) mend(w, x, x.was - x.hp); }, luck: () => give(w, x, 'luck', { n: n || 1 }), surf: () => give(w, x, 'surf', { n: n || 1 }),
    proof: () => give(w, x, 'proof', { v }), firm: () => give(w, x, 'firm'), rubble: () => give(w, x, 'rubble'), mirror: () => give(w, x, 'mirror', { n: 1 }), sanctuary: () => give(w, x, 'sanct', { r: 10 }), burstnext: () => give(w, x, 'burstnext', { v: a.dmg }), rider: () => give(w, x, 'rider', { v: [v, dice, a.id].join(':') }), drain: () => give(w, x, 'drain', { n: 1 }),
    temp: () => { if (v) { ch.temp = Math.max(ch.temp, n); touchSheet(w, x); } else if (x !== u) { ch.temp = Math.max(ch.temp, a.temp); touchSheet(w, x); } }, heal: () => mend(w, x, D.roll(v).total), regen: () => give(w, x, 'regen', { v: n, r: +dice || 5, by }), thorns: () => give(w, x, 'thorns', { v: a.dmg, r: n }), aurafire: () => give(w, x, 'aurafire', { v: dice, r: n }),
    invis: () => { afflict(w, x, 'Invisible', 30); }, mp: () => { ch.mp = Math.min(R.derive(ch).maxMp, ch.mp + n); touchSheet(w, x); }, refresh: () => { const id = Object.keys(ch.uses).find((q) => q !== a.id); if (id) { delete ch.uses[id]; touchSheet(w, x); say(w, x.name, `can use ${ABILITIES.get(id)?.name || 'an ability'} again.`, { tone: 'good' }); } },
    share: () => { const some = Math.min(20, x.max - x.hp, u.hp - 1); if (some > 0) { mend(w, x, some); R.damage(w.sheets[u.charId], some); touchSheet(w, u); } },
    fetch: () => { const c = freeNear(w, u, 3); if (c && far(x, u) > 1) jump(w, x, c.x, c.y); }, gather: () => { const c = x !== u && far(x, u) > 2 && freeNear(w, u, 6); if (c) jump(w, x, c.x, c.y); }, swap: () => { const c = { x: x.x, y: x.y }; jump(w, x, u.x, u.y); jump(w, u, c.x, c.y); },
    shape: () => give(w, x, 'shape', { v }), rest: () => { rested(w, [x], false); }, dmgself: () => { ch.hp = 1; touchSheet(w, x); },
    loot: () => { const found = loot(power(w).tier, v === 'rich', [w.sheets[x.charId]]); pocket(w, x, found); say(w, x.name, `has something of worth: ${found}`, { tone: 'good', fx: { k: 'loot', x: x.x, y: x.y } }); }, gold: () => { const some = WEALTH[power(w).tier - 1]; pocket(w, x, `${some} silver`); say(w, x.name, `makes ${some} silver.`, { tone: 'good' }); }, potion: () => potion(w, x, v),
    pet: () => { const kind = petOf([v, ...rest].join(':')); for (let i = 0; i < kind.many; i++) addPet(w, u, kind, 10); say(w, u.name, 'is not alone any more.', { tone: 'good' }); },
    scout: () => scout(w, u, true), search: () => searchRoom(w, u, 99), unlock: () => { const l = locksNear(w, u); for (const d of l) d.state = 'shut'; say(w, u.name, `opens ${l.length > 1 ? 'every lock' : 'the lock'} here.`, { tone: 'good' }); },
    trapoff: () => { const r = roomOf(w, u); if (r?.trap) { r.trap.found = r.trap.done = true; say(w, u.name, `makes a trap safe: ${r.trap.name}.`, { tone: 'good', fx: { k: 'spot', x: r.trap.x, y: r.trap.y } }); } },
    trapfoe: () => { const t = roomOf(w, u)?.trap, foes = present(w); t.found = t.done = true; for (const f of foes) hurt(w, f, D.roll(t.dmg).total, '', {}, { by: u }); say(w, u.name, `turns the trap around: ${t.name}.`, { tone: 'good' }); },
    escape: () => { calm(w); goBack(w, false); say(w, '', `The party gets away and is back in ${w.rooms[0].name}.`, { tone: 'good' }); },
  }[k] || (() => {}))();
}
const locksNear = (w, u) => { const r = roomOf(w, u); return w.doors.filter((d) => d.state === 'locked' && !d.hidden && (!r || d.from === r.id || d.to === r.id)); };
const doorsHere = (w, u) => { const r = roomOf(w, u); return w.doors.filter((d) => d.state !== 'open' && !d.hidden && (r ? d.from === r.id || d.to === r.id : far(d, u) <= 1)); };

// Says what waits behind the doors of this room. The app builds the rooms it has to look into.
function scout(w, u, all, doors = doorsHere(w, u)) {
  for (const d of doors) {
    if (!d.to && w.auto.rooms) { const p = nextRoom(w, d); if (p) { build(w, d, p); wayOn(w, p.room); } else { blocked(w, d); wayOn(w, u); continue; } }
    const here = roomOf(w, u)?.id, room = w.rooms.find((r) => r.id === (d.to === here ? d.from : d.to));
    d.heard = true;
    if (!room) { say(w, u.name, 'wants to know what is behind a door. Only the dungeon master can say.', { tone: 'ask', fx: { k: 'spot', x: d.x, y: d.y } }); continue; }
    const n = {}; for (const f of w.units.filter((x) => foeOf(x) && alive(x) && roomOf(w, x) === room)) n[f.base] = (n[f.base] || 0) + 1;
    const foes = Object.entries(n).map(([k, v]) => (v > 1 ? `${v} × ${k}` : k)), chest = w.props.some((p) => p.k === 'chest' && !p.used && roomOf(w, p) === room);
    d.note = [foes.join(' and ') || 'nobody', chest && 'a chest', room.trap && !room.trap.done && 'a trap'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');
    say(w, u.name, `knows what is behind the ${{ n: 'north', s: 'south', e: 'east', w: 'west' }[d.to === here ? BACK[d.dir] : d.dir]} door: ${d.note}.`, { tone: 'good', fx: { k: 'spot', x: d.x, y: d.y } });
  }
}
// Finds what is hidden in the room somebody stands in. 99 finds everything.
function searchRoom(w, u, roll) {
  const r = roomOf(w, u);
  let found = 0;
  if (!r) return 0;
  if (r.trap && !r.trap.found && roll >= r.trap.find) { found += 1; r.trap.found = true; say(w, u.name, `finds a trap: ${r.trap.name}.`, { tone: 'good', fx: { k: 'spot', x: r.trap.x, y: r.trap.y } }); }
  if (r.secret && !r.secret.found && roll >= r.secret.dc) {
    found += 1; r.secret.found = true;
    const free = !unitAt(w, r.secret.x, r.secret.y) && !w.props.some((p) => p.x === r.secret.x && p.y === r.secret.y), c = free ? r.secret : freeNear(w, r.secret, 6);
    if (c) { w.props.push({ id: newId(), k: 'chest', x: c.x, y: c.y, used: false, loot: r.secret.loot }); say(w, u.name, 'finds a hidden chest!', { tone: 'good', fx: { k: 'spot', x: c.x, y: c.y } }); }
  }
  for (const d of w.doors) if (d.hidden && (d.from === r.id || d.to === r.id) && roll >= 13) { found += 1; d.hidden = false; say(w, u.name, 'finds a secret door!', { tone: 'good', fx: { k: 'spot', x: d.x, y: d.y } }); }
  return found;
}
// Walking in is enough for a hero with sharp eyes, or one who knows what is behind a door.
function notice(w, u) {
  const g = own(w, u), r = roomOf(w, u);
  if (!r || r.eyes?.includes(u.id)) return;
  (r.eyes ||= []).push(u.id);
  if (g.trapsee && r.trap && !r.trap.found) { r.trap.found = true; say(w, u.name, `notices a trap: ${r.trap.name}.`, { tone: 'good', fx: { k: 'spot', x: r.trap.x, y: r.trap.y } }); }
  if (g.find && (r.secret || r.trap || w.doors.some((d) => d.hidden))) searchRoom(w, u, g.find >= 99 ? 99 : R.derive(w.sheets[u.charId]).passive + g.find);
  if (g.sense && w.mode !== 'fight') { const l = doorsHere(w, u).filter((d) => !d.heard && (d.to || w.auto.rooms)); if (l.length) scout(w, u, false, l); }
}

// Says why an ability would do nothing right now, so that it is never wasted.
function wasted(w, u, p, who) {
  const ks = p.fx.map(([k]) => k), only = (...l) => ks.length && ks.every((k) => l.includes(k));
  if (w.mode !== 'fight' && ks.length && only(...FIGHT)) return 'Save that for a fight.';
  if (w.mode === 'fight' && ks.includes('rest')) return 'You cannot rest during a fight.';
  if (w.mode !== 'fight' && ks.includes('pet')) return 'They only stay for one fight, so call them when it starts.';
  if (only('shake') && !who.some((x) => x.conditions.some((c) => c !== 'Invisible') || (x.fx || []).some((f) => ['weak', 'soft', 'burn', 'slow', 'doom'].includes(f.k)))) return 'There is nothing to cure.';
  if (only('calmed') && !who.some((x) => x.conditions.some((c) => ['Frightened', 'Charmed'].includes(c)))) return 'Nobody is frightened or charmed.';
  if (only('rewind') && !who.some((x) => x.was > x.hp)) return 'Nobody was hurt this round.';
  if (only('fetch') && who.every((x) => far(x, u) <= 1)) return 'They are next to you already.';
  if (only('refresh') && !Object.keys(w.sheets[u.charId].uses).length) return 'You have not used anything up yet.';
  if (only('echo') && !u.last) return 'Nothing has hurt you yet.';
  if (ks.length && ks.every((k) => LOOK.includes(k) || k === 'lore') && w.mode === 'explore') {
    const r = roomOf(w, u), use = { scout: doorsHere(w, u).length, search: 1, unlock: locksNear(w, u).length, trapoff: r?.trap && !r.trap.done, trapfoe: 0, lore: 0 };
    if (!ks.some((k) => use[k])) return { scout: 'There is no closed door in this room.', unlock: 'There is no lock in this room.', trapoff: 'There is no trap here that you know of.', trapfoe: 'You need a trap and enemies in the same room.' }[ks[0]] || 'There is nothing to use that on.';
  }
  if (only('trapfoe') && !(roomOf(w, u)?.trap && !roomOf(w, u).trap.done && present(w).length)) return 'You need a trap and enemies in the same room.';
  return '';
}

// Anybody can read a scroll. It casts its spell once and is gone.
function useAbility(w, u, a, target, spot, scroll = null) {
  const ch = w.sheets[u.charId], p = powerOf(a);
  if (!scroll && !ch.owned.includes(a.id)) return 'You have not learned that.';
  if (p.dm) {
    if (w.auto.rooms) return NEEDS_MASTER;
    if (!R.canUse(ch, a)) return 'You have used that up. Rest to get it back.';
    R.spend(ch, a); touchSheet(w, u);
    say(w, u.name, `uses ${a.name}. ${a.text}`, { tone: 'ask' });
    return '';
  }
  if (!p.aim) return p.when ? 'That happens by itself when you need it.' : 'That is always on.';
  if (p.free && w.mode === 'fight' && !a.uses && !a.mp && u.did.includes(a.id)) return 'You can do that once each turn.';
  const spell = isSpell(a), shapes = spell && !scroll ? allOf(u, 'shape').map((f) => f.v) : [], cheap = shapes.includes('free') ? a.mp : 0;
  ch.mp += cheap;
  if (!scroll && !R.canUse(ch, a)) { ch.mp -= cheap; return ch.mp < (a.mp || 0) ? 'Not enough magic.' : 'You have used that up. Rest to get it back.'; }
  const wrong = aimed();
  if (typeof wrong === 'string') { ch.mp -= cheap; return wrong; }
  let who = wrong;
  const aim = aimOf(a, w, u), d = R.derive(ch), g = own(w, u);
  if (scroll) { const least = 2 + Math.floor(power(w).tier / 2); d.mods.mag = Math.max(d.mods.mag, least); d.attackMods.spell = Math.max(d.attackMods.spell, least); }
  const hostile = ['foe', 'foes', 'burst'].includes(aim.at) || (aim.at === 'spot' && !aim.go);
  if (shapes.includes('twice') && hostile && who.length === 1) { const more = present(w).filter((x) => x.hp > 0 && x !== who[0]).sort((x, y) => far(x, who[0]) - far(y, who[0]))[0]; if (more) who = [...who, more]; }
  if (!scroll) R.spend(ch, a); else if (scroll.qty > 1) scroll.qty -= 1; else ch.items = ch.items.filter((x) => x !== scroll);
  if (cheap) ch.mp = Math.max(0, ch.mp);
  if (shapes.includes('cheap')) ch.mp = Math.min(d.maxMp, ch.mp + 2);
  if (shapes.includes('seek')) give(w, u, 'seek', { n: 1 });
  if (spell && !scroll) u.fx = (u.fx || []).filter((f) => f.k !== 'shape');
  touchSheet(w, u);
  if (p.free && w.mode === 'fight') u.did.push(a.id);
  const hue = a.dmgType ? hueOf(a.dmgType) : a.path.hue, to = spot && aim.at === 'spot' ? spot : who[0] || u;
  say(w, u.name, `${scroll ? 'reads a scroll of' : 'uses'} ${a.name}. ${a.text}`, { tone: 'cast', fx: { k: hostile ? (['spot', 'burst', 'foes'].includes(aim.at) ? 'blast' : 'cast') : 'bless', x: to.x, y: to.y, from: [u.x, u.y], r: aim.radius || 0, hue } });
  const boost = shapes.includes('heavy') ? '+3d8' : '', dmg = a.dmg && !p.keeps ? a.dmg + boost : '';
  if (aim.go) {
    jump(w, u, spot.x, spot.y);
    if (p.fx.some(([k]) => k === 'zap')) for (const x of present(w).filter((q) => far(q, u) <= 1)) hurt(w, x, D.roll(a.dmg).total, '', {}, { by: u, type: a.dmgType });
    for (const f of p.fx) if (!['zap', 'through'].includes(f[0])) help(w, u, u, a, f);
    notice(w, u);
  } else if (hostile) {
    if (p.rush && far(u, who[0]) > 1) { const c = toward(w, u, [who[0]], p.rush); if (c) jump(w, u, c.x, c.y); }
    const fx = p.fx.filter(([k]) => !['near', 'three', 'gatherfoes', 'blinkaway', 'dmgself'].includes(k));
    // What the words promise beyond the codes, like being knocked down.
    const harm = !fx.length && HARM.find(([, re]) => re.test(a.text))?.[0], extra = harm ? [[Object.keys(HOLDS).find((k) => HOLDS[k] === harm)]] : fx;
    const roll = dmg && !a.atk && D.roll(dmg), dc = R.abilityDC(d, { ...a, save: p.save }) + (spell ? g.spelldc || 0 : 0);
    if (roll) say(w, u.name, `${a.name}: ${roll.total} ${a.dmgType}.${p.save ? ` Resist with ${dc} or more.` : ''}`, { roll: { ...roll, label: a.name }, tone: 'dice' });
    for (const x of who) {
      if (!alive(x) || !alive(u)) continue;
      const suffers = () => { for (const f of extra) suffer(w, u, x, a, f); };
      if (a.atk) { swing(w, u, x, { name: a.name, aim: d.attackMods[a.atk] + d.prof, mode: d.attackMode, dice: dmg, type: a.dmgType, ranged: aim.at === 'foes' || (aim.range > 2 && !p.rush), hue, magic: spell, fist: a.atk === 'unarmed', after: p.save ? () => { if (!resist(w, x, p.save, dc, true)) suffers(); } : suffers }); continue; }
      const held = p.save ? resist(w, x, p.save, dc, !roll, shapes.includes('hard')) : false;
      if (roll) hurt(w, x, held ? Math.floor(roll.total / 2) : roll.total, '', {}, { by: u, type: a.dmgType });
      if (!held) suffers();
    }
    if (p.fx.some(([k]) => k === 'gatherfoes')) for (const x of who) shove(w, spot || u, x, -aim.radius);
    if (p.fx.some(([k]) => k === 'blinkaway')) { const foes = present(w), c = [...grid(w, true).cells.keys()].map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; }).filter((q) => far(q, u) <= 6 && !unitAt(w, q.x, q.y) && open(grid(w), q.x, q.y)).sort((q, z) => Math.min(...foes.map((f) => far(f, z))) - Math.min(...foes.map((f) => far(f, q))))[0]; if (c) jump(w, u, c.x, c.y); }
    if (p.fx.some(([k]) => k === 'dmgself')) help(w, u, u, a, ['dmgself']);
    if (a.heal) mend(w, u, D.roll(a.heal).total);
  } else {
    if (a.heal && !p.fx.some(([k]) => k === 'heal')) {
      const r = D.roll(a.heal), split = p.fx.some(([k]) => k === 'split'), needy = split ? who.filter((x) => x.hp < x.max) : who;
      say(w, u.name, `${a.name}: ${r.total} healing.`, { roll: { ...r, label: a.name }, tone: 'dice' });
      for (const x of needy) mend(w, x, split ? Math.ceil(r.total / needy.length) : r.total);
    }
    const once = ['pet', 'escape', ...LOOK, 'loot', 'gold', 'potion'];
    for (const f of p.fx) for (const x of once.includes(f[0]) ? [u] : who) if (f[0] !== 'lore') help(w, u, x, a, f);
  }
  for (const f of p.me) help(w, u, u, a, f);
  settle(w);
  return '';

  // Everybody it reaches, or what is wrong with the aim.
  function aimed() {
    const at = aimOf(a, w, u), sight = grid(w);
    const foes = present(w).filter((x) => x.hp > 0), test = ONLY[p.only];
    if (at.at === 'spot') {
      if (!spot) return 'Choose where.';
      if (far(u, spot) > at.range) return 'That is too far away.';
      if (at.go) {
        if (p.fx.some(([k]) => k === 'act') || !open(sight, spot.x, spot.y) || unitAt(w, spot.x, spot.y) || !(sight.cells.get(`${spot.x},${spot.y}`)?.room.seen)) return 'You cannot stand there.';
        return p.fx.some(([k]) => k === 'through') || sees(w, u, spot, sight) ? [u] : 'You cannot see that spot from here.';
      }
      if (!sees(w, u, spot, sight)) return 'You cannot see that spot from here.';
    }
    if (at.at === 'foe' || at.at === 'friend') {
      if (!target || !alive(target)) return 'Choose a target.';
      if (at.at === 'foe' && !foeOf(target)) return 'Choose an enemy.';
      if (at.at === 'friend' && target.kind !== 'hero') return 'Choose yourself or a friend.';
      if (far(u, target) > at.range) return at.range <= 2 ? 'Move next to them first.' : 'That is too far away.';
      if (at.range < 99 && !sees(w, u, target, sight)) return 'You cannot see them from here.';
      if (test && !test[0](target)) return test[1];
      if (p.rush && far(u, target) > 1) { const c = toward(w, u, [target], p.rush); if (!c || far(c, target) > 1) return 'There is no way to run there.'; }
      const more = p.fx.some(([k]) => k === 'near') ? foes.filter((x) => x !== target && far(x, target) <= 2).slice(0, 1) : p.fx.some(([k]) => k === 'three') ? foes.filter((x) => x !== target && far(x, target) <= 6).sort((x, y) => far(x, target) - far(y, target)).slice(0, 2) : p.rush && p.rad ? foes.filter((x) => x !== target && far(x, target) <= p.rad) : [];
      return wasted(w, u, p, [target]) || [target, ...more];
    }
    if (['spot', 'burst', 'foes'].includes(at.at)) {
      const from = at.at === 'spot' ? spot : u;
      let l = foes.filter((x) => (at.at === 'foes' ? true : far(x, from) <= at.radius) && (at.at === 'foes' || sees(w, from, x, sight)));
      if (!l.length) return 'There is nobody to hit there.';
      if (test) l = l.filter(test[0]);
      return l.length ? l : test[1];
    }
    if (at.at === 'party') return wasted(w, u, p, ours(w, true)) || ours(w, true).filter((x) => !x.dead);
    if (at.at === 'allies') { const l = ours(w).filter((x) => x !== u); return l.length ? wasted(w, u, p, l) || l : 'You need a friend for that.'; }
    return wasted(w, u, p, [u]) || [u];
  }
}
// "control": there is no damage to halve, so a boss shrugs it off more easily.
function resist(w, u, key, dc, control = false, hard = false) {
  const k = key[0].toUpperCase() + key.slice(1).toLowerCase();
  const hero = u.kind === 'hero', g = own(w, u);
  const s = hero ? R.derive(w.sheets[u.charId]).saves.find((x) => x.name === k) : null;
  if (hero && spendFx(u, 'surf')) { say(w, u.name, 'resists without trying.', { tone: 'good' }); return true; }
  const mode = (s ? s.mode : 0) + (g.saveadv.has(k) ? 1 : 0) + (u.boss && control ? 1 : 0) - (hard ? 1 : 0);
  const r = tryFor(w, u, (s ? s.mod : u.kind === 'pet' ? 2 : enemy(u.ref)?.resists[k] || 0) + shared(w, u, 'aurasave'), mode, (x) => x.total >= dc);
  let good = r.total >= dc && !(helpless(u) && (k === 'Str' || k === 'Dex'));
  say(w, u.name, good ? 'resists.' : 'does not resist.', { roll: { ...r, label: `Resist, ${dc} or more` }, tone: good ? 'miss' : 'hit' });
  if (!good && hero && react(w, u, ['save'])) good = true;
  return good;
}

// ---------- Talking, hiding, stealing and looking around ----------

// Four ways to end a fight without a blow. Each hero gets one try with each enemy.
export const TALKS = { persuade: ['Persuade', 'Persuasion', 'talk'], trick: ['Trick', 'Deception', 'trick'], scare: ['Frighten', 'Intimidation', 'scare'], calm: ['Calm', 'Animal Handling', 'calmbeast'] };
const MUTE = /Skeleton|Zombie|Hand|Slime|Mushroom|Armor|Golem|Broom|Volcano|Worm|Mimic|Spirit/;
export function talksWith(w, u, x) {
  const kind = kindOf(x), g = own(w, u);
  if (kind === 'Beasts') return ['calm', 'scare', ...(g.talkbeast ? ['persuade', 'trick'] : [])];
  if (MUTE.test(x.base)) return [];
  if (kind === 'Monsters' && !g.talkbeast) return ['scare', 'calm'];
  if (kind === 'Undead') return ['scare', 'persuade'];
  return ['persuade', 'trick', 'scare'];
}
export function talkOdds(w, u, x, how) {
  const [, skill, key] = TALKS[how], g = own(w, u), s = R.derive(w.sheets[u.charId]).skills.find((q) => q.name === skill), last = present(w).length === 1;
  const tongue = [...g.tongue].some((t) => t === kindOf(x).replace(/ /g, '_')) ? 3 : 0;
  const mod = s.mod + (g[key] || 0) + (how === 'persuade' ? tongue : 0) + allOf(x, 'talkup').reduce((n, f) => n + +f.v, 0);
  const dc = 13 + x.danger + (x.hp * 2 > x.max ? 4 : 0) + (x.boss ? 5 : 0) - (last ? 3 : 0) - (x.conditions.includes('Frightened') && how === 'scare' ? 3 : 0);
  return { mod, dc, mode: s.mode, chance: Math.max(5, Math.min(95, (21 + mod - dc) * 5)) };
}
export const talkedTo = (w, u, x) => allOf(x, 'heard').filter((f) => f.by === u.id).reduce((s, f) => s + f.n, 0) > (own(w, u).retry ? 1 : 0);
function talk(w, u, x, how) {
  if (!x || !foeOf(x) || !alive(x) || !shown(w, x)) return 'Choose an enemy.';
  if (!TALKS[how] || !talksWith(w, u, x).includes(how)) return `${x.name} does not listen to that.`;
  if (far(u, x) > 6) return 'They are too far away to hear you.';
  if (talkedTo(w, u, x)) return 'They have heard enough from you.';
  if (x.boss && x.hp * 2 > x.max) return `${x.name} is too sure of winning to listen. Try again below half health.`;
  const { mod, dc, mode } = talkOdds(w, u, x, how), was = allOf(x, 'heard').find((f) => f.by === u.id);
  if (was) was.n += 1; else x.fx = [...x.fx, { k: 'heard', v: '', n: 1, r: 0, by: u.id }];
  const r = tryFor(w, u, mod, mode, (q) => q.total >= dc), good = r.total >= dc;
  say(w, u.name, `tries to ${{ persuade: 'talk sense into', trick: 'trick', scare: 'frighten', calm: 'calm' }[how]} ${x.name}. ${good ? 'It works!' : 'It does not work.'}`, { roll: { ...r, label: `${TALKS[how][1]}, ${dc} or more` }, tone: good ? 'good' : 'miss' });
  if (good) giveUp(w, x, { persuade: 'puts the weapons down and leaves.', trick: 'falls for it and hurries off.', scare: 'turns around and runs.', calm: 'calms down and wanders off.' }[how]);
  return '';
}
const check = (w, u, names) => R.derive(w.sheets[u.charId]).skills.filter((s) => names.includes(s.name)).sort((p, q) => q.mod - p.mod)[0];
function hide(w, u) {
  const g = own(w, u), foes = present(w).filter((x) => upright(x) && !helpless(x));
  if (u.conditions.includes('Invisible')) return 'You are hidden already.';
  if (!g.hideany && foes.some((x) => far(x, u) <= 1)) return 'Step away from your enemies first.';
  const s = check(w, u, ['Stealth']), dc = 11 + Math.ceil(Math.max(0, ...foes.map((x) => x.danger)) / 2), r = tryFor(w, u, s.mod + (g.hide || 0), s.mode, (q) => q.total >= dc);
  say(w, u.name, r.total >= dc ? 'is hidden. The next attack has advantage.' : 'finds nowhere to hide.', { roll: { ...r, label: `Stealth, ${dc} or more` }, tone: r.total >= dc ? 'good' : 'miss' });
  if (r.total >= dc) afflict(w, u, 'Invisible', 3);
  return '';
}
function steal(w, u, x) {
  if (!x || !foeOf(x) || !alive(x)) return 'Choose an enemy.';
  if (far(u, x) > 1) return 'Move next to them first.';
  if (fxOf(x, 'robbed')) return 'There is nothing left to take.';
  const s = check(w, u, ['Sleight of Hand']), dc = 11 + x.danger, r = tryFor(w, u, s.mod + (own(w, u).steal || 0), s.mode, (q) => q.total >= dc);
  if (r.total >= dc) pinch(w, u, x);
  say(w, u.name, r.total >= dc ? `has light fingers.` : `reaches for ${x.name}’s pockets, and is noticed.`, { roll: { ...r, label: `Sleight of Hand, ${dc} or more` }, tone: r.total >= dc ? 'good' : 'miss' });
  return '';
}
function rested(w, who, long) {
  for (const u of who) {
    const ch = w.sheets[u.charId], g = own(w, u);
    if (!ch) continue;
    const more = Math.max(0, ...ours(w, true).map((x) => own(w, x).rest || 0));
    R.rest(ch, long || !!g.fullrest);
    if (!long && more) R.heal(ch, more);
    if (long) for (const dice of g.brew) if (ch.items.filter((i) => /potion/i.test(i.name)).reduce((s, i) => s + i.qty, 0) < 6) potion(w, u, dice);
    ch.resting = false;
    touchSheet(w, u);
  }
}

// ---------- Moving, doors and things ----------

function walk(w, u, x, y, fighting) {
  const g = grid(w, u.kind === 'hero');
  const way = reach(w, u, fighting ? u.steps : Infinity, g).get(at(x, y));
  if (!way) return fighting && reach(w, u, Infinity, g).has(at(x, y)) ? `That is too far. You have ${u.steps} ${u.steps === 1 ? 'step' : 'steps'} left.` : 'You cannot get there.';
  if (way.taken) return 'Somebody is standing there.';
  if (!way.n) return '';
  let path = pathTo(way);
  const nodes = []; for (let s = way; s; s = s.from) nodes.unshift(s);
  // Walking onto a trap ends the walk there.
  let caught = null;
  if (u.kind === 'hero') {
    const notice = R.derive(w.sheets[u.charId]).passive + Math.min(20, own(w, u).find || 0), always = own(w, u).trapsee;
    for (let i = 1; i < path.length; i++) {
      const t = g.cells.get(at(...path[i]))?.room.trap;
      if (!t || t.done) continue;
      const near = far(t, { x: path[i][0], y: path[i][1] });
      if (!t.found && near <= t.r + 2 && near > t.r && (always || notice >= t.find)) {
        t.found = true;
        const seat = nodes.slice(0, i + 1).findLastIndex((n) => !n.taken);
        path = path.slice(0, seat + 1);
        say(w, u.name, `spots a trap: ${t.name}.`, { tone: 'good', fx: { k: 'spot', x: t.x, y: t.y } });
        break;
      }
      if (near <= t.r && !nodes[i].taken) { path = path.slice(0, i + 1); caught = t; break; }
    }
  }
  const [ex, ey] = path.at(-1);
  if (fighting) { u.steps -= nodes[path.length - 1].n; u.went = (u.went || 0) + nodes[path.length - 1].n; }
  Object.assign(u, { x: ex, y: ey });
  if (path.length > 1) say(w, u.name, '', { tone: 'move', fx: { k: 'move', id: u.id, path } });
  if (caught) spring(w, caught);
  if (u.kind === 'hero') { if (!fighting) follow(w, u); notice(w, u); }
  return '';
}
function spring(w, t) {
  t.found = t.done = true;
  say(w, '', `${t.name}! ${t.text.split('. ')[0]}.`, { tone: 'bad', fx: { k: 'blast', x: t.x, y: t.y, r: t.r, hue: hueOf(t.type) } });
  const r = D.roll(t.dmg);
  for (const u of w.units.filter((x) => alive(x) && far(x, t) <= t.r)) hurt(w, u, resist(w, u, t.save, t.dc) ? Math.floor(r.total / 2) : r.total, '', {}, { type: t.type });
}

export function reveal(w, room) {
  if (!room || room.seen) return;
  room.seen = true;
  say(w, '', `${room.name}. ${room.text}`, { tone: 'scene', fx: { k: 'room', id: room.id } });
  if (present(w).length) startFight(w); else finish(w);
}
function openDoor(w, u, d) {
  if (d.state === 'open') return '';
  if (d.state === 'locked' && own(w, u).lock >= 99) { d.state = 'shut'; say(w, u.name, 'opens the lock without even looking.', { tone: 'good' }); }
  if (d.state === 'locked') {
    const mods = R.derive(w.sheets[u.charId]).mods;
    const r = tryFor(w, u, Math.max(mods.str, mods.dex) + (own(w, u).lock || 0), 0, (x) => x.total >= 12);
    say(w, u.name, r.total >= 12 ? 'gets the lock open.' : 'cannot open the lock.', { roll: { ...r, label: 'Force or pick the lock, 12 or more' }, tone: r.total >= 12 ? 'good' : 'miss' });
    if (r.total < 12) return '';
    d.state = 'shut';
  }
  if (!d.to) {
    if (w.auto.rooms) {
      const p = nextRoom(w, d);
      if (!p) { const wrong = blocked(w, d); wayOn(w, u); return wrong; }
      build(w, d, p);
      wayOn(w, p.room);
    } else {
      w.ask = { door: d.id, by: u.name };
      say(w, u.name, 'opens a door and looks into the dark.', { tone: 'ask' });
      return '';
    }
  }
  d.state = 'open';
  if (w.ask?.door === d.id) w.ask = null;
  say(w, u.name, 'opens the door.', { tone: 'move', fx: { k: 'door', x: d.x, y: d.y } });
  for (const id of [d.to, d.from]) reveal(w, w.rooms.find((r) => r.id === id));
  for (const x of ours(w)) if (w.rooms.length) notice(w, x);
  return '';
}
// What the app puts behind a door. The boss waits behind the last one that is
// needed, and there is always a way to get to it.
const SOFT = ['trap', 'treasure', 'treasure', 'puzzle', 'rest', 'empty'];
function nextRoom(w, d) {
  const n = w.rooms.length, boss = w.rooms.some((r) => r.inside === 'boss');
  const others = w.doors.some((x) => !x.to && x !== d && !x.hidden);
  // Behind a secret door there is always something worth finding.
  if (d.secret) return plan(w, d, { size: 'small', inside: 'treasure', ways: 0 });
  const size = pick(['small', 'medium', 'medium', 'large']);
  if (!boss && n >= w.goal) { const p = plan(w, d, { size: 'large', inside: 'boss' }); if (p) return p; }
  // Side rooms after the boss is placed lead nowhere new, so the dungeon ends.
  if (boss) return plan(w, d, { size, inside: pick(['easy', 'fair', ...SOFT]), ways: 0 });
  // A first fight early on, never two quiet rooms in a row, and a rest before the end.
  const last = w.rooms.at(-1)?.inside, fights = ['easy', 'fair', 'fair', 'hard'];
  const inside = n === 1 ? 'easy' : n === w.goal - 1 && !w.rooms.some((r) => r.inside === 'rest') ? 'rest' : SOFT.includes(last) ? pick(fights) : D.die(5) < 4 ? pick(SOFT) : pick(fights);
  let p = null;
  for (let i = 0; i < 6; i++) { p = plan(w, d, { size: i > 2 ? 'small' : size, inside }) || p; if (p && (others || p.exits.length)) return p; }
  return (n >= 3 && plan(w, d, { inside: 'boss' })) || p;
}
// If every door is used up and the boss is still missing, there is a way further down.
function wayOn(w, near) {
  if (w.done || w.doors.some((d) => !d.to && !d.secret) || w.rooms.some((r) => r.inside === 'boss') || w.props.some((p) => ['stairs', 'trapdoor'].includes(p.k))) return;
  const c = freeNear(w, near.rows ? middle(near) : near, 99);
  if (c) w.props.push({ id: newId(), k: 'trapdoor', ...c, used: false });
}
export function blocked(w, d) {
  w.doors = w.doors.filter((x) => x !== d);
  if (w.ask?.door === d.id) w.ask = null;
  say(w, '', 'Behind the door there is only fallen stone.', { tone: 'miss' });
  return '';
}

function useProp(w, u, p) {
  const ch = w.sheets[u.charId];
  if (p.used) return 'There is nothing left to do here.';
  const fx = { k: 'spot', x: p.x, y: p.y };
  p.used = true;
  if (p.k === 'chest') {
    const on = pocket(w, u, p.loot || '5 silver');
    say(w, u.name, `opens the chest: ${p.loot || '5 silver'}${on ? ` They use the ${on} from now on.` : ''}`, { tone: 'good', fx: { ...fx, k: 'loot' } });
    if (own(w, u).loot) { const more = `${5 * own(w, u).loot * power(w).tier + D.die(20)} silver and a healing potion (2d4+2)`; pocket(w, u, more); say(w, u.name, `looks twice and finds ${more} more.`, { tone: 'good' }); }
  }
  else if (p.k === 'coins') { const n = D.die(20) + 10; ch.coins.silver += n; say(w, u.name, `picks up ${n} silver.`, { tone: 'good', fx: { ...fx, k: 'loot' } }); w.props = w.props.filter((x) => x !== p); }
  else if (['crate', 'barrel', 'jar'].includes(p.k)) { const n = D.die(3) === 1 ? D.die(6) : 0; ch.coins.silver += n; say(w, u.name, `breaks the ${p.k}. ${n ? `${n} silver inside.` : 'It is empty.'}`, { fx: { ...fx, k: 'smash' } }); }
  else if (p.k === 'fountain') { const r = D.roll('2d6'); say(w, u.name, 'drinks from the fountain.', { roll: { ...r, label: 'Fountain' }, tone: 'dice' }); touchSheet(w, u); mend(w, u, r.total); return ''; }
  else if (p.k === 'fire') {
    if (w.mode === 'fight') { p.used = false; return 'You cannot rest during a fight.'; }
    rested(w, ours(w, true).filter((x) => !x.dead), false);
    say(w, '', 'The party rests by the fire. Half of everyone’s health and magic comes back.', { tone: 'good', fx: { ...fx, k: 'bless', r: 2, hue: 40 } });
  } else if (p.k === 'altar') {
    const luck = D.die(6);
    if (luck === 1) { say(w, u.name, 'touches the altar. It bites.', { tone: 'bad' }); touchSheet(w, u); hurt(w, u, D.die(6)); return ''; }
    if (luck <= 3) { ch.temp = Math.max(ch.temp, 8); say(w, u.name, 'feels protected: 8 extra health.', { tone: 'good', fx: { ...fx, k: 'bless', hue: 85 } }); }
    else if (luck <= 5) { ch.mp = R.derive(ch).maxMp; ch.uses = {}; say(w, u.name, 'feels new again. Magic and used abilities are back.', { tone: 'good', fx: { ...fx, k: 'bless', hue: 260 } }); }
    else { ch.xp = Math.min(9999, ch.xp + 1); say(w, u.name, 'remembers something they never knew: 1 XP.', { tone: 'good', fx: { ...fx, k: 'bless', hue: 85 } }); }
  } else if (p.k === 'shelf') {
    const s = R.derive(ch).skills.find((x) => x.name === 'Investigation');
    const r = D.d20(s.mod, s.mode);
    say(w, u.name, r.total >= 12 ? `finds a note: “${IDEAS.rumor[1]().text}”` : 'finds only dust and old bills.', { roll: { ...r, label: 'Investigation, 12 or more' }, tone: r.total >= 12 ? 'good' : 'miss' });
  } else if (p.k === 'lever') {
    const locks = w.doors.filter((d) => d.state === 'locked' && w.rooms.some((r) => r.seen && (r.id === d.from || r.id === d.to)));
    for (const d of locks) d.state = 'shut';
    say(w, u.name, `pulls the lever. ${locks.length ? 'Somewhere, a lock clicks open.' : 'Something heavy moves, far away.'}`, { tone: 'good' });
  } else if (p.k === 'exit') {
    p.used = false;
    if (w.mode === 'fight') return 'Not while there is a fight.';
    w.out = true;
    return '';
  } else if (WAYS[p.k]) {
    p.used = false;
    if (w.mode === 'fight') return 'Not while there is a fight.';
    leave(w, p, p.k, p.k === 'portal' && !p.to ? pick(placeNames.filter((k) => k !== w.place)) : w.place);
    return '';
  } else { p.used = false; return 'Nothing happens.'; }
  touchSheet(w, u);
  return '';
}

// ---------- What a player, or the dungeon master for them, can do ----------

const DEEDS = {
  move(w, u, i) { return walk(w, u, i.x, i.y, w.mode === 'fight'); },
  attack(w, u, i) {
    const b = w.units.find((x) => x.id === i.target);
    if (!b || !alive(b) || b === u || (u.kind === 'hero' && !shown(w, b))) return 'Choose a target.';
    let hit;
    if (u.kind === 'hero') {
      const a = R.derive(w.sheets[u.charId]).attacks[i.i || 0];
      if (!a) return 'You are not holding that.';
      hit = { name: a.name, aim: a.hit, mode: a.mode, dice: plus(a.dice, a.mod), ranged: a.style === 'ranged', hue: 190, weapon: true, fist: a.style === 'unarmed' };
    } else if (u.kind === 'pet') {
      hit = { name: 'Attack', aim: u.aim, dice: u.dice, ranged: u.shot, hue: u.hue };
    } else {
      const s = foeStats(u);
      const a = s?.attacks[i.i || 0];
      if (!a) return 'No such attack.';
      if (a.save) {
        if (far(u, b) > 6 || !sees(w, u, b)) return 'That is too far away.';
        spendAct(w, u);
        const bounced = b.kind === 'hero' && (spendFx(b, 'mirror') ? 'mirror' : react(w, b, ['spell'])?.does);
        say(w, u.name, `${a.name}!`, { tone: 'cast', fx: { k: 'blast', x: b.x, y: b.y, from: [u.x, u.y], r: 0, hue: hueOf(a.type) } });
        const r = a.dmg && D.roll(a.dmg);
        if (r) say(w, u.name, `${a.name}: ${r.total} ${a.type}.`, { roll: { ...r, label: a.name }, tone: 'dice' });
        if (bounced) { say(w, b.name, bounced === 'mirror' ? 'sends it straight back.' : 'is not touched by it.', { tone: 'good' }); if (bounced === 'mirror' && r) hurt(w, u, r.total, '', {}, { by: b }); return ''; }
        const ok = resist(w, b, a.save, s.dc);
        if (r) hurt(w, b, Math.floor((ok ? (own(w, b).evasion ? 0 : r.total / 2) : r.total) / (fxOf(u, 'feeble') ? 2 : 1)), '', {}, { by: u, type: a.type });
        const name = { stuck: 'Restrained', stone: 'Paralyzed' }[a.type] || a.type[0].toUpperCase() + a.type.slice(1);
        if (!r && !ok && upright(b) && afflict(w, b, name, ['Paralyzed', 'Stunned', 'Unconscious'].includes(name) ? 1 : 2)) say(w, b.name, `is ${a.type}.`, { tone: 'bad' });
        return '';
      }
      const under = (f) => u.conditions.some((c) => R.CONDITIONS[c][f]);
      hit = { name: a.name, aim: s.aim, mode: (under('attackAdv') ? 1 : 0) - (under('attack') ? 1 : 0), dice: a.dmg, type: a.type, ranged: a.far, hue: hueOf(a.type) };
    }
    if (far(u, b) > reachOf(w, u, hit.ranged)) return hit.ranged ? 'That is too far away.' : 'Move next to them first.';
    if (!sees(w, u, b)) return 'You cannot see them from here.';
    if (w.mode === 'fight' && u.kind === 'hero' && u.act < 1) { u.did.push('second'); u.act += 1; }
    spendAct(w, u);
    swing(w, u, b, hit);
    return '';
  },
  ability(w, u, i) {
    const a = ABILITIES.get(i.id);
    if (!a || u.kind !== 'hero') return 'You cannot do that.';
    const t = w.units.find((x) => x.id === i.target);
    const free = isFree(u, a), wrong = useAbility(w, u, a, t, Number.isInteger(i.x) && Number.isInteger(i.y) ? { x: i.x, y: i.y } : null);
    // Free ones cost nothing, and neither do the ones only a dungeon master can run.
    if (!wrong && !free) spendAct(w, u);
    return wrong;
  },
  scroll(w, u, i) {
    const item = u.kind === 'hero' && w.sheets[u.charId].items.find((x) => x.id === i.id && x.kind === 'scroll'), a = item && ABILITIES.get(item.spell);
    if (!a) return 'You cannot do that.';
    const wrong = useAbility(w, u, a, w.units.find((x) => x.id === i.target), Number.isInteger(i.x) && Number.isInteger(i.y) ? { x: i.x, y: i.y } : null, item);
    if (!wrong) spendAct(w, u);
    return wrong;
  },
  door(w, u, i) {
    const d = w.doors.find((x) => x.id === i.id);
    if (!d || d.hidden || u.kind !== 'hero') return 'There is no door there.';
    if (far(u, d) > 1 || (u.x !== d.x && u.y !== d.y)) return 'Stand in front of the door first.';
    const wrong = openDoor(w, u, d);
    return wrong;
  },
  use(w, u, i) {
    const p = w.props.find((x) => x.id === i.id);
    if (!p || u.kind !== 'hero' || !PROPS[p.k].use) return 'You cannot use that.';
    if (far(u, p) > 1) return 'Move next to it first.';
    const wrong = useProp(w, u, p);
    if (!wrong) spendAct(w, u);
    return wrong;
  },
  disarm(w, u, i) {
    const t = w.rooms.find((r) => r.id === i.id)?.trap;
    if (!t || !t.found || t.done || u.kind !== 'hero') return 'There is no trap there.';
    if (far(u, t) > t.r + 1) return 'Get a little closer first.';
    const { mods } = R.derive(w.sheets[u.charId]);
    const sure = own(w, u).trap >= 99, r = tryFor(w, u, Math.max(mods.dex, mods.cra) + (own(w, u).trap || 0), 0, (x) => x.total >= t.dc);
    spendAct(w, u);
    if (sure || r.total >= t.dc) { t.done = true; say(w, u.name, `makes the trap safe: ${t.name}.`, { roll: { ...r, label: `Disarm, ${t.dc} or more` }, tone: 'good' }); }
    else { say(w, u.name, 'sets the trap off!', { roll: { ...r, label: `Disarm, ${t.dc} or more` }, tone: 'bad' }); spring(w, t); }
    return '';
  },
  talk(w, u, i) { const free = own(w, u).firstword && w.round === 1, wrong = talk(w, u, w.units.find((x) => x.id === i.target), i.how); if (!wrong && !free && w.mode === 'fight' && u.act > 0) spendAct(w, u); return wrong; },
  hide(w, u) { if (w.mode !== 'fight') return 'There is nobody to hide from.'; const wrong = hide(w, u); if (!wrong && !own(w, u).quickhide) spendAct(w, u); return wrong; },
  steal(w, u, i) { const wrong = steal(w, u, w.units.find((x) => x.id === i.target)); if (!wrong) spendAct(w, u); return wrong; },
  // Everybody gets one good look at each room, and one ear at each door.
  search(w, u) {
    const r = roomOf(w, u);
    if (!r) return 'Step inside a room first.';
    if (r.tried?.includes(u.id)) return 'You have looked everywhere here.';
    (r.tried ||= []).push(u.id);
    const s = check(w, u, ['Perception', 'Investigation']), roll = D.d20(s.mod + Math.min(20, own(w, u).find || 0), s.mode);
    say(w, u.name, 'searches the room.', { roll: { ...roll, label: s.name }, tone: 'dice' });
    spendAct(w, u);
    if (!searchRoom(w, u, roll.total)) say(w, u.name, 'finds nothing.', { tone: 'miss' });
    return '';
  },
  listen(w, u, i) {
    const d = w.doors.find((x) => x.id === i.id);
    if (!d || d.hidden || d.state === 'open' || far(u, d) > 1) return 'Stand in front of a closed door first.';
    if (d.heard) return 'There is nothing more to hear.';
    const s = check(w, u, ['Perception']), r = tryFor(w, u, s.mod, s.mode, (x) => x.total >= 12);
    d.heard = true;
    spendAct(w, u);
    say(w, u.name, r.total >= 12 ? 'listens at the door.' : 'listens at the door, and hears nothing.', { roll: { ...r, label: 'Perception, 12 or more' }, tone: r.total >= 12 ? 'good' : 'miss' });
    if (r.total >= 12) scout(w, u, false, [d]);
    return '';
  },
  dash(w, u) { u.steps += u.speed; spendAct(w, u); say(w, u.name, 'runs.', { tone: 'move' }); return ''; },
  dodge(w, u) { spendAct(w, u); u.dodge = true; say(w, u.name, 'gets ready to dodge. Attacks against them roll worst of 2.', { tone: 'move' }); return ''; },
  drink(w, u, i) {
    const ch = w.sheets[u.charId];
    const item = ch?.items.find((x) => x.id === i.id);
    const what = item?.kind === 'other' && drinking(item.name);
    if (!what) return 'You cannot drink that.';
    if (what.code && w.mode !== 'fight' && ['each', 'halve', 'quick', 'invis'].includes(what.code[0])) return 'Save that for a fight.';
    const b = w.units.find((x) => x.id === i.target && x.kind === 'hero' && far(x, u) <= 1) || u;
    if (item.qty > 1) item.qty -= 1; else ch.items = ch.items.filter((x) => x !== item);
    spendAct(w, u);
    touchSheet(w, u);
    if (what.code) {
      say(w, u.name, `${b === u ? 'drinks' : `gives ${b.name}`} a ${what.name.toLowerCase()}: ${what.text}.`, { tone: 'good', fx: { k: 'bless', x: b.x, y: b.y, from: [u.x, u.y], hue: 330 } });
      help(w, u, b, null, what.code);
      return '';
    }
    const r = D.roll(what.heal || what.mp);
    say(w, u.name, `${b === u ? 'drinks' : `gives ${b.name}`} a ${what.name.toLowerCase()}.`, { roll: { ...r, label: 'Potion' }, tone: 'dice' });
    if (what.heal) mend(w, b, r.total); else help(w, u, b, null, ['mp', r.total]);
    return '';
  },
  death(w, u) {
    const ch = w.sheets[u.charId];
    if (!ch || ch.hp > 0 || ch.death.fail >= 3 || ch.death.pass >= 3) return 'There is nothing to roll for.';
    const r = D.d20(0, R.derive(ch).deathAdv || shared(w, u, 'auradeath') ? 1 : 0);
    spendAct(w, u);
    if (r.natural === 20) R.heal(ch, 1);
    else if (r.natural === 1) ch.death.fail = Math.min(3, ch.death.fail + 2);
    else if (r.total >= 10) ch.death.pass = Math.min(3, ch.death.pass + 1);
    else ch.death.fail = Math.min(3, ch.death.fail + 1);
    touchSheet(w, u);
    say(w, u.name, r.natural === 20 ? 'gets back up with 1 health!' : ch.death.fail >= 3 ? 'has died.' : ch.death.pass >= 3 ? 'is stable.' : `${r.total >= 10 ? 'holds on' : 'slips away a little'}: ${ch.death.pass} good, ${ch.death.fail} bad.`, { roll: { ...r, label: 'Death save' }, tone: r.total >= 10 ? 'good' : 'bad' });
    return '';
  },
  end(w, u) { if (w.turn === u.id) nextTurn(w); return ''; },
};
const spendAct = (w, u) => { if (w.mode === 'fight') u.act -= 1; };
// How far a weapon goes in these hands.
export const reachOf = (w, u, ranged) => (ranged ? REACH * (own(w, u).farshot ? 2 : 1) : 1 + (own(w, u).reach ? 1 : 0));
export const isFree = (u, a) => { const p = powerOf(a); return p.free || p.dm || (isSpell(a) && allOf(u, 'shape').some((f) => f.v === 'late')); };
// Is there a second attack left after the action is gone?
export function canSwing(w, u, i) {
  if (u.act > 0) return true;
  const a = u.kind === 'hero' && R.derive(w.sheets[u.charId]).attacks[i], g = own(w, u);
  return !!a && !u.did.includes('second') && u.did.includes('attack') && (!!g.swing[a.style === 'ranged' ? 'ranged' : 'melee'] || (a.style !== 'ranged' && !!fxOf(u, 'swings')));
}
const FREE = ['move', 'end', 'door'];
// Things anybody can do at any time, even when it is not their turn.
const ANYTIME = {
  roll(w, u, i) {
    const label = str(i.label, 60) || 'Roll';
    const mode = num(i.mode, -1, 1, 0);
    if (i.dice) { const r = D.roll(str(i.dice, 30)); if (!r) return 'Write dice like 2d6+3.'; say(w, u?.name || 'Dungeon master', `rolls ${str(i.dice, 30)}: ${r.total}.`, { roll: { ...r, label }, tone: 'dice' }); return ''; }
    let mod = 0, m = mode;
    if (u?.kind === 'hero') {
      const d = R.derive(w.sheets[u.charId]);
      const s = d.skills.find((x) => x.name === i.skill) || d.saves.find((x) => x.name === i.save);
      const score = DISCIPLINES.find((x) => x.key === i.score);
      if (s) { mod = s.mod; m = Math.sign(m + s.mode); } else if (score) { mod = d.mods[score.key]; m = Math.sign(m + d.checkMode(score.key)); }
    }
    const r = D.d20(mod, m);
    say(w, u?.name || 'Dungeon master', `${label}: ${r.total}.`, { roll: { ...r, label }, tone: 'dice' });
    return '';
  },
  say(w, u, i) { const text = str(i.text, 300).trim(); if (text) say(w, u?.name || 'Dungeon master', text, { tone: 'talk' }); return ''; },
  // Gear goes on and off outside a fight. In a fight there is only time to switch weapons.
  wear(w, u, i) {
    const ch = w.sheets[u?.charId], item = ch?.items.find((x) => x.id === i.id);
    if (!item || ['other', 'scroll'].includes(item.kind)) return 'That is not something to wear.';
    if (w.mode === 'fight' && item.kind !== 'weapon') return 'There is no time for that in a fight.';
    const wrong = G.wear(ch, item);
    if (!wrong) { touchSheet(w, u); pack(w, u); }
    return wrong;
  },
  buy(w, u, i) {
    const ch = w.sheets[u?.charId], g = G.onSale(w).find((x) => x.id === i.id);
    if (!ch) return 'Choose who is buying.';
    if (!w.market || w.mode === 'fight') return 'There is no market here.';
    if (!g) return 'That is sold already.';
    if (ch.items.length >= 200) return 'Your bag is full.';
    if (!R.pay(ch, G.buyPrice(g.item, ch))) return 'You do not have enough silver for that.';
    if (g.one) w.sold = [...(w.sold || []), `${w.market.seed}:${g.id}`].slice(-100);
    const item = gain(ch, g.item);
    touchSheet(w, u);
    say(w, u.name, `buys: ${g.item.name}.${item.equipped ? ' They use it from now on.' : ''}`, { tone: 'good' });
    return '';
  },
  sell(w, u, i) {
    const ch = w.sheets[u?.charId], item = ch?.items.find((x) => x.id === i.id);
    if (!w.market || w.mode === 'fight') return 'There is no market here.';
    if (!item) return 'That is gone already.';
    const price = G.sellPrice(item);
    if (item.qty > 1) item.qty -= 1; else ch.items = ch.items.filter((x) => x !== item);
    R.earn(ch, price);
    touchSheet(w, u);
    say(w, u.name, `sells: ${item.name}, for ${price} silver.`, { tone: 'good' });
    return '';
  },
  color(w, u, i) { if (u) u.hue = num(i.hue, 0, 360, 200); return ''; },
  ping(w, u, i) { w.n += 1; w.log = [...w.log, { n: w.n, who: u?.name || 'Dungeon master', text: '', tone: 'move', roll: null, fx: { k: 'ping', x: num(i.x, -9999, 9999), y: num(i.y, -9999, 9999), hue: u?.hue ?? 45 } }].slice(-80); return ''; },
};

// Deciding together. Some of it is only for whoever runs the game.
const TOGETHER = {
  vote(w, u, i, boss) { return i.kind === 'place' && !boss ? 'Only the dungeon master can start that vote.' : V.startVote(w, say, i.kind, u, Array.isArray(i.among) ? i.among : null); },
  choose(w, u, i) { return u ? V.castVote(w, say, u, i.id) : 'Choose who is voting.'; },
  settle(w) { return V.settleByHands(w, say); },
  hands(w, u, i) { return V.startHands(w, say, Array.isArray(i.who) ? i.who : []); },
  pick(w, u, i) { return u ? V.pickHand(w, say, u, i.hand) : 'Choose who is playing.'; },
  count: (w, u, i, boss) => (boss ? V.countVote(w, say) : 'Only the dungeon master can do that.'),
  flip: (w, u, i, boss) => (boss ? V.flipVote(w, say) : 'Only the dungeon master can do that.'),
  skip(w, u, i, boss) { if (boss) V.forget(w, say, i.id); return ''; },
  novote(w, u, i, boss) { if (boss) w.vote = null; return ''; },
  nohands(w, u, i, boss) { if (boss) w.hands = null; return ''; },
};

// The one way in for anything a unit does. "who" is the seat asking, or null for
// the dungeon master, who may act for anyone. Returns what went wrong, or "".
export function act(w, who, intent) {
  const u = w.units.find((x) => x.id === intent?.unit) || null;
  if (who !== null && (!u || u.kind !== 'hero' || u.owner !== who)) return 'That is not your character.';
  if (Object.hasOwn(ANYTIME, intent?.do)) return ANYTIME[intent.do](w, u, intent);
  if (Object.hasOwn(TOGETHER, intent?.do)) return TOGETHER[intent.do](w, u, intent, who === null);
  if (!Object.hasOwn(DEEDS, intent?.do) || !u || !alive(u)) return 'You cannot do that.';
  // Opening a door is up to the whole party, so asking for one is a vote for it.
  if (u.kind === 'pet' && !['move', 'attack', 'end'].includes(intent.do)) return 'It cannot do that.';
  if (intent.do === 'door' && u.kind === 'hero' && (who !== null || w.auto.rooms) && w.agreed !== intent.id && V.mustAgree(w) && w.doors.some((d) => d.id === intent.id && d.state !== 'open')) {
    const wrong = w.vote && !w.vote.won ? '' : V.startVote(w, say, 'door', u);
    return wrong || (w.vote.kind === 'door' ? V.castVote(w, say, u, intent.id) : 'Finish the vote first.');
  }
  if (intent.do !== 'death' && intent.do !== 'end' && u.hp === 0) return `${u.name} is down.`;
  if (w.mode === 'fight') {
    if (w.turn !== u.id) return `It is not ${u.name}’s turn.`;
    if (helpless(u) && intent.do !== 'end') return `${u.name} cannot act right now.`;
    const a = intent.do === 'ability' && ABILITIES.get(intent.id);
    const free = FREE.includes(intent.do) || (a && isFree(u, a)) || (intent.do === 'attack' && canSwing(w, u, intent.i || 0)) || (intent.do === 'hide' && own(w, u).quickhide) || (intent.do === 'talk' && own(w, u).firstword && w.round === 1);
    if (!free && u.act < 1) return 'You have already done your one thing this turn.';
  }
  const wrong = DEEDS[intent.do](w, u, intent);
  if (!wrong && intent.do === 'attack') (u.did ||= []).push('attack');
  return wrong;
}

// ---------- Enemies playing themselves ----------

// Does one thing for the enemy, animal or helper whose turn it is. Returns false when it is done.
export function foeStep(w) {
  const u = w.units.find((x) => x.id === w.turn);
  if (w.mode !== 'fight' || !u || u.kind === 'hero') return false;
  const foe = foeOf(u), changed = fxOf(u, 'turn');
  const done = (why = '') => { if (why) say(w, u.name, why, { tone: 'miss' }); nextTurn(w); return false; };
  // Who it fights: heroes and their companions, or other enemies.
  const free = (x) => !x.conditions.includes('Charmed') && !fxOf(x, 'turn') && !fxOf(x, 'gone');
  let prey = foe && !changed ? w.units.filter((x) => !foeOf(x) && upright(x) && !x.conditions.includes('Invisible') && !fxOf(x, 'sanct')) : present(w).filter((x) => x !== u && upright(x) && free(x));
  if (!foe && !prey.length) prey = present(w).filter((x) => x !== u && upright(x) && !fxOf(x, 'gone'));
  if (u.conditions.includes('Charmed')) return done('does not want to fight.');
  if (!prey.length || helpless(u)) return done();
  const g = grid(w);
  const s = foe ? foeStats(u) : { attacks: [{ far: u.shot }] };
  let close = [...prey].sort((a, b) => far(u, a) - far(u, b) || a.hp - b.hp);
  const taunt = fxOf(u, 'taunt'), bait = taunt && prey.find((x) => x.id === taunt.by);
  if (bait) close = [bait, ...close.filter((x) => x !== bait)];
  // A frightened enemy keeps its distance, and only fights when it is cornered.
  if (u.conditions.includes('Frightened') && !u.boss) {
    const away = (c) => Math.min(...prey.map((x) => far(x, c))), best = [...reach(w, u, u.steps, g).values()].filter((c) => !c.taken).sort((a, b) => away(b) - away(a) || a.n - b.n)[0];
    if (best?.n && away(best) > away(u)) { act(w, null, { do: 'move', unit: u.id, x: best.x, y: best.y }); return done('backs away.'); }
  }
  if (u.act > 0) {
    const options = (s?.attacks || []).map((a, i) => ({ a, i, range: a.save ? 6 : a.far ? REACH : 1 })).filter((o) => !o.a.save || !fxOf(u, 'mute'));
    const can = options.flatMap((o) => close.filter((h) => far(u, h) <= o.range && sees(w, u, h, g)).slice(0, 2).map((h) => ({ ...o, h })));
    const beside = can.filter((o) => o.range === 1);
    // Special attacks come out about one turn in three, or when nothing else reaches.
    const special = can.filter((o) => o.a.save && !o.h.conditions.length);
    const shots = can.filter((o) => o.a.far);
    const choice = special.length && (D.die(3) === 1 || (!beside.length && !shots.length)) ? pick(special) : beside[0] || shots[0];
    if (choice) { act(w, null, { do: 'attack', unit: u.id, i: choice.i, target: choice.h.id }); if (w.turn === u.id && u.act > 0) u.act = 0; return true; }
  }
  if (u.steps > 0 && u.act > 0) {
    const c = toward(w, u, close, u.steps, g);
    if (c) { act(w, null, { do: 'move', unit: u.id, x: c.x, y: c.y }); if (u.act > 0 && !close.some((h) => far(u, h) === 1) && !s?.attacks.some((a) => a.far || a.save)) u.act = 0; return true; }
  }
  nextTurn(w);
  return false;
}

// ---------- The dungeon master's own tools ----------

export const master = {
  hurt(w, id, n) { const u = w.units.find((x) => x.id === id); if (u) hurt(w, u, num(n, 1, 9999, 1)); },
  mend(w, id, n) { const u = w.units.find((x) => x.id === id); if (u) mend(w, u, num(n, 1, 9999, 1)); },
  condition(w, id, name) { const u = w.units.find((x) => x.id === id); if (u) { if (u.conditions.includes(name)) relieve(w, u, name); else { afflict(w, u, name); delete u.ends[name]; } } },
  put(w, id, x, y) { const u = w.units.find((q) => q.id === id); if (u && !unitAt(w, x, y) && open(grid(w), x, y)) Object.assign(u, { x, y }); else return 'That square is not free.'; return ''; },
  prop(w, k, x, y) {
    if (!PROPS[k] || !grid(w).cells.has(at(x, y))) return 'Choose a square inside a room.';
    if (w.props.some((p) => p.x === x && p.y === y)) return 'Something is already there.';
    if (PROPS[k].b && unitAt(w, x, y)) return 'Somebody is standing there.';
    w.props.push({ id: newId(), k, x, y, used: false, ...(k === 'chest' ? { loot: loot(power(w).tier, false, crew(w)) } : {}) });
    return '';
  },
  clear(w, x, y) { w.props = w.props.filter((p) => p.x !== x || p.y !== y); },
  tile(w, x, y, t) {
    const r = grid(w).cells.get(at(x, y))?.room;
    if (!r || ![FLOOR, POOL, RUBBLE].includes(t)) return 'Choose a square inside a room.';
    if (t === POOL && unitAt(w, x, y)) return 'Somebody is standing there.';
    r.rows[y - r.y] = r.rows[y - r.y].slice(0, x - r.x) + t + r.rows[y - r.y].slice(x - r.x + 1);
    return '';
  },
  // For the whole party, or for one of them. Below zero takes it away.
  xp(w, n, id = null) {
    const some = w.units.filter((u) => w.sheets[u.charId] && (!id || u.id === id));
    if (!some.length) return;
    const was = w.sheets[some[0].charId].xp;
    for (const u of some) { const ch = w.sheets[u.charId]; ch.xp = num(ch.xp + n, 0, 9999); touchSheet(w, u); }
    const by = id ? w.sheets[some[0].charId].xp - was : n;
    if (by) say(w, '', `${id ? some[0].name : 'Everyone'} ${by > 0 ? 'gets' : 'loses'} ${Math.abs(by)} XP.`, { tone: by > 0 ? 'good' : '' });
  },
  rest(w) { rested(w, ours(w, true), true); w.nights = (w.nights || 0) + 1; for (const u of ours(w, true)) pack(w, u); say(w, '', 'The party sleeps. Health and magic are full again.', { tone: 'good' }); },
  stop(w) { calm(w); say(w, '', 'The fight stops.', { tone: 'fight' }); },
  openDoor(w, d) { d.state = 'open'; for (const id of [d.from, d.to]) reveal(w, w.rooms.find((r) => r.id === id)); },
};

// ---------- What players may see ----------

// Leaves out rooms nobody has opened, hidden traps, and what is in a shut chest.
export function forPlayers(w) {
  const seen = new Set(w.rooms.filter((r) => r.seen).map((r) => r.id));
  const inside = (o) => shown(w, o);
  const lite = Object.fromEntries(Object.entries(w.sheets).map(([k, ch]) => [k, { ...ch, notes: '', looks: '' }]));
  return {
    ...w, floors: [], goal: 0, guest: true, sheets: lite, hands: V.hideHands(w.hands), ask: w.ask ? { door: w.ask.door, by: w.ask.by } : null,
    rooms: w.rooms.filter((r) => r.seen).map(({ secret: _, eyes: __, ...r }) => ({ ...r, inside: '', trap: r.trap && (r.trap.found || r.trap.done) ? { ...r.trap, text: '' } : null })),
    doors: w.doors.filter((d) => !d.hidden && (seen.has(d.from) || seen.has(d.to))).map((d) => ({ ...d, from: seen.has(d.from) ? d.from : null, to: seen.has(d.to) ? d.to : null })),
    props: w.props.filter(inside).map(({ loot: _, to: __, ...p }) => p),
    units: w.units.filter((u) => !foeOf(u) || inside(u)),
  };
}

// Makes any saved or received world safe to use.
const LIMIT = 99999;
const spotOf = (o) => ({ x: num(o?.x, -LIMIT, LIMIT, 0), y: num(o?.y, -LIMIT, LIMIT, 0) });
const some = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const idOr = (v) => (v ? safeId(v) : null);
const cleanMarket = (m) => (m && typeof m === 'object' ? { seed: str(m.seed, 70), name: str(m.name, 60), size: num(m.size, 1, 3, 2), level: num(m.level, 1, 5, 1), sells: Object.keys(G.SHELVES).filter((k) => some(m.sells, 4).includes(k)) } : null);
export function cleanWorld(raw) {
  if (!raw || !Array.isArray(raw.rooms) || !raw.rooms.length) return null;
  const place = Object.hasOwn(PLACES, raw.place) ? raw.place : 'crypt';
  const sheets = {};
  for (const ch of Object.values(raw.sheets || {}).slice(0, 12)) { const c = clean(ch); sheets[c.id] = c; }
  const fxOf = (f) => (f && typeof f === 'object' ? { k: str(f.k, 12), ...spotOf(f), n: num(f.n, 0, 99999), r: num(f.r, 0, 12), hue: num(f.hue, 0, 360, 45), id: f.id ? safeId(f.id) : '', from: Array.isArray(f.from) ? f.from.slice(0, 2).map((n) => num(n, -LIMIT, LIMIT)) : null, path: some(f.path, 200).map((p) => [num(p?.[0], -LIMIT, LIMIT), num(p?.[1], -LIMIT, LIMIT)]) } : null);
  const w = {
    v: 1, id: safeId(raw.id), name: str(raw.name, 60) || 'The descent', place, style: Object.hasOwn(STYLES, raw.style) ? raw.style : 'painted', floor: num(raw.floor, -99, 999, 1), goal: num(raw.goal, 0, 40, 6), done: !!raw.done, won: num(raw.won, 0, 9999), level: raw.level ? safeId(raw.level) : 'first',
    floors: some(raw.floors, KEEP).map((f) => { const c = f && !f.floors ? cleanWorld(f) : null; return c && { level: c.level, place: c.place, floor: c.floor, rooms: c.rooms, doors: c.doors, props: c.props, units: c.units }; }).filter(Boolean),
    rooms: some(raw.rooms, 200).map((r) => {
      const rows = some(r?.rows, 40).map((s) => str(s, 40).replace(/[^.#~:]/g, WALL));
      const wide = Math.max(1, ...rows.map((s) => s.length));
      return { id: safeId(r?.id), place: Object.hasOwn(PLACES, r?.place) ? r.place : place, inside: str(r?.inside, 12), name: str(r?.name, 80) || 'Room', text: str(r?.text, 1000), ...spotOf(r), rows: rows.map((s) => s.padEnd(wide, WALL)), seen: !!r?.seen,
        trap: r?.trap ? { name: str(r.trap.name, 60), text: str(r.trap.text, 400), ...spotOf(r.trap), r: num(r.trap.r, 0, 3), find: num(r.trap.find, 1, 40, 12), dc: num(r.trap.dc, 1, 40, 12), save: ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(r.trap.save) ? r.trap.save : 'dex', dmg: D.parse(r.trap.dmg || '') ? r.trap.dmg : '1d6', type: str(r.trap.type, 20), found: !!r.trap.found, done: !!r.trap.done } : null,
        ...(r?.secret ? { secret: { ...spotOf(r.secret), dc: num(r.secret.dc, 1, 99, 13), loot: str(r.secret.loot, 400), found: !!r.secret.found } } : {}), ...(r?.tried ? { tried: some(r.tried, 20).map(safeId) } : {}), ...(r?.eyes ? { eyes: some(r.eyes, 20).map(safeId) } : {}) };
    }),
    doors: some(raw.doors, 600).map((d) => ({ id: safeId(d?.id), ...spotOf(d), dir: Object.hasOwn(DIRS, d?.dir) ? d.dir : 'e', from: idOr(d?.from), to: idOr(d?.to), state: ['open', 'locked'].includes(d?.state) ? d.state : 'shut', ...(d?.hidden ? { hidden: true } : {}), ...(d?.secret ? { secret: true } : {}), ...(d?.heard ? { heard: true } : {}), ...(d?.note ? { note: str(d.note, 200) } : {}) })),
    props: some(raw.props, 3000).filter((p) => Object.hasOwn(PROPS, p?.k)).map((p) => ({ id: safeId(p.id), k: p.k, ...spotOf(p), used: !!p.used, ...(p.loot ? { loot: str(p.loot, 400) } : {}), ...(p.to?.level ? { to: { level: safeId(p.to.level), prop: idOr(p.to.prop) } } : {}) })),
    units: some(raw.units, 80).filter((u) => (u?.kind === 'foe' ? raw.guest || enemy(u.ref) : u?.kind === 'pet' ? D.parse(u.dice || '') : sheets[u?.charId])).map((u) => {
      const max = num(u.max, 1, 99999, 1);
      return { id: safeId(u.id), kind: ['foe', 'pet'].includes(u.kind) ? u.kind : 'hero', ...(u.kind === 'pet' ? { by: safeId(u.by), dice: str(u.dice, 40), aim: num(u.aim, -5, 40, 3), shot: !!u.shot, left: num(u.left, 0, 99) } : {}), ref: str(u.ref, 60), base: str(u.base, 60), boss: !!u.boss, charId: u.charId ? safeId(u.charId) : null, owner: str(u.owner, 80), name: str(u.name, 60) || 'Somebody', pic: /^[\w.-]{1,40}$/.test(u.pic) ? u.pic : 't.person', look: {}, hue: num(u.hue, 0, 360, 200), danger: num(u.danger, 1, 10, 1), level: num(u.level, 1, 5, 1), dead: !!u.dead,
        ...spotOf(u), hp: num(u.hp, 0, max, max), max, ac: num(u.ac, 1, 60, 10), temp: num(u.temp, 0, 9999), speed: num(u.speed, 0, 60, 6), init: u.init === null || u.init === undefined ? null : num(u.init, -50, 200), steps: num(u.steps, 0, 200), act: num(u.act, 0, 9), dodge: !!u.dodge, out: !!u.out, went: num(u.went, 0, 200), hits: num(u.hits, 0, 999), last: num(u.last, 0, 99999), was: num(u.was, 0, 99999, num(u.hp, 0, 99999)), did: some(u.did, 40).map((x) => str(x, 60)),
        fx: some(u.fx, 24).map((f) => ({ k: str(f?.k, 12), v: str(f?.v, 120), n: num(f?.n, 0, 99), r: num(f?.r, 0, 99), by: f?.by ? safeId(f.by) : '' })),
        conditions: some(u.conditions, 20).filter((c) => Object.hasOwn(R.CONDITIONS, c)), ends: Object.fromEntries(Object.entries(u.ends || {}).filter(([c]) => Object.hasOwn(R.CONDITIONS, c)).map(([c, n]) => [c, num(n, 0, 9999)])) };
    }),
    sheets, mode: raw.mode === 'fight' ? 'fight' : 'explore', round: num(raw.round, 0, 9999), turn: idOr(raw.turn), order: some(raw.order, 90).map(safeId),
    log: some(raw.log, 80).map((l) => ({ n: num(l?.n, 0, Number.MAX_SAFE_INTEGER), who: str(l?.who, 60), text: str(l?.text, 1200), tone: str(l?.tone, 10).replace(/\W/g, ''), fx: fxOf(l?.fx), roll: l?.roll ? { label: str(l.roll.label, 80), total: num(l.roll.total, -999, 99999), natural: num(l.roll.natural, 0, 20), detail: str(l.roll.detail, 400), dice: some(l.roll.dice, 24).map((x) => ({ sides: num(x?.sides, 2, 1000, 20), value: num(x?.value, 1, 1000, 1), dropped: !!x?.dropped })) } : null })),
    n: num(raw.n, 0, Number.MAX_SAFE_INTEGER), ask: raw.ask ? { door: safeId(raw.ask.door), by: str(raw.ask.by, 60) } : null, scene: raw.scene ? { name: str(raw.scene.name, 80), text: str(raw.scene.text, 3000) } : null,
    nights: num(raw.nights, 0, 99999), sold: some(raw.sold, 100).map((x) => str(x, 90)), market: cleanMarket(raw.market),
    atlas: raw.atlas ? cleanAtlas(raw.atlas) : null, away: some(raw.away, 40).map((x) => str(x, 80)),
    auto: { rooms: !!raw.auto?.rooms, foes: raw.auto?.foes !== false, votes: raw.auto?.votes !== false }, grid: raw.grid !== false, dark: raw.dark !== false, code: /^[A-Z0-9]{6}$/.test(raw.code) ? raw.code : '', started: num(raw.started, 0, Number.MAX_SAFE_INTEGER),
  };
  Object.assign(w, V.cleanDecisions(raw, w.units.filter((u) => u.kind === 'hero')));
  if (w.mode === 'fight' && !w.units.some((u) => u.id === w.turn)) w.turn = w.order.find((id) => w.units.some((u) => u.id === id)) || null;
  return w;
}
export { placeNames, WALL, FLOOR, POOL, RUBBLE, DIRS, signed };
