// Draws up a town: its streets, walls, water and buildings. Towns are kept as
// small maps inside a place on the world map, so the same tools can change them.
import { TOWNS, addSite, clean, dice, noise, nameFor, findGame } from './atlas.js';
import { fill } from './ideas.js';
import { newId } from './store.js';

export const SIZES = { village: [22, 15], town: [28, 19], port: [28, 19], city: [38, 25] };
const near4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const rows = (g) => g.map((r) => r.join(''));
const grid = (w, h, v) => Array.from({ length: h }, () => Array(w).fill(v));

// What the land around a place says about its town: water on which sides, and what grows there.
function setting(m, s) {
  const t = m && s ? m.land[s.y]?.[s.x] : '.';
  const sides = m && s ? near4.map(([a, b]) => m.land[s.y + b]?.[s.x + a] === '~') : [0, 0, 0, 0];
  const roads = m && s ? near4.map(([a, b]) => m.road[s.y + b]?.[s.x + a] === '1') : [0, 0, 0, 0];
  return { base: { n: 'n', d: 'd', l: 'l', r: 'b', v: '.' }[t] || '.', woods: 'fjs'.includes(t) ? 0.4 : t === 'd' || t === 'l' ? 0.02 : 0.12, sides, roads, river: m && s ? m.river[s.y]?.[s.x] === '1' : false };
}
const frame = (site, w, h) => ({ id: newId(), name: site?.name || 'New town', w, h, town: true, party: null });

// An empty piece of ground of the right size.
export function blankTown(m, site, ground = null) {
  const [w, h] = SIZES[site.k] || SIZES.town;
  return keepGame(site, clean({ ...frame(site, w, h), land: Array(h).fill((ground || setting(m, site).base).repeat(w)), sites: [] }, true));
}
// A dungeon that was built here before towns had streets moves in with everything else.
function keepGame(site, t) {
  if (!site.game || findGame({ sites: t.sites }, site.game)) return t;
  const c = middle(t);
  for (let n = 0; n < t.w * t.h; n++) { const x = (c.x + n) % t.w, y = (c.y + Math.floor((c.x + n) / t.w)) % t.h; if (addSite(t, 'dungeon', x, y, { place: site.place || 'tavern', name: site.name, game: site.game })) break; }
  return t;
}
export const middle = (t) => ({ x: Math.floor(t.w / 2), y: Math.floor(t.h / 2) });

export function makeTown(m, site, seed = Math.floor(Math.random() * 1e9)) {
  const k = TOWNS.includes(site.k) ? site.k : 'town', [w, h] = SIZES[k], r = dice(seed), rough = noise(r), at = setting(m, site), pick = (l) => l[Math.floor(r() * l.length)];
  const land = grid(w, h, at.base), road = grid(w, h, 0), river = grid(w, h, 0), wall = grid(w, h, 0), taken = new Set();
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h, big = { village: 0, town: 1, port: 1, city: 2 }[k];

  // Water on the sides where the world has water. A harbor always has some.
  const wet = [...at.sides];
  if (k === 'port' && !wet.some(Boolean)) wet[pick([0, 1, 2, 3])] = true;
  if (wet.filter(Boolean).length > 2) { const keep = wet.map((v, i) => (v ? i : -1)).filter((i) => i >= 0).sort(() => r() - 0.5).slice(0, 2); wet.forEach((_, i) => { wet[i] = keep.includes(i); }); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const away = [w - 1 - x, h - 1 - y, x, y], deep = 2.2 + rough(x / 4, y / 4) * 3.4;
    if (wet.some((v, i) => v && away[i] < deep)) land[y][x] = '~';
  }
  const dry = (x, y) => inside(x, y) && land[y][x] !== '~';
  const c = { x: Math.round(w / 2 + (wet[2] ? 2 : 0) - (wet[0] ? 2 : 0)), y: Math.round(h / 2 + (wet[3] ? 1 : 0) - (wet[1] ? 1 : 0)) };

  // Streets wander out from the square in every direction that stays dry.
  const gates = [], street = (x, y, d, n, wander) => {
    const [dx, dy] = near4[d], made = [];
    for (let i = 0; i < n && dry(x, y); i++) {
      road[y][x] = 1; made.push([x, y]);
      if (i > 2 && r() < wander) { const s = r() < 0.5 ? 1 : -1, [a, b] = [x + dy * s, y + dx * s]; if (dry(a, b) && a > 1 && b > 1 && a < w - 2 && b < h - 2) { road[b][a] = 1; made.push([a, b]); [x, y] = [a, b]; } }
      x += dx; y += dy;
    }
    return made;
  };
  const ways = [0, 1, 2, 3].filter((d) => !wet[d]), ring = big === 2 ? 3 : big ? 2 : 1;
  const main = at.roads.some(Boolean) ? [...new Set([...ways.filter((d) => at.roads[d]), ...ways])] : ways.sort(() => r() - 0.5);
  main.forEach((d, i) => { if (i < 2 + big) gates.push(street(c.x + near4[d][0] * ring, c.y + near4[d][1] * ring, d, 60, 0.12)); });
  [0, 1, 2, 3].filter((d) => wet[d]).forEach((d) => gates.push(street(c.x + near4[d][0] * ring, c.y + near4[d][1] * ring, d, 60, 0.08)));
  // Side streets off the main ones, a few squares apart.
  const spine = gates.flatMap((g, i) => g.filter((_, n) => n > 1 && n % (big === 2 ? 4 : 5) === 1).map((p) => [p, i]));
  for (const [[x, y], i] of spine) {
    const d = near4.findIndex(([a, b]) => gates[i][gates[i].length - 1] && Math.sign(gates[i].at(-1)[0] - c.x) === a && Math.sign(gates[i].at(-1)[1] - c.y) === b);
    const across = (d < 0 ? Math.abs(gates[i].at(-1)[0] - c.x) > Math.abs(gates[i].at(-1)[1] - c.y) : d % 2 === 0) ? [1, 3] : [0, 2];
    for (const s of across) if (r() < 0.45 + big * 0.25 && x > 3 && y > 2 && x < w - 4 && y < h - 3) street(x + near4[s][0], y + near4[s][1], s, 3 + Math.floor(r() * (3 + big * 3)), 0.1);
  }
  // The square in the middle.
  for (let y = c.y - ring; y <= c.y + ring; y++) for (let x = c.x - ring - (big ? 1 : 0); x <= c.x + ring + (big ? 1 : 0); x++) if (dry(x, y)) { land[y][x] = k === 'village' ? 'b' : 'c'; road[y][x] = 0; }
  if (at.river) { let x = Math.floor(w * (r() < 0.5 ? 0.25 : 0.75)); for (let y = 0; y < h; y++) { if (dry(x, y)) river[y][x] = 1; if (y % 3 === 2 && r() < 0.6) { const n = Math.max(2, Math.min(w - 3, x + (r() < 0.5 ? 1 : -1))); if (dry(n, y)) river[y][n] = 1; x = n; } } }

  // A wall around a city, and around some towns. Streets pass through it.
  const m0 = big === 2 ? 3 : 2, walled = big === 2 || (k === 'town' && r() < 0.4);
  const within = (x, y) => x > m0 && y > m0 - 1 && x < w - 1 - m0 && y < h - m0;
  if (walled) for (let y = m0 - 1; y <= h - m0; y++) for (let x = m0; x <= w - 1 - m0; x++) if ((y === m0 - 1 || y === h - m0 || x === m0 || x === w - 1 - m0) && dry(x, y)) wall[y][x] = 1;

  const t = { ...frame(site, w, h), land, road, river, wall, sites: [] }, names = new Set();
  const free = (x, y) => dry(x, y) && !road[y][x] && !river[y][x] && !wall[y][x] && !taken.has(`${x},${y}`);
  const put = (kind, x, y, more = {}) => { let name = nameFor(kind, r); for (let i = 0; i < 6 && name && names.has(name); i++) name = nameFor(kind, r); names.add(name); t.sites.push({ id: newId(), k: kind, x, y, name, ...more }); taken.add(`${x},${y}`); };
  const square = big ? pick(big === 2 ? ['fountain', 'statue'] : ['fountain', 'well', 'statue']) : 'well';
  if (dry(c.x, c.y)) put(square, c.x, c.y);
  if (big) for (const [a, b] of [[-2, 0], [2, 0]]) if (r() < 0.8 && free(c.x + a, c.y + b)) { put('market', c.x + a, c.y + b, names.has('Market Square') ? { name: '' } : { name: 'Market Square' }); names.add('Market Square'); }
  // Ground next to a street, closest to the square first.
  const plots = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (!free(x, y) || 'c'.includes(land[y][x]) || (land[y][x] === 'b' && k === 'village')) continue;
    if (walled && !within(x, y)) continue;
    const next = near4.some(([a, b]) => inside(x + a, y + b) && (road[y + b][x + a] || 'cb'.includes(land[y + b][x + a]) && land[y + b][x + a] !== at.base));
    if (next) plots.push([x, y, Math.hypot(x - c.x, (y - c.y) * 1.3) + r() * 2.5]);
  }
  plots.sort((a, b) => a[2] - b[2]);
  const wants = { village: ['inn', 'smith', 'temple', 'barn', 'mill'], town: ['hall', 'inn', 'shop', 'smith', 'temple', 'bakery', 'potions', 'guard', 'stable', 'manor', 'graves'], port: ['inn', 'store', 'hall', 'shop', 'smith', 'temple', 'store', 'guard', 'potions', 'guild'], city: ['palace', 'temple', 'hall', 'inn', 'guild', 'library', 'shop', 'smith', 'theater', 'guard', 'potions', 'bakery', 'inn', 'baths', 'manor', 'prison', 'arena', 'stable', 'manor', 'shop', 'graves', 'tower'] }[k];
  const used = (x, y) => t.sites.some((s) => s.k !== 'house' && s.k !== 'cottage' && Math.abs(s.x - x) <= 1 && Math.abs(s.y - y) <= 1);
  for (const kind of wants) { const i = plots.findIndex(([x, y]) => free(x, y) && !used(x, y)); const p = i < 0 ? null : plots.splice(i, 1)[0]; if (p) put(kind, p[0], p[1]); }
  for (const [x, y, far] of plots) if (free(x, y) && r() < (big === 2 ? 0.86 : big ? 0.7 : 0.5) - far * 0.012) put(big === 0 || (r() < 0.25 && far > w / 4) ? 'cottage' : 'house', x, y);
  // Docks and ships where a street meets the sea.
  if (wet.some(Boolean)) {
    const shore = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (land[y][x] === '~' && near4.some(([a, b]) => dry(x + a, y + b))) shore.push([x, y, Math.min(...gates.map((g) => (g.length ? Math.hypot(g.at(-1)[0] - x, g.at(-1)[1] - y) : 99)))]);
    shore.sort((a, b) => a[2] - b[2]);
    for (const [x, y] of shore.slice(0, k === 'port' ? 3 : 1)) if (!taken.has(`${x},${y}`)) put('dock', x, y, { sea: true });
    const open = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (land[y][x] === '~' && near4.every(([a, b]) => land[y + b]?.[x + a] === '~') && !taken.has(`${x},${y}`)) open.push([x, y]);
    for (let i = 0; i < (k === 'port' ? 2 : 1) && open.length; i++) { const [x, y] = open.splice(Math.floor(r() * open.length), 1)[0]; put('ship', x, y, { sea: true }); }
  }
  // Something waits underneath, for the third stage.
  const under = { city: 'sewer', port: 'ship', town: 'crypt', village: 'cave' }[k], spot = plots.filter(([x, y]) => free(x, y)).at(-1);
  if (spot) put('dungeon', spot[0], spot[1], { place: under, name: { city: 'Under the city', port: 'Smugglers’ hold', town: 'The old crypt', village: 'The hole in the hill' }[k] });
  // Fields, gardens and trees where nobody has built.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!free(x, y) || land[y][x] !== at.base) continue;
    const out = walled ? !within(x, y) : Math.hypot((x - c.x) / w, (y - c.y) / h) > 0.36, v = rough(x / 3 + 20, y / 3);
    if (out && v > 0.56 && !'dln'.includes(at.base)) land[y][x] = 'a';
    else if (out && r() < at.woods * 2.4) land[y][x] = 'f';
    else if (!out && r() < 0.13 && !'dln'.includes(at.base)) land[y][x] = r() < 0.6 ? 'g' : 'f';
  }
  const bits = (g) => rows(g.map((l) => l.map((v) => (v ? '1' : '0'))));
  return keepGame(site, clean({ ...t, land: rows(land), road: bits(road), river: bits(river), wall: bits(wall) }, true));
}

// Somebody who lives or works in a building, and something about them.
export const resident = (s) => {
  const who = fill('{first} {last}');
  const at = { inn: 'Serves {drink}.', shop: 'On the shelf: {odd}.', potions: 'Sells healing potions, and once a year {odd}.', temple: 'People whisper that {gossip}.', hall: 'Pays well for {prize}.', palace: 'The ruler here {goal}, but {weakness}.', library: 'One book is missing. It was about {place}.', guild: 'A job on the board: bring back {prize} from {place}.', prison: 'In the last cell sits {villain}.' }[s.k] || 'The neighbors say {gossip}.';
  return `${who} ${fill('{manner} and {want}.')} ${fill(at)}`;
};

