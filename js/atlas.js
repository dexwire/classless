// World maps: the data, a generator that makes a fresh one, and the changes a
// dungeon master can make. Nothing here draws or touches the page.
import { newId, num, str } from './store.js';
import { PLACES } from './places.js';
import { seeded } from './dice.js';

export const LAND = {
  '~': ['Sea', 230], '.': ['Grass', 140], f: ['Forest', 150], h: ['Hills', 110], m: ['Mountains', 300], a: ['Farmland', 95], d: ['Desert', 75], s: ['Swamp', 125], n: ['Snow', 215], l: ['Ash and fire', 35], j: ['Jungle', 155], v: ['Savanna', 80], r: ['Red rocks', 40],
};
// What the ground of a town is made of. Towns are maps too, with buildings on them.
export const GROUND = { '.': ['Grass', 140], c: ['Cobbles', 60], b: ['Bare earth', 50], a: ['Fields', 95], g: ['Garden', 150], f: ['Trees', 150], '~': ['Water', 230], d: ['Sand', 75], n: ['Snow', 215], l: ['Ash', 35] };
export const groundOf = (m) => (m.town ? GROUND : LAND);
// Places that can be opened and built street by street.
export const TOWNS = ['city', 'town', 'village', 'port'];
export const KINDS = {
  city: 'City', town: 'Town', village: 'Village', port: 'Harbor', castle: 'Castle', tower: 'Tower', temple: 'Temple', ruins: 'Ruins', cave: 'Cave', mine: 'Mine', camp: 'Camp', inn: 'Inn', stones: 'Stone circle', graves: 'Graveyard', light: 'Lighthouse', wreck: 'Shipwreck', lair: 'Monster lair', giant: 'Great tree', treasure: 'Treasure', label: 'Words',
};
// Everything that can stand in a town.
export const SPOTS = {
  house: 'House', cottage: 'Cottage', manor: 'Manor', inn: 'Inn', market: 'Market', shop: 'Shop', smith: 'Blacksmith', potions: 'Potion shop', bakery: 'Bakery', temple: 'Temple', hall: 'Town hall', palace: 'Palace', guard: 'Guard house', prison: 'Prison', guild: 'Guild hall', library: 'Library', theater: 'Theater', arena: 'Arena', baths: 'Bath house', stable: 'Stable', mill: 'Windmill', barn: 'Barn', store: 'Warehouse', tower: 'Tower', light: 'Lighthouse', dock: 'Dock', ship: 'Ship', well: 'Well', fountain: 'Fountain', statue: 'Statue', giant: 'Great tree', graves: 'Graveyard', ruins: 'Ruins', camp: 'Tents', treasure: 'Treasure', label: 'Words',
};
export const kindsOf = (m) => (m.town ? SPOTS : KINDS);
// The kind of dungeon that fits a landmark when the party goes inside.
export const FITS = { castle: 'castle', tower: 'castle', temple: 'temple', ruins: 'temple', cave: 'cave', mine: 'cave', camp: 'goblins', inn: 'tavern', city: 'sewer', town: 'tavern', village: 'tavern', port: 'ship', graves: 'crypt', stones: 'forest', light: 'castle', wreck: 'ship', lair: 'dragon', giant: 'forest', treasure: 'cave',
  house: 'tavern', cottage: 'tavern', manor: 'castle', market: 'sewer', shop: 'tavern', smith: 'goblins', potions: 'temple', bakery: 'tavern', hall: 'castle', palace: 'castle', guard: 'castle', prison: 'sewer', guild: 'tavern', library: 'temple', theater: 'temple', arena: 'castle', baths: 'sewer', stable: 'tavern', mill: 'tavern', barn: 'goblins', store: 'sewer', dock: 'ship', ship: 'ship', well: 'sewer', fountain: 'sewer', statue: 'crypt' };
export const WORLDS = { continent: 'Continent', island: 'One big island', islands: 'Many islands', coast: 'Coast', inland: 'Heartland', north: 'Frozen north', desert: 'Desert', ash: 'Burning lands' };
export const WIDTHS = { small: ['Small', 24, 16], medium: ['Medium', 36, 24], large: ['Large', 48, 32] };
const pick = (list, r = Math.random) => list[Math.floor(r() * list.length)];

// ---------- Names ----------

const FRONT = 'Ash Bramble Cold Crow Dawn Deep Dusk Elder Ember Fair Fen Fox Frost Gold Gray Green Hollow Iron Lark Long Mist Moon Moss Oak Old Pale Raven Red Salt Silver Star Stone Storm Thorn White Willow Winter Wolf'.split(' ');
const BACK = { city: 'haven gate hold moor watch crown', town: 'bridge ford field wick stead well', village: 'brook cot croft dale lea nook', port: 'port mouth quay strand bay', castle: 'keep hold guard fast' };
const WHOLE = {
  tower: ['The Leaning Tower', 'Watcher’s Spire', 'The Quiet Tower', 'Owl Tower'], temple: ['House of Bells', 'Temple of the Tide', 'The Sunken Shrine', 'Hall of Candles'], ruins: ['The Broken Throne', 'Old Kessa', 'The Nine Steps', 'Fallen Court'], cave: ['Whisper Cave', 'The Long Dark', 'Bear’s Mouth', 'Dripstone Hollow'],
  mine: ['Deepvein Mine', 'The Lost Shaft', 'Copper Hole'], camp: ['Bandit Camp', 'Camp of the Red Flag', 'The Hunters’ Fire'], inn: ['The Last Lantern', 'The Drowned Rat', 'The Merry Bones', 'The Three Legged Goat'], stones: ['The Seven Sisters', 'Stones of the Moon', 'The Listening Ring'],
  graves: ['Hill of Names', 'The Quiet Field', 'Old Graves'], light: ['Lonely Light', 'Gull Light', 'The Eye'], wreck: ['Wreck of the Magpie', 'The Drowned Queen', 'Broken Keel'], lair: ['Wyrm’s Rest', 'The Burned Hill', 'The Bone Nest'], giant: ['Grandmother Oak', 'The World Root', 'The Old One'], treasure: ['Something buried', 'The hidden cache'],
  manor: ['Gray Manor', 'The Old Manor', 'Widow’s House'], market: ['Market Square', 'The Long Market', 'Goose Market'], shop: ['Odds and Ends', 'The Crooked Shelf', 'Rope and Lamp'], smith: ['The Red Anvil', 'Hammer and Tongs', 'The Hot Iron'], potions: ['The Green Bottle', 'Moth and Mortar', 'The Bubbling Pot'], bakery: ['The Warm Loaf', 'Crumb and Crust'], hall: ['Town Hall', 'The Moot Hall'], palace: ['The High Palace', 'The Winter Palace'], guard: ['The Guard House', 'The Watch'], prison: ['The Stone Jug', 'The Deep Cells'], guild: ['The Adventurers’ Guild', 'House of Coins', 'The Quiet Guild'], library: ['The Old Library', 'House of Pages'], theater: ['The Gilded Mask', 'The Swan'], arena: ['The Pit', 'The Ring'], baths: ['The Steam House', 'The Blue Baths'], stable: ['The Stables'], mill: ['The Old Mill'], barn: ['The Barn'], store: ['Warehouse Row', 'The Salt Store'], dock: ['The Docks', 'Fisher’s Dock'], ship: ['The Merry Gull', 'The Gray Whale', 'The Lucky Penny'], well: ['The Wishing Well', 'The Old Well'], fountain: ['Fountain of Coins', 'The Lion Fountain'], statue: ['The Founder', 'The Nameless Hero'],
};
const REGION = { f: ['wood', ['The Murmurwood', 'Tanglewood', 'The Green Dark', 'Foxglove Forest', 'The Elderwood']], m: ['peaks', ['The Cold Teeth', 'The Giant’s Back', 'Thunder Peaks', 'The Iron Crown', 'The Gray Wall']], d: ['sands', ['The Bright Waste', 'The Singing Sands', 'The Dry Sea']], s: ['fen', ['The Black Fen', 'Lantern Marsh', 'The Slow Water']], n: ['snows', ['The White Quiet', 'The Frostlands', 'Winter’s Edge']], l: ['ash', ['The Cinder Fields', 'The Burned Lands']], j: ['jungle', ['The Green Maze', 'The Singing Jungle']], v: ['plains', ['The Golden Plains', 'The Lion Lands']], r: ['rocks', ['The Red Canyons', 'The Broken Mesas']], '~': ['sea', ['The Whale Road', 'Sea of Glass', 'The Restless Sea', 'Gull Bay', 'The Deep Blue']] };
// Ordinary homes have no name until somebody gives them one.
const PLAIN = ['house', 'cottage'];
export function nameFor(k, r = Math.random) { if (PLAIN.includes(k)) return ''; return WHOLE[k] ? pick(WHOLE[k], r) : pick(FRONT, r) + pick((BACK[k] || BACK.town).split(' '), r); }

const NOUN = { crypt: 'Crypt', cave: 'Cave', goblins: 'Hideout', castle: 'Castle', temple: 'Temple', dragon: 'Mountain', forest: 'Woods', swamp: 'Swamp', ice: 'Glacier', desert: 'Sands', sewer: 'Sewers', tavern: 'Tavern', ship: 'Ship', stars: 'Star' };
export const nameDungeon = (place, r = Math.random) => `The ${pick(FRONT, r)} ${NOUN[place]}`;
// Places where people live. In a game the app runs, the party rests there.
export const SAFE = ['city', 'town', 'village', 'port', 'inn'];

// ---------- Making a world ----------

export { seeded as dice };
export function noise(r) {
  const n = 32, grid = Array.from({ length: n * n }, r), soft = (t) => t * t * (3 - 2 * t);
  const at = (x, y) => grid[(((y % n) + n) % n) * n + (((x % n) + n) % n)];
  const one = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = soft(x - i), v = soft(y - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  return (x, y) => (one(x, y) * 4 + one(x * 2 + 9, y * 2 + 5) * 2 + one(x * 4 + 3, y * 4 + 17)) / 7;
}
const near8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], near4 = near8.slice(0, 4);

export function makeAtlas({ kind = 'continent', size = 'medium', style = 'ink', seed = Math.floor(Math.random() * 1e9), name = '' } = {}) {
  const r = seeded(seed), [, w, h] = WIDTHS[size] || WIDTHS.medium;
  const high = noise(r), wet = noise(r), warm = noise(r), side = r() < 0.5 ? 1 : -1, scale = 7 / Math.sqrt(w / 36);
  const height = [], land = [];
  for (let y = 0; y < h; y++) {
    height.push([]); land.push([]);
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w * 2 - 1, v = (y + 0.5) / h * 2 - 1, edge = Math.max(Math.abs(u), Math.abs(v)), round = Math.hypot(u * 0.92, v);
      let e = high(x / scale, y / scale) * 1.15;
      if (kind === 'islands') e = high(x / (scale * 0.55), y / (scale * 0.55)) * 1.3 - 0.27 - Math.max(0, edge - 0.8);
      else if (kind === 'coast') e += (u * side) * 0.42 + 0.05;
      else if (kind === 'inland') e += 0.14;
      else if (kind === 'island') e += 0.42 - round * 0.62;
      else e += 0.36 - Math.max(0, edge - 0.4) * 1.05;
      height[y].push(e);
    }
  }
  // The highest tenth of the land is mountains, wherever the sea ends up.
  const tops = height.flat().filter((e) => e >= 0.5).sort((a, b) => b - a), peak = tops[Math.floor(tops.length * (kind === 'islands' ? 0.05 : 0.11))] ?? 9, hill = tops[Math.floor(tops.length * 0.23)] ?? 9;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const e = height[y][x], cold = (kind === 'north' ? 1.25 : 0.78) - (y / h) * 1.05 + (warm(x / 6, y / 6) - 0.5) * 0.5;
      const rain = wet(x / 5, y / 5) + (kind === 'desert' ? -0.24 : 0);
      let t = '.';
      if (e < 0.5) t = '~';
      else if (e > peak) t = 'm';
      else if (e > hill) t = 'h';
      else if (cold > 0.62) t = 'n';
      else if (rain < (kind === 'desert' ? 0.46 : 0.33) && cold < (kind === 'desert' ? 0.5 : 0.12)) t = 'd';
      else if (rain > 0.64 && e < 0.6) t = 's';
      else if (rain > 0.52) t = 'f';
      if (kind === 'ash' && t !== '~' && t !== 'm' && wet(x / 7 + 40, y / 7) > 0.53) t = 'l';
      if (t === 'n' && rain > 0.6) t = 'f';
      land[y].push(t);
    }
  }
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h, get = (x, y) => (inside(x, y) ? land[y][x] : '');
  // Lonely mountains and one-square puddles look like mistakes.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const same = near8.filter(([a, b]) => get(x + a, y + b) === land[y][x]).length; if (!same) land[y][x] = near4.map(([a, b]) => get(x + a, y + b)).find((t) => t && t !== '~') || land[y][x]; }

  const river = blank(w, h), road = blank(w, h);
  const starts = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ('mh'.includes(land[y][x])) starts.push([x, y]);
  for (let n = 0; n < Math.round(w / 8) && starts.length; n++) {
    // The easiest way down to the sea, or into another river.
    const first = pick(starts, r), best = new Map([[first.join(), 0]]), from = new Map(), open = [[0, first]];
    let end = null;
    while (open.length) {
      open.sort((a, b) => b[0] - a[0]);
      const [d, [x, y]] = open.pop();
      if (land[y][x] === '~' || river[y][x]) { end = `${x},${y}`; break; }
      for (const [a, b] of near4) { if (!inside(x + a, y + b)) continue; const k = `${x + a},${y + b}`, c = d + 0.35 + high(x * 1.7 + a * 2, y * 1.7 + b * 2) * 1.6 + Math.max(0, height[y + b][x + a] - height[y][x]) * 14; if (c < (best.get(k) ?? 99)) { best.set(k, c); from.set(k, `${x},${y}`); open.push([c, [x + a, y + b]]); } }
    }
    const way = [];
    for (let k = end; k; k = from.get(k)) way.push(k.split(',').map(Number));
    if (way.length > 4) for (const [a, b] of way) if (land[b][a] !== '~') river[b][a] = 1;
  }

  const sites = [], used = new Set(), names = new Set();
  const fresh = (make) => { let t = make(); for (let i = 0; i < 8 && names.has(t); i++) t = make(); names.add(t); return t; };
  const put = (k, x, y, more = {}) => { sites.push({ ...site(k, x, y), name: fresh(() => nameFor(k, r)), ...more }); used.add(`${x},${y}`); };
  const free = (test, gap) => {
    const spots = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (land[y][x] !== '~' && test(x, y, land[y][x]) && sites.every((s) => Math.hypot(s.x - x, s.y - y) >= gap)) spots.push([x, y]);
    return spots.length ? pick(spots, r) : null;
  };
  const by = (x, y, t) => near4.some(([a, b]) => get(x + a, y + b) === t);
  const add = (k, test, gap = 4) => { const s = free(test, gap); if (s) put(k, ...s); return s; };
  const soft = (x, y, t) => '.fadnh'.includes(t), big = w / 36;
  const towns = [add('city', (x, y, t) => '.fad'.includes(t) && (by(x, y, '~') || river[y][x])) || add('city', soft)];
  for (let i = 0; i < Math.round(3 * big); i++) towns.push(add(r() < 0.5 ? 'port' : 'town', (x, y, t) => soft(x, y, t) && by(x, y, '~')));
  for (let i = 0; i < Math.round(3 * big); i++) towns.push(add(pick(['town', 'village', 'village'], r), soft));
  towns.push(add('castle', (x, y, t) => 'h.n'.includes(t)));
  // Fields around the places where people live.
  for (const s of towns.filter(Boolean)) for (const [a, b] of near8) if ('.'.includes(get(s[0] + a, s[1] + b) || 'x') && r() < 0.55) land[s[1] + b][s[0] + a] = 'a';
  for (const [k, test] of [['cave', (x, y, t) => 'mh'.includes(t)], ['ruins', (x, y, t) => 'dfs.'.includes(t)], ['tower', soft], ['temple', (x, y, t) => 'dsnf'.includes(t)], ['lair', (x, y, t) => 'ml'.includes(t)], ['stones', (x, y, t) => '.hn'.includes(t)], ['camp', (x, y, t) => 'f.'.includes(t)]].slice(0, Math.round(5 * big) + 1)) add(k, test, 3);

  // Roads take the easy way round.
  const cost = { '.': 1, a: 1, d: 1.6, f: 2, h: 2.6, n: 2, s: 3.5, l: 3, m: 9 };
  const live = towns.filter(Boolean);
  for (let i = 1; i < live.length; i++) {
    const goals = new Set(live.slice(0, i).map((s) => s.join()));
    const best = new Map([[live[i].join(), 0]]), from = new Map(), open = [[0, live[i]]];
    let end = null;
    while (open.length) {
      open.sort((a, b) => b[0] - a[0]);
      const [d, [x, y]] = open.pop();
      if (goals.has(`${x},${y}`) || (road[y][x] && d)) { end = `${x},${y}`; break; }
      for (const [a, b] of near4) { const t = get(x + a, y + b), k = `${x + a},${y + b}`; if (!t || t === '~') continue; const c = d + cost[t] + (river[y + b][x + a] ? 1.5 : 0); if (c < (best.get(k) ?? 80)) { best.set(k, c); from.set(k, `${x},${y}`); open.push([c, [x + a, y + b]]); } }
    }
    for (let k = end; k; k = from.get(k)) { const [x, y] = k.split(',').map(Number); road[y][x] = 1; }
  }

  // Big stretches of land and water get a name of their own.
  const seen = new Set(), areas = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = land[y][x];
    if (seen.has(`${x},${y}`) || !REGION[t]) continue;
    const cells = [], edge = [[x, y]]; seen.add(`${x},${y}`);
    while (edge.length) { const [a, b] = edge.pop(); cells.push([a, b]); for (const [i, j] of near4) if (get(a + i, b + j) === t && !seen.has(`${a + i},${b + j}`)) { seen.add(`${a + i},${b + j}`); edge.push([a + i, b + j]); } }
    if (cells.length >= 12) areas.push([t, cells]);
  }
  for (const [t, cells] of areas.sort((a, b) => b[1].length - a[1].length).slice(0, Math.round(5 * big))) {
    const mx = cells.reduce((s, c) => s + c[0], 0) / cells.length, my = cells.reduce((s, c) => s + c[1], 0) / cells.length;
    const spot = cells.filter(([a, b]) => a > 2 && a < w - 3 && b > 0 && b < h - 1 && sites.every((s) => Math.abs(s.x - a) > (s.k === 'label' ? 6 : 2) || Math.abs(s.y - b) > 1)).sort((p, q) => Math.hypot(p[0] - mx, p[1] - my) - Math.hypot(q[0] - mx, q[1] - my))[0];
    if (spot) put('label', ...spot, { name: fresh(() => pick(REGION[t][1], r)), sea: t === '~' });
  }
  const home = sites.find((s) => ['city', 'town', 'village', 'castle'].includes(s.k));
  return clean({ id: newId(), name: name || `${pick(['The Lands of', 'The Reach of', 'The Isles of', 'The Realm of'].filter((x) => x !== 'The Isles of' || kind.startsWith('island')), r)} ${pick(FRONT, r)}${pick(['mere', 'dor', 'wyn', 'land', 'fall', 'march'], r)}`, style, w, h, land: join(land), river: flat(river), road: flat(road), sites, party: home ? { x: home.x, y: home.y } : null, updatedAt: Date.now() });
}
const blank = (w, h) => Array.from({ length: h }, () => Array(w).fill(0));
const flat = (rows) => rows.map((x) => x.map((v) => (v ? '1' : '0')).join(''));
const join = (rows) => rows.map((x) => x.join(''));
const site = (k, x, y) => ({ id: newId(), k, x, y, name: '', note: '', place: '', game: null, sketch: null, hidden: false, sea: false });

// ---------- Changing it ----------

export const siteAt = (m, x, y) => m.sites.findLast((s) => s.x === x && s.y === y) || null;
export function addSite(m, k, x, y, more = {}) {
  if (x < 0 || y < 0 || x >= m.w || y >= m.h || m.sites.length >= 300) return null;
  const old = siteAt(m, x, y);
  if (old) return null;
  const s = { ...site(k, x, y), sea: m.land[y][x] === '~', name: k === 'label' ? pick((m.town ? null : REGION[m.land[y][x]]?.[1]) || (m.town ? ['Old Town', 'The Low Streets', 'Riverside', 'The Hill', 'Lantern Row'] : null) || ['The Wide Fields', 'The Quiet Miles', 'No One’s Land']) : kindsOf(m)[k] ? nameFor(k) : '', ...more };
  m.sites.push(s);
  return s;
}
// In a game the app runs there are always a few dungeons nobody has cleared, not far from the party.
export function stock(m, want = 3) {
  const p = m.party || { x: Math.floor(m.w / 2), y: Math.floor(m.h / 2) };
  for (let have = m.sites.filter((s) => s.k === 'dungeon' && !s.done).length; have < want; have++) if (!freshDungeon(m, p)) return;
}
export function freshDungeon(m, p, more = {}) {
  const spots = [];
  for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
    const far = Math.hypot(x - p.x, y - p.y);
    if (m.land[y][x] !== '~' && far >= 2) spots.push([x, y, far + Math.random() * 7 + (m.sites.some((s) => Math.hypot(s.x - x, s.y - y) < 3) ? 60 : 0)]);
  }
  const used = m.sites.filter((s) => s.k === 'dungeon').slice(-6).map((s) => s.place), kinds = Object.keys(PLACES).filter((k) => !used.includes(k)), place = pick(kinds);
  let name = nameDungeon(place);
  for (let i = 0; i < 9 && m.sites.some((s) => s.name.split(' ')[1] === name.split(' ')[1]); i++) name = nameDungeon(place);
  for (const [x, y] of spots.sort((a, b) => a[2] - b[2])) { const s = addSite(m, 'dungeon', x, y, { place, name, ...more }); if (s || m.sites.length >= 300) return s; }
  return null;
}
const swap = (rows, x, y, v) => { rows[y] = rows[y].slice(0, x) + v + rows[y].slice(x + 1); };
// Paints one round dab. "what" is a kind of land, or road, river or clear.
export function paint(m, what, x, y, wide = 1) {
  let changed = false;
  const set = (rows, a, b, v) => { if (rows[b][a] !== v) { swap(rows, a, b, v); changed = true; } };
  // No roads, rivers or walls under water.
  const dry = (a, b) => { set(m.road, a, b, '0'); set(m.river, a, b, '0'); if (m.town) set(m.wall, a, b, '0'); };
  if (['road', 'river', 'wall', 'clear'].includes(what)) {
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return false;
    if (what === 'clear') { set(m.road, x, y, '0'); set(m.river, x, y, '0'); if (m.town) set(m.wall, x, y, '0'); } else if (m[what] && m.land[y][x] !== '~') set(m[what], x, y, '1');
    return changed;
  }
  if (!groundOf(m)[what]) return false;
  // The bucket fills everything that touches and is the same.
  if (!wide) {
    const was = m.land[y]?.[x], edge = [[x, y]];
    if (!was || was === what) return false;
    while (edge.length) { const [a, b] = edge.pop(); if (m.land[b]?.[a] !== was) continue; set(m.land, a, b, what); if (what === '~') dry(a, b); for (const [i, j] of near4) edge.push([a + i, b + j]); }
    return changed;
  }
  const reach = wide - 1;
  for (let b = y - reach; b <= y + reach; b++) for (let a = x - reach; a <= x + reach; a++) {
    if (a < 0 || b < 0 || a >= m.w || b >= m.h || Math.hypot(a - x, b - y) > reach + 0.3) continue;
    set(m.land, a, b, what);
    if (what === '~') dry(a, b);
  }
  return changed;
}

// ---------- Three stages: a world, the towns on it, and the dungeons in both ----------

export const townOf = (m, id) => (id && m?.sites.find((s) => s.id === id && s.town)) || null;
// Every place in the world, with those inside towns.
export const everywhere = (m) => m.sites.flatMap((s) => [{ s, home: null }, ...(s.town ? s.town.sites.map((t) => ({ s: t, home: s })) : [])]);
export const findSite = (m, id) => everywhere(m).find((x) => x.s.id === id) || null;
export const findGame = (m, game) => (game && everywhere(m).find((x) => x.s.game === game)) || null;
// The party stands at a place, which may be in a town.
export function walkTo(m, s, home = null) {
  m.party = { x: (home || s).x, y: (home || s).y };
  const town = home || (s.town ? s : null);
  m.inTown = town?.id || null;
  if (home) home.town.party = { x: s.x, y: s.y };
}
export const isAt = (m, s, home = null) => (home ? m.inTown === home.id && home.town.party?.x === s.x && home.town.party.y === s.y : m.party?.x === s.x && m.party.y === s.y);

// What each kind of building sells.
export const SELLS = { market: ['weapon', 'armor', 'potion', 'magic'], shop: ['weapon', 'armor', 'potion', 'magic'], store: ['weapon', 'armor', 'potion'], smith: ['weapon', 'armor'], potions: ['potion', 'magic'], temple: ['potion'], library: ['magic'], guild: ['weapon', 'magic'] };
const SIZE = { inn: 1, village: 1, town: 2, port: 2, city: 3 };
// The market where the party is, or nothing. A town with streets sells what its buildings sell.
export function marketOf(m) {
  if (!m?.party) return null;
  const home = townOf(m, m.inTown), s = home || m.sites.find((x) => SIZE[x.k] && x.x === m.party.x && x.y === m.party.y);
  if (!s || !SIZE[s.k]) return null;
  const kinds = home ? home.town.sites.filter((x) => !x.hidden).flatMap((x) => SELLS[x.k] || []) : s.k === 'inn' ? ['potion'] : SELLS.market;
  const sells = SELLS.market.filter((k) => kinds.includes(k));
  return sells.length ? { site: s, name: s.name || KINDS[s.k], size: SIZE[s.k], sells, day: everywhere(m).filter((x) => x.s.done).length } : null;
}

// What the players are shown: no secrets, no notes, no links. Of the towns, only the one they are in.
export function forTable(m, openGame) {
  const at = findGame(m, openGame), start = at && (at.home || at.s);
  const party = m.party || (start ? { x: start.x, y: start.y } : null), inTown = m.party ? m.inTown : at?.home?.id || null;
  const bare = (list) => list.filter((s) => !s.hidden).map((s) => ({ ...s, note: '', game: null, sketch: null, town: s.id === inTown && s.town ? { ...s.town, sites: bare(s.town.sites) } : null }));
  return clean({ ...m, party, inTown, out: !!at && !!m.party && !isAt(m, at.s, at.home), sites: bare(m.sites) });
}

// ---------- Making any saved or received map safe to use ----------

export function clean(raw, nested = false) {
  if (!raw || !Array.isArray(raw.land)) return null;
  const w = num(raw.w, 8, 64, 36), h = num(raw.h, 6, 48, 24), town = nested || !!raw.town, kinds = town ? SPOTS : KINDS;
  const rows = (list, ok, gap) => Array.from({ length: h }, (_, y) => str(list?.[y], w).replace(ok, gap).padEnd(w, gap));
  const spot = (o) => ({ x: num(o?.x, 0, w - 1, 0), y: num(o?.y, 0, h - 1, 0) });
  const idOr = (v) => (/^[\w-]{1,40}$/.test(v) ? v : null);
  return {
    v: 1, id: idOr(raw.id) || newId(), name: str(raw.name, 60) || 'The world', style: ['ink', 'painted', 'anime', 'pixel'].includes(raw.style) ? raw.style : 'ink', w, h,
    land: rows(raw.land, town ? /[^~.cbagfdnl]/g : /[^~.fhmadsnljvr]/g, '~'), river: rows(raw.river, /[^01]/g, '0'), road: rows(raw.road, /[^01]/g, '0'), ...(town ? { town: true, wall: rows(raw.wall, /[^01]/g, '0') } : {}),
    sites: (Array.isArray(raw.sites) ? raw.sites : []).slice(0, 300).filter((s) => Object.hasOwn(kinds, s?.k) || s?.k === 'dungeon').map((s) => ({ id: idOr(s.id) || newId(), k: s.k, ...spot(s), name: str(s.name, 60), note: str(s.note, 2000), place: Object.hasOwn(PLACES, s.place) ? s.place : s.k === 'dungeon' ? 'crypt' : '', game: idOr(s.game), sketch: idOr(s.sketch), hidden: !!s.hidden, sea: !!s.sea, done: !!s.done, ...(!town && s.town ? { town: clean(s.town, true) } : {}) })),
    party: raw.party ? spot(raw.party) : null, shared: !!raw.shared, auto: !!raw.auto, at: idOr(raw.at), inTown: idOr(raw.inTown), out: !!raw.out, shown: num(raw.shown, 0, 1e9, 0), names: raw.names !== false, updatedAt: num(raw.updatedAt, 0, Number.MAX_SAFE_INTEGER, 0),
  };
}
