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
import * as R from './rules.js';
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
export const upright = (u) => alive(u) && u.hp > 0;
// Somebody standing comes before somebody lying on the same square.
export const unitAt = (w, x, y) => { const here = w.units.filter((u) => alive(u) && u.x === x && u.y === y); return here.find((u) => u.hp > 0) || here[0]; };
export const roomOf = (w, u) => w.rooms.find((r) => r.rows[u.y - r.y]?.[u.x - r.x] && r.rows[u.y - r.y][u.x - r.x] !== WALL) || null;

// In an open doorway you stand between rooms, and both sides can see you.
export const shown = (w, o) => { const r = roomOf(w, o); return r ? r.seen : w.doors.some((d) => d.x === o.x && d.y === o.y && d.state === 'open'); };

// Every square a unit can get to, with the number of steps and the way back.
export function reach(w, u, steps = Infinity, g = grid(w, u.kind === 'hero')) {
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
      if (who && who.kind !== u.kind && who.hp > 0) continue;
      const cost = c.n + (g.cells.get(k)?.t === RUBBLE ? 2 : 1);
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
const MIGHT = [[0, 0.8], [6, 1.1], [15, 2], [40, 4], [80, 7], [130, 10], [260, 16]];
export function might(xp) {
  const i = Math.max(1, MIGHT.findIndex(([x]) => x > xp)), [[x0, y0], [x1, y1]] = xp >= 260 ? MIGHT.slice(-2) : MIGHT.slice(i - 1, i + 1);
  return y0 + ((Math.min(xp, 400) - x0) / (x1 - x0)) * (y1 - y0);
}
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
  if (room.inside === 'boss') { put(w.auto.rooms ? 'exit' : pick(['stairs', 'stairs', 'trapdoor']), back); put(pick(['altar', 'statue', 'coins']), back); put('chest', back, { loot: loot(tier, true) }); }
  if (room.inside === 'treasure') { put('chest', back, { loot: loot(tier, D.die(4) === 1) }); if (D.die(3) === 1) put('coins'); }
  if (room.inside === 'rest') { put('fire', near); if (D.die(2) === 1) put('fountain'); }
  if (room.inside === 'puzzle') { put(pick(['altar', 'fountain', 'shelf']), near); put(pick(['shelf', 'chest', 'lever', 'statue']), back, { loot: loot(tier) }); }
  if (room.inside === 'trap' || (room.inside === 'treasure' && D.die(3) === 1)) {
    const t = trap(tier);
    const n = (re, d) => +(t.text.match(re)?.[1] || d);
    const c = spot((q) => -far(q, mid))[0];
    if (c) room.trap = { name: t.name, text: t.text, x: c.x, y: c.y, r: area > 40 ? 1 : 0, find: n(/Spot it with an? (\d+)/, 12), dc: n(/, (\d+) or more/, 12), save: (t.text.match(/Resist with (\w{3})/)?.[1] || 'Dex').toLowerCase(), dmg: t.text.match(/(\d+d\d+)/)?.[1] || '1d6', type: t.text.match(/\d+d\d+ (\w+)/)?.[1] || 'damage', found: false, done: false };
    if (room.inside === 'trap' && D.die(2) === 1) put('chest', back, { loot: loot(tier) });
  }
  if (['easy', 'fair', 'hard'].includes(room.inside) && D.die(3) === 1) put('chest', back, { loot: loot(tier) });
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
  const party = w.units.filter((u) => u.kind === 'hero');
  const here = { level, place: w.place, floor, rooms, doors, props, units: w.units.filter((u) => u.kind !== 'hero') };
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
  const u = { id: newId(), kind: 'foe', ref, base, boss, name: twins.length ? `${base} ${Math.max(...twins.map((t) => +(t.name.match(/ (\d+)$/)?.[1] || 1))) + 1}` : base, pic: ref.startsWith('own-') ? 't.own' : `e.${ref}`, hue: e.hue, danger: e.danger, x: c.x, y: c.y, hp, max: hp, ac: e.ac + (boss ? 1 : 0), temp: 0, speed: Math.max(1, Math.round(e.speed / 5)), init: null, steps: 0, act: 0, dodge: false, conditions: [], ends: {}, out: false };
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
  Object.assign(u, { name: ch.name, pic: u.look?.pic || faceOf(ch), hp: ch.hp, max: d.maxHp, temp: ch.temp, ac: d.ac, speed: Math.round(d.speed / 5), conditions: [...ch.conditions], level: d.prof - 1, dead: ch.death.fail >= 3 });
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
  u = { id: newId(), kind: 'hero', charId: ch.id, owner, hue: HERO_COLORS.find((h) => !taken.includes(h)) ?? 200, look: {}, x: c.x, y: c.y, init: null, steps: 0, act: 0, dodge: false, ends: {}, out: false };
  refresh(w, u);
  w.units.push(u);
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
  return true;
}
// The same party walks out of one dungeon and into another.
export function moveParty(from, to) {
  if (from === to) return;
  if (from.mode === 'fight') calm(from);
  to.n = Math.max(to.n, from.n) + 1;
  Object.assign(to, { won: from.won, code: from.code || to.code, scene: null, vote: null, agreed: null, hands: null, atlas: from.atlas || to.atlas });
  for (const old of from.units.filter((u) => u.kind === 'hero')) {
    const u = addHero(to, from.sheets[old.charId], old.owner);
    if (u) { u.hue = old.hue; u.look = old.look; }
  }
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
  if (u.kind === 'hero') delete w.sheets[u.charId];
  settle(w);
}

// ---------- What happened ----------

export function say(w, who, text, { roll = null, tone = '', fx = null } = {}) {
  w.n += 1;
  w.log = [...w.log, { n: w.n, who, text, tone, fx, roll: roll && { label: roll.label || '', total: roll.total, natural: roll.natural || 0, detail: roll.detail, dice: roll.dice.slice(0, 24) } }].slice(-80);
}
const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);

function hurt(w, u, n, text = '', fx = {}) {
  if (n <= 0 || !alive(u)) return;
  const was = u.hp;
  if (u.kind === 'hero') { const ch = w.sheets[u.charId]; R.damage(ch, n); touchSheet(w, u); } else {
    const soak = Math.min(u.temp, n);
    u.temp -= soak;
    u.hp = Math.max(0, u.hp - (n - soak));
  }
  const fell = u.hp === 0 && was > 0;
  say(w, u.name, `${text || `takes ${n} damage`}${fell ? (u.kind === 'hero' ? ' and falls.' : ' and is defeated.') : '.'}`, { tone: u.kind === 'hero' ? 'bad' : 'hit', fx: { k: fell ? 'fall' : 'hurt', x: u.x, y: u.y, n, ...fx } });
  if (fell && u.kind === 'foe') { u.out = true; reward(w, u); if (w.turn === u.id) nextTurn(w); }
  settle(w);
}
function mend(w, u, n) {
  if (n <= 0) return;
  if (u.kind === 'hero') { R.heal(w.sheets[u.charId], n); touchSheet(w, u); } else u.hp = Math.min(u.max, u.hp + n);
  say(w, u.name, `heals ${n}.`, { tone: 'good', fx: { k: 'heal', x: u.x, y: u.y, n } });
}
function afflict(w, u, name, rounds = 2) {
  if (!R.CONDITIONS[name] || u.conditions.includes(name)) return;
  if (u.kind === 'hero') { w.sheets[u.charId].conditions.push(name); touchSheet(w, u); } else u.conditions.push(name);
  if (w.mode === 'fight') u.ends[name] = w.round + rounds;
}
function relieve(w, u, name) {
  const drop = (l) => l.filter((c) => c !== name);
  if (u.kind === 'hero') { const ch = w.sheets[u.charId]; ch.conditions = drop(ch.conditions); touchSheet(w, u); } else u.conditions = drop(u.conditions);
  delete u.ends[name];
}

// ---------- Fights ----------

const helpless = (u) => u.conditions.some((c) => ['Paralyzed', 'Stunned', 'Unconscious'].includes(c));
function rollInit(w, u) {
  const twin = u.kind === 'foe' && w.units.find((x) => x !== u && x.ref === u.ref && x.init !== null && alive(x));
  u.init = twin ? twin.init : D.die(20) + (u.kind === 'hero' ? R.derive(w.sheets[u.charId]).init : enemy(u.ref)?.init || 0);
}
const sortOrder = (w) => { w.order = w.units.filter((u) => u.init !== null && alive(u)).sort((a, b) => b.init - a.init || (a.kind === 'hero' ? -1 : 1) - (b.kind === 'hero' ? -1 : 1) || a.name.localeCompare(b.name)).map((u) => u.id); };
function joinFight(w, u) { rollInit(w, u); sortOrder(w); }
const present = (w) => w.units.filter((u) => u.kind === 'foe' && alive(u) && shown(w, u));

export function startFight(w) {
  if (!w.units.some((u) => u.kind === 'hero') || !present(w).length) return;
  if (w.mode === 'fight') { for (const u of present(w)) if (u.init === null) rollInit(w, u); sortOrder(w); return; }
  Object.assign(w, { vote: null, hands: null, mode: 'fight', round: 1 });
  for (const u of [...w.units.filter((x) => x.kind === 'hero'), ...present(w)]) rollInit(w, u);
  sortOrder(w);
  say(w, '', 'A fight begins!', { tone: 'fight', fx: { k: 'fight' } });
  begin(w, w.order[0]);
}
function begin(w, id) {
  w.turn = id;
  const u = w.units.find((x) => x.id === id);
  if (!u) return;
  for (const [c, r] of Object.entries(u.ends)) if (w.round >= r) relieve(w, u, c);
  const stuck = u.conditions.some((c) => R.CONDITIONS[c]?.speed0);
  Object.assign(u, { steps: stuck || u.hp === 0 ? 0 : u.speed, act: helpless(u) ? 0 : 1, dodge: false, dashed: false });
}
export function nextTurn(w) {
  if (w.mode !== 'fight') return;
  const heroes = w.units.filter((u) => u.kind === 'hero');
  if (heroes.length && heroes.every((u) => u.hp === 0 && (u.dead || w.sheets[u.charId]?.death.pass >= 3))) { calm(w); if (w.auto.rooms) wakeUp(w); else say(w, '', 'Everybody is down. The fight is lost, but the story can go on.', { tone: 'bad' }); return; }
  let i = w.order.indexOf(w.turn);
  for (let n = 0; n < w.order.length; n++) {
    i += 1;
    if (i >= w.order.length) { i = 0; w.round += 1; }
    const u = w.units.find((x) => x.id === w.order[i]);
    if (u && alive(u) && !u.dead) { begin(w, u.id); return; }
  }
}
// With no dungeon master to save them, a beaten party wakes up where it came in.
// Whoever beat them is behind a closed door again, and as strong as before.
function wakeUp(w) {
  const start = w.rooms[0], foes = w.units.filter((u) => u.kind === 'foe');
  for (const u of foes) {
    const room = roomOf(w, u);
    if (!room || room === start) { w.units = w.units.filter((x) => x !== u); continue; }
    room.seen = false;
    for (const d of w.doors) if (d.from === room.id || d.to === room.id) d.state = 'shut';
    Object.assign(u, { hp: u.max, conditions: [], ends: {} });
  }
  const party = w.units.filter((u) => u.kind === 'hero');
  for (const u of party) u.x = null;
  for (const u of party) { Object.assign(u, freeNear(w, middle(start), 99) || middle(start)); R.rest(w.sheets[u.charId], true); Object.assign(w.sheets[u.charId], { resting: false, conditions: [] }); touchSheet(w, u); }
  say(w, '', `The fight is lost. You wake up in ${start.name}, rested. Whoever beat you is still in there.`, { tone: 'bad' });
}
// XP for everyone in the room where an enemy fell. A doorway counts for both rooms,
// and whoever's turn it is counts from anywhere, so a long shot is never for nothing.
function reward(w, foe) {
  const g = grid(w);
  const rooms = (u) => { const d = g.doors.get(at(u.x, u.y)); return d ? [d.from, d.to] : [g.cells.get(at(u.x, u.y))?.room.id]; };
  const here = rooms(foe).filter(Boolean);
  const party = w.units.filter((u) => u.kind === 'hero' && w.sheets[u.charId] && !u.dead);
  const some = party.filter((u) => u.id === w.turn || rooms(u).some((r) => here.includes(r)));
  if (!some.length) return;
  const n = xpFor(foe.danger, foe.boss);
  for (const u of some) { const ch = w.sheets[u.charId]; ch.xp = Math.min(9999, ch.xp + n); touchSheet(w, u); }
  const names = some.map((u) => u.name);
  const who = names.length === 1 ? names[0] : some.length === party.length ? 'Everyone' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  say(w, '', `${who} ${names.length > 1 && who !== 'Everyone' ? 'get' : 'gets'} ${n} XP.`, { tone: 'good', fx: { k: 'xp', x: foe.x, y: foe.y, n } });
}
// Ends the fight once one side is down.
function settle(w) {
  if (w.mode !== 'fight' || present(w).length) return;
  calm(w);
  say(w, '', 'The fight is won.', { tone: 'good', fx: { k: 'win' } });
  if (w.auto.rooms) for (const u of w.units) if (u.kind === 'hero' && u.hp === 0 && !u.dead) mend(w, u, 1);
  finish(w);
}
// A dungeon the app runs is over once its boss is beaten.
export const cleared = (w) => w.rooms.some((r) => r.inside === 'boss' && r.seen) && !w.units.some((u) => u.kind === 'foe' && u.boss && alive(u));
function finish(w) {
  if (!w.auto.rooms || w.done || w.mode === 'fight' || !cleared(w) || !w.units.some((u) => u.kind === 'hero')) return;
  w.done = true;
  w.won += 1;
  say(w, '', `${w.name} is cleared! Take what is left, then use the way out to find more on the world map.`, { tone: 'scene', fx: { k: 'win' } });
}
function calm(w) {
  Object.assign(w, { mode: 'explore', round: 0, turn: null, order: [] });
  w.units = w.units.filter(alive);
  for (const u of w.units) { for (const c of Object.keys(u.ends)) relieve(w, u, c); Object.assign(u, { init: null, steps: 0, act: 0, dodge: false }); }
}

// Best of 2 or worst of 2 for an attack, from both sides.
function edgeOf(w, a, b, base, ranged) {
  const has = (u, ...c) => u.conditions.some((x) => c.includes(x));
  let n = base;
  if (has(b, 'Blinded', 'Restrained', 'Paralyzed', 'Stunned', 'Unconscious') || (has(b, 'Prone') && !ranged) || b.hp === 0) n += 1;
  if (b.dodge || has(b, 'Invisible') || (has(b, 'Prone') && ranged)) n -= 1;
  if (ranged && w.units.some((u) => upright(u) && u.kind !== a.kind && far(u, a) === 1 && !helpless(u))) n -= 1;
  return Math.sign(n);
}
const plus = (dice, n) => (n ? `${dice}${n < 0 ? '-' : '+'}${Math.abs(n)}` : dice);
function swing(w, a, b, { name, aim, mode = 0, dice, type = 'damage', ranged, hue }) {
  const r = D.d20(aim, edgeOf(w, a, b, mode, ranged));
  const hit = r.natural === 20 || (r.natural !== 1 && r.total >= b.ac);
  const crit = r.natural === 20 || (hit && far(a, b) <= 1 && b.conditions.some((c) => ['Paralyzed', 'Unconscious'].includes(c)));
  say(w, a.name, `${name} at ${b.name}: ${crit ? 'critical hit!' : hit ? 'hit!' : 'miss.'}`, { roll: { ...r, label: name }, tone: hit ? 'hit' : 'miss', fx: { k: hit ? (ranged ? 'shot' : 'slash') : 'miss', x: b.x, y: b.y, from: [a.x, a.y], hue } });
  if (!hit || !dice) return hit;
  const dmg = D.roll(dice, { crit });
  say(w, a.name, `${dmg.total} ${type}.`, { roll: { ...dmg, label: `${name} damage` }, tone: 'dice' });
  hurt(w, b, dmg.total);
  return true;
}

// ---------- Abilities ----------

const AREA = /(\d+) ?ft (?:wide )?(?:circle|sphere|cone|line|dome|burst|radius|square|cube|wave)|every (?:enemy|creature|one)|everyone|everything|each (?:enemy|creature)|all (?:enemies|creatures)|creatures (?:in|near|around)|enemies (?:in|near|around)|whole /i;
const HARM = [['Prone', /prone|off (its|their) feet|topple|trips?\b/i], ['Blinded', /blind/i], ['Frightened', /frighten|terrif/i], ['Charmed', /charm/i], ['Paralyzed', /paraly/i], ['Poisoned', /poisoned|sick/i], ['Restrained', /restrain|pins?\b|tangle|root(s|ed)\b/i], ['Stunned', /stun|cannot act|loses its (next )?turn/i], ['Grappled', /grab|grappl|holds? (it|them)/i]];
// What an ability needs from the player before it can be used on the map.
export function aimOf(a) {
  const ft = +(a.text.match(/(?:within|up to|from) (\d+) ft/i)?.[1] || 0);
  const wide = +(a.text.match(/(\d+) ?ft (?:wide )?(?:circle|sphere|dome|burst|radius|cone)/i)?.[1] || 0);
  const area = AREA.test(a.text);
  const beside = /beside you|next to you|around you|near you|you can reach/i.test(a.text);
  if (a.heal) return /yourself/i.test(a.text) && !/ally|creature|anyone/i.test(a.text) ? { at: 'self' } : area || /party|allies|any creatures/i.test(a.text) ? { at: 'party' } : { at: 'friend', range: ft ? ft / 5 : 6 };
  if (a.temp && !a.dmg) return /ally|creature you/i.test(a.text) ? { at: 'friend', range: 6 } : { at: 'self' };
  if (a.atk) return area && beside ? { at: 'burst', radius: 1 } : { at: 'foe', range: a.atk === 'melee' || a.atk === 'unarmed' ? 1 : ft ? ft / 5 : REACH };
  if (a.save) {
    if (area && beside) return { at: 'burst', radius: wide ? Math.min(6, Math.max(1, Math.round(wide / 10))) : 2 };
    if (area) return { at: 'spot', range: ft ? ft / 5 : REACH, radius: wide ? Math.min(6, Math.max(1, Math.round(wide / 10))) : 2 };
    return { at: 'foe', range: ft ? ft / 5 : /touch|punch|kick|bite|push|hold|grab/i.test(a.text) ? 1 : REACH };
  }
  return { at: 'self' };
}
const hueOf = (type) => ({ fire: 30, cold: 210, lightning: 260, thunder: 250, poison: 130, acid: 110, necrotic: 300, dark: 300, radiant: 85, psychic: 330, force: 280, water: 220, blood: 10 }[type] ?? 45);

function useAbility(w, u, a, target, spot) {
  const ch = w.sheets[u.charId];
  if (!ch.owned.includes(a.id)) return 'You have not learned that.';
  const free = a.mp || a.uses ? false : !(a.atk || a.dmg || a.heal || a.save);
  if (free) return 'That is always on.';
  if (!R.canUse(ch, a)) return ch.mp < (a.mp || 0) ? 'Not enough magic.' : 'You have used that up. Rest to get it back.';
  const aim = aimOf(a);
  const d = R.derive(ch);
  const g = grid(w);
  const others = w.units.filter((x) => alive(x) && x !== u && shown(w, x));
  let who = [];
  if (aim.at === 'foe' || aim.at === 'friend') {
    if (!target || !alive(target)) return 'Choose a target.';
    if (far(u, target) > aim.range) return 'That is too far away.';
    if (!sees(w, u, target, g)) return 'You cannot see them from here.';
    who = [target];
  } else if (aim.at === 'spot') {
    if (!spot) return 'Choose where.';
    if (far(u, spot) > aim.range) return 'That is too far away.';
    if (!sees(w, u, spot, g)) return 'You cannot see that spot from here.';
    who = others.filter((x) => x.kind === 'foe' && x.hp > 0 && far(x, spot) <= aim.radius && sees(w, spot, x, g));
  } else if (aim.at === 'burst') who = others.filter((x) => x.kind === 'foe' && x.hp > 0 && far(x, u) <= aim.radius && sees(w, u, x, g));
  else if (aim.at === 'party') who = w.units.filter((x) => x.kind === 'hero' && !x.dead);
  else who = [u];
  if (['spot', 'burst'].includes(aim.at) && !who.length) return 'There is nobody to hit there.';
  R.spend(ch, a);
  touchSheet(w, u);
  const hue = a.dmgType ? hueOf(a.dmgType) : a.path.hue;
  const fx = { k: a.heal ? 'bless' : ['spot', 'burst'].includes(aim.at) ? 'blast' : 'cast', x: (spot || who[0]).x, y: (spot || who[0]).y, from: [u.x, u.y], r: aim.radius || 0, hue };
  say(w, u.name, `uses ${a.name}. ${a.text}`, { tone: 'cast', fx });
  if (a.heal) {
    const r = D.roll(a.heal);
    say(w, u.name, `${a.name}: ${r.total} healing.`, { roll: { ...r, label: a.name }, tone: 'dice' });
    for (const x of who) mend(w, x, r.total);
  } else if (a.atk) for (const x of who) swing(w, u, x, { name: a.name, aim: d.attackMods[a.atk] + d.prof, mode: d.attackMode, dice: a.dmg, type: a.dmgType, ranged: aim.range > 1, hue });
  else if (a.save) {
    const dc = R.abilityDC(d, a);
    const r = a.dmg && D.roll(a.dmg);
    if (r) say(w, u.name, `${a.name}: ${r.total} ${a.dmgType}. Resist with ${dc} or more.`, { roll: { ...r, label: a.name }, tone: 'dice' });
    const harm = HARM.find(([, re]) => re.test(a.text))?.[0];
    for (const x of who) {
      const s = resist(w, x, a.save, dc);
      if (r) hurt(w, x, s ? Math.floor(r.total / 2) : r.total);
      if (!s && harm && upright(x)) { afflict(w, x, harm); say(w, x.name, `is ${harm.toLowerCase()}.`, { tone: 'cast' }); }
    }
  } else if (a.dmg) { const r = D.roll(a.dmg); say(w, u.name, `${a.name}: ${r.total} ${a.dmgType === 'bonus' ? 'extra' : a.dmgType || ''}.`, { roll: { ...r, label: a.name }, tone: 'dice' }); }
  return '';
}
function resist(w, u, key, dc) {
  const k = key[0].toUpperCase() + key.slice(1).toLowerCase();
  const s = u.kind === 'hero' ? R.derive(w.sheets[u.charId]).saves.find((x) => x.name === k) : null;
  const r = D.d20(s ? s.mod : enemy(u.ref)?.resists[k] || 0, s ? s.mode : 0);
  const good = r.total >= dc && !(helpless(u) && (k === 'Str' || k === 'Dex'));
  say(w, u.name, good ? 'resists.' : 'does not resist.', { roll: { ...r, label: `Resist, ${dc} or more` }, tone: good ? 'miss' : 'hit' });
  return good;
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
    const notice = R.derive(w.sheets[u.charId]).passive;
    for (let i = 1; i < path.length; i++) {
      const t = g.cells.get(at(...path[i]))?.room.trap;
      if (!t || t.done) continue;
      const near = far(t, { x: path[i][0], y: path[i][1] });
      if (!t.found && near <= t.r + 2 && near > t.r && notice >= t.find) {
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
  if (fighting) u.steps -= nodes[path.length - 1].n;
  Object.assign(u, { x: ex, y: ey });
  if (path.length > 1) say(w, u.name, '', { tone: 'move', fx: { k: 'move', id: u.id, path } });
  if (caught) spring(w, caught);
  return '';
}
function spring(w, t) {
  t.found = t.done = true;
  say(w, '', `${t.name}! ${t.text.split('. ')[0]}.`, { tone: 'bad', fx: { k: 'blast', x: t.x, y: t.y, r: t.r, hue: hueOf(t.type) } });
  const r = D.roll(t.dmg);
  for (const u of w.units.filter((x) => alive(x) && far(x, t) <= t.r)) hurt(w, u, resist(w, u, t.save, t.dc) ? Math.floor(r.total / 2) : r.total);
}

export function reveal(w, room) {
  if (!room || room.seen) return;
  room.seen = true;
  say(w, '', `${room.name}. ${room.text}`, { tone: 'scene', fx: { k: 'room', id: room.id } });
  if (present(w).length) startFight(w); else finish(w);
}
function openDoor(w, u, d) {
  if (d.state === 'open') return '';
  if (d.state === 'locked') {
    const mods = R.derive(w.sheets[u.charId]).mods;
    const r = D.d20(Math.max(mods.str, mods.dex));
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
  return '';
}
// What the app puts behind a door. The boss waits behind the last one that is
// needed, and there is always a way to get to it.
const SOFT = ['trap', 'treasure', 'treasure', 'puzzle', 'rest', 'empty'];
function nextRoom(w, d) {
  const n = w.rooms.length, boss = w.rooms.some((r) => r.inside === 'boss');
  const others = w.doors.some((x) => !x.to && x !== d);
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
  if (w.done || w.doors.some((d) => !d.to) || w.rooms.some((r) => r.inside === 'boss') || w.props.some((p) => ['stairs', 'trapdoor'].includes(p.k))) return;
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
  const bag = (text) => {
    // Coins go in the purse, everything else becomes something you carry.
    const coins = [...text.matchAll(/(\d+) (gold|silver|copper)/g)];
    for (const [, n, c] of coins) ch.coins[c] = Math.min(9999999, ch.coins[c] + +n);
    const things = text.replace(/(\d+) (gold|silver|copper)/g, '').replace(/\.$/, '').split(/, | and (?=[a-z]* ?[a-zA-Z])/).map((s) => s.trim()).filter((s) => s.length > 2);
    for (const s of things) if (ch.items.length < 200) ch.items.push(cleanItem({ id: newId(), name: s[0].toUpperCase() + s.slice(1), kind: 'other' }));
  };
  p.used = true;
  if (p.k === 'chest') { bag(p.loot || '5 silver'); say(w, u.name, `opens the chest: ${p.loot || '5 silver'}`, { tone: 'good', fx: { ...fx, k: 'loot' } }); }
  else if (p.k === 'coins') { const n = D.die(20) + 10; ch.coins.silver += n; say(w, u.name, `picks up ${n} silver.`, { tone: 'good', fx: { ...fx, k: 'loot' } }); w.props = w.props.filter((x) => x !== p); }
  else if (['crate', 'barrel', 'jar'].includes(p.k)) { const n = D.die(3) === 1 ? D.die(6) : 0; ch.coins.silver += n; say(w, u.name, `breaks the ${p.k}. ${n ? `${n} silver inside.` : 'It is empty.'}`, { fx: { ...fx, k: 'smash' } }); }
  else if (p.k === 'fountain') { const r = D.roll('2d6'); say(w, u.name, 'drinks from the fountain.', { roll: { ...r, label: 'Fountain' }, tone: 'dice' }); touchSheet(w, u); mend(w, u, r.total); return ''; }
  else if (p.k === 'fire') {
    if (w.mode === 'fight') { p.used = false; return 'You cannot rest during a fight.'; }
    for (const x of w.units.filter((h) => h.kind === 'hero' && !h.dead)) { R.rest(w.sheets[x.charId], false); w.sheets[x.charId].resting = false; touchSheet(w, x); }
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
      hit = { name: a.name, aim: a.hit, mode: a.mode, dice: plus(a.dice, a.mod), ranged: a.style === 'ranged', hue: 190 };
    } else {
      const s = foeStats(u);
      const a = s?.attacks[i.i || 0];
      if (!a) return 'No such attack.';
      if (a.save) {
        if (far(u, b) > 6 || !sees(w, u, b)) return 'That is too far away.';
        spendAct(w, u);
        say(w, u.name, `${a.name}!`, { tone: 'cast', fx: { k: 'blast', x: b.x, y: b.y, from: [u.x, u.y], r: 0, hue: hueOf(a.type) } });
        const r = a.dmg && D.roll(a.dmg);
        if (r) say(w, u.name, `${a.name}: ${r.total} ${a.type}.`, { roll: { ...r, label: a.name }, tone: 'dice' });
        const ok = resist(w, b, a.save, s.dc);
        if (r) hurt(w, b, ok ? Math.floor(r.total / 2) : r.total);
        const name = { stuck: 'Restrained', stone: 'Paralyzed' }[a.type] || a.type[0].toUpperCase() + a.type.slice(1);
        if (!r && !ok && upright(b)) { afflict(w, b, name); say(w, b.name, `is ${a.type}.`, { tone: 'bad' }); }
        return '';
      }
      const under = (f) => u.conditions.some((c) => R.CONDITIONS[c][f]);
      hit = { name: a.name, aim: s.aim, mode: (under('attackAdv') ? 1 : 0) - (under('attack') ? 1 : 0), dice: a.dmg, type: a.type, ranged: a.far, hue: hueOf(a.type) };
    }
    if (far(u, b) > (hit.ranged ? REACH : 1)) return hit.ranged ? 'That is too far away.' : 'Move next to them first.';
    if (!sees(w, u, b)) return 'You cannot see them from here.';
    spendAct(w, u);
    swing(w, u, b, hit);
    return '';
  },
  ability(w, u, i) {
    const a = ABILITIES.get(i.id);
    if (!a || u.kind !== 'hero') return 'You cannot do that.';
    const t = w.units.find((x) => x.id === i.target);
    const wrong = useAbility(w, u, a, t, Number.isInteger(i.x) && Number.isInteger(i.y) ? { x: i.x, y: i.y } : null);
    if (!wrong) spendAct(w, u);
    return wrong;
  },
  door(w, u, i) {
    const d = w.doors.find((x) => x.id === i.id);
    if (!d || u.kind !== 'hero') return 'There is no door there.';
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
    const r = D.d20(Math.max(mods.dex, mods.cra));
    spendAct(w, u);
    if (r.total >= t.dc) { t.done = true; say(w, u.name, `makes the trap safe: ${t.name}.`, { roll: { ...r, label: `Disarm, ${t.dc} or more` }, tone: 'good' }); }
    else { say(w, u.name, 'sets the trap off!', { roll: { ...r, label: `Disarm, ${t.dc} or more` }, tone: 'bad' }); spring(w, t); }
    return '';
  },
  dash(w, u) { u.steps += u.speed; spendAct(w, u); say(w, u.name, 'runs.', { tone: 'move' }); return ''; },
  dodge(w, u) { spendAct(w, u); u.dodge = true; say(w, u.name, 'gets ready to dodge. Attacks against them roll worst of 2.', { tone: 'move' }); return ''; },
  drink(w, u, i) {
    const ch = w.sheets[u.charId];
    const item = ch?.items.find((x) => x.id === i.id);
    const dice = item?.name.match(/potion.*?(\d+d\d+(?:\+\d+)?)/i)?.[1];
    if (!dice) return 'You cannot drink that.';
    const b = w.units.find((x) => x.id === i.target && x.kind === 'hero' && far(x, u) <= 1) || u;
    if (item.qty > 1) item.qty -= 1; else ch.items = ch.items.filter((x) => x !== item);
    spendAct(w, u);
    touchSheet(w, u);
    const r = D.roll(dice);
    say(w, u.name, b === u ? 'drinks a potion.' : `gives ${b.name} a potion.`, { roll: { ...r, label: 'Potion' }, tone: 'dice' });
    mend(w, b, r.total);
    return '';
  },
  death(w, u) {
    const ch = w.sheets[u.charId];
    if (!ch || ch.hp > 0 || ch.death.fail >= 3 || ch.death.pass >= 3) return 'There is nothing to roll for.';
    const r = D.d20(0, R.derive(ch).deathAdv ? 1 : 0);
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
  if (intent.do === 'door' && u.kind === 'hero' && (who !== null || w.auto.rooms) && w.agreed !== intent.id && V.mustAgree(w) && w.doors.some((d) => d.id === intent.id && d.state !== 'open')) {
    const wrong = w.vote && !w.vote.won ? '' : V.startVote(w, say, 'door', u);
    return wrong || (w.vote.kind === 'door' ? V.castVote(w, say, u, intent.id) : 'Finish the vote first.');
  }
  if (intent.do !== 'death' && intent.do !== 'end' && u.hp === 0) return `${u.name} is down.`;
  if (w.mode === 'fight') {
    if (w.turn !== u.id) return `It is not ${u.name}’s turn.`;
    if (helpless(u) && intent.do !== 'end') return `${u.name} cannot act right now.`;
    if (!FREE.includes(intent.do) && u.act < 1) return 'You have already done your one thing this turn.';
  }
  return DEEDS[intent.do](w, u, intent);
}

// ---------- Enemies playing themselves ----------

// Does one thing for the enemy whose turn it is. Returns false when it is done.
export function foeStep(w) {
  const u = w.units.find((x) => x.id === w.turn);
  if (w.mode !== 'fight' || !u || u.kind !== 'foe') return false;
  const heroes = w.units.filter((x) => x.kind === 'hero' && upright(x) && !x.conditions.includes('Invisible'));
  if (!heroes.length || helpless(u)) { nextTurn(w); return false; }
  const g = grid(w);
  const s = foeStats(u);
  const close = [...heroes].sort((a, b) => far(u, a) - far(u, b) || a.hp - b.hp);
  if (u.act > 0) {
    const options = (s?.attacks || []).map((a, i) => ({ a, i, range: a.save ? 6 : a.far ? REACH : 1 }));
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

export const POTION = 25;
export const master = {
  hurt(w, id, n) { const u = w.units.find((x) => x.id === id); if (u) hurt(w, u, num(n, 1, 9999, 1)); },
  mend(w, id, n) { const u = w.units.find((x) => x.id === id); if (u) mend(w, u, num(n, 1, 9999, 1)); },
  condition(w, id, name) { const u = w.units.find((x) => x.id === id); if (u) { if (u.conditions.includes(name)) relieve(w, u, name); else { afflict(w, u, name); delete u.ends[name]; } } },
  put(w, id, x, y) { const u = w.units.find((q) => q.id === id); if (u && !unitAt(w, x, y) && open(grid(w), x, y)) Object.assign(u, { x, y }); else return 'That square is not free.'; return ''; },
  prop(w, k, x, y) {
    if (!PROPS[k] || !grid(w).cells.has(at(x, y))) return 'Choose a square inside a room.';
    if (w.props.some((p) => p.x === x && p.y === y)) return 'Something is already there.';
    if (PROPS[k].b && unitAt(w, x, y)) return 'Somebody is standing there.';
    w.props.push({ id: newId(), k, x, y, used: false, ...(k === 'chest' ? { loot: loot(power(w).tier) } : {}) });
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
  rest(w) { for (const u of w.units) { const ch = w.sheets[u.charId]; if (ch) { R.rest(ch, true); ch.resting = false; touchSheet(w, u); } } say(w, '', 'The party sleeps. Health and magic are full again.', { tone: 'good' }); },
  // Bought in a town, in a game the app runs.
  potion(w, id) {
    const ch = w.sheets[w.units.find((x) => x.id === id)?.charId];
    if (!ch) return '';
    if (!R.pay(ch, POTION)) return 'That costs more than they have.';
    ch.items.push(cleanItem({ id: newId(), name: 'Healing potion (2d4+2)', kind: 'other' }));
    touchSheet(w, w.units.find((x) => x.id === id));
    say(w, ch.name, 'buys a healing potion.', { tone: 'good' });
    return '';
  },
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
    rooms: w.rooms.filter((r) => r.seen).map((r) => ({ ...r, inside: '', trap: r.trap && (r.trap.found || r.trap.done) ? { ...r.trap, text: '' } : null })),
    doors: w.doors.filter((d) => seen.has(d.from) || seen.has(d.to)).map((d) => ({ ...d, from: seen.has(d.from) ? d.from : null, to: seen.has(d.to) ? d.to : null })),
    props: w.props.filter(inside).map(({ loot: _, to: __, ...p }) => p),
    units: w.units.filter((u) => u.kind === 'hero' || inside(u)),
  };
}

// Makes any saved or received world safe to use.
const LIMIT = 99999;
const spotOf = (o) => ({ x: num(o?.x, -LIMIT, LIMIT, 0), y: num(o?.y, -LIMIT, LIMIT, 0) });
const some = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const idOr = (v) => (v ? safeId(v) : null);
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
        trap: r?.trap ? { name: str(r.trap.name, 60), text: str(r.trap.text, 400), ...spotOf(r.trap), r: num(r.trap.r, 0, 3), find: num(r.trap.find, 1, 40, 12), dc: num(r.trap.dc, 1, 40, 12), save: ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(r.trap.save) ? r.trap.save : 'dex', dmg: D.parse(r.trap.dmg || '') ? r.trap.dmg : '1d6', type: str(r.trap.type, 20), found: !!r.trap.found, done: !!r.trap.done } : null };
    }),
    doors: some(raw.doors, 600).map((d) => ({ id: safeId(d?.id), ...spotOf(d), dir: Object.hasOwn(DIRS, d?.dir) ? d.dir : 'e', from: idOr(d?.from), to: idOr(d?.to), state: ['open', 'locked'].includes(d?.state) ? d.state : 'shut' })),
    props: some(raw.props, 3000).filter((p) => Object.hasOwn(PROPS, p?.k)).map((p) => ({ id: safeId(p.id), k: p.k, ...spotOf(p), used: !!p.used, ...(p.loot ? { loot: str(p.loot, 400) } : {}), ...(p.to?.level ? { to: { level: safeId(p.to.level), prop: idOr(p.to.prop) } } : {}) })),
    units: some(raw.units, 80).filter((u) => u?.kind === 'foe' ? raw.guest || enemy(u.ref) : sheets[u?.charId]).map((u) => {
      const max = num(u.max, 1, 99999, 1);
      return { id: safeId(u.id), kind: u.kind === 'foe' ? 'foe' : 'hero', ref: str(u.ref, 60), base: str(u.base, 60), boss: !!u.boss, charId: u.charId ? safeId(u.charId) : null, owner: str(u.owner, 80), name: str(u.name, 60) || 'Somebody', pic: /^[\w.-]{1,40}$/.test(u.pic) ? u.pic : 't.person', look: {}, hue: num(u.hue, 0, 360, 200), danger: num(u.danger, 1, 10, 1), level: num(u.level, 1, 5, 1), dead: !!u.dead,
        ...spotOf(u), hp: num(u.hp, 0, max, max), max, ac: num(u.ac, 1, 60, 10), temp: num(u.temp, 0, 9999), speed: num(u.speed, 0, 60, 6), init: u.init === null || u.init === undefined ? null : num(u.init, -50, 200), steps: num(u.steps, 0, 200), act: num(u.act, 0, 9), dodge: !!u.dodge, out: !!u.out,
        conditions: some(u.conditions, 20).filter((c) => Object.hasOwn(R.CONDITIONS, c)), ends: Object.fromEntries(Object.entries(u.ends || {}).filter(([c]) => Object.hasOwn(R.CONDITIONS, c)).map(([c, n]) => [c, num(n, 0, 9999)])) };
    }),
    sheets, mode: raw.mode === 'fight' ? 'fight' : 'explore', round: num(raw.round, 0, 9999), turn: idOr(raw.turn), order: some(raw.order, 90).map(safeId),
    log: some(raw.log, 80).map((l) => ({ n: num(l?.n, 0, Number.MAX_SAFE_INTEGER), who: str(l?.who, 60), text: str(l?.text, 1200), tone: str(l?.tone, 10).replace(/\W/g, ''), fx: fxOf(l?.fx), roll: l?.roll ? { label: str(l.roll.label, 80), total: num(l.roll.total, -999, 99999), natural: num(l.roll.natural, 0, 20), detail: str(l.roll.detail, 400), dice: some(l.roll.dice, 24).map((x) => ({ sides: num(x?.sides, 2, 1000, 20), value: num(x?.value, 1, 1000, 1), dropped: !!x?.dropped })) } : null })),
    n: num(raw.n, 0, Number.MAX_SAFE_INTEGER), ask: raw.ask ? { door: safeId(raw.ask.door), by: str(raw.ask.by, 60) } : null, scene: raw.scene ? { name: str(raw.scene.name, 80), text: str(raw.scene.text, 3000) } : null,
    atlas: raw.atlas ? cleanAtlas(raw.atlas) : null, away: some(raw.away, 40).map((x) => str(x, 80)),
    auto: { rooms: !!raw.auto?.rooms, foes: raw.auto?.foes !== false, votes: raw.auto?.votes !== false }, grid: raw.grid !== false, dark: raw.dark !== false, code: /^[A-Z0-9]{6}$/.test(raw.code) ? raw.code : '', started: num(raw.started, 0, Number.MAX_SAFE_INTEGER),
  };
  Object.assign(w, V.cleanDecisions(raw, w.units.filter((u) => u.kind === 'hero')));
  if (w.mode === 'fight' && !w.units.some((u) => u.id === w.turn)) w.turn = w.order.find((id) => w.units.some((u) => u.id === id)) || null;
  return w;
}
export { placeNames, WALL, FLOOR, POOL, RUBBLE, DIRS, signed };
