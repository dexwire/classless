// The map on screen: camera, tokens, light, movement and effects. It draws a
// world and reports which square was tapped. It never changes the world.
import { T, PENS, picture, roomPicture, tokenPicture, paintDoor, paintTrap, tone, chance } from './art.js';
import { PROPS } from './world.js';
import { PLACES } from './places.js';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rgba = (hue, a, l = 0.75) => `rgb(${tone(hue, l).map((v) => Math.round(Math.min(255, Math.max(0, v)))).join(' ')} / ${a})`;

export function makeBoard(onTap) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { className: 'board', tabIndex: 0 });
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Map. Arrow keys choose a square, Enter acts on it.');
  const c = canvas.getContext('2d');
  const cam = { x: 0, y: 0, z: 56, to: null };
  let world = null, ui = { ways: null, targets: [], pick: null, master: false, area: null };
  let talking = new Set(), seen = 0, busy = 0, dirty = true, last = 0, size = [0, 0], cursor = null;
  const cache = new Map(), moves = new Map();
  let effects = [];

  // ---------- Pictures, kept until something about them changes ----------

  function keep(key, sign, make) {
    const old = cache.get(key);
    if (old?.sign === sign) { cache.delete(key); cache.set(key, old); return old.pic; }
    const pic = make();
    cache.delete(key);
    cache.set(key, { sign, pic });
    if (cache.size > 160) for (const k of cache.keys()) { cache.delete(k); if (cache.size <= 130) break; }
    return pic;
  }
  const roomPic = (r) => {
    const props = world.props.filter((p) => { const x = p.x - r.x, y = p.y - r.y; return r.rows[y]?.[x] && r.rows[y][x] !== '.'; });
    return keep(`r${r.id}`, `${world.style}${r.rows.join()}${props.map((p) => p.id + p.used).join()}`, () => roomPicture(r, props, world.style, 1));
  };
  const tokenPic = (u) => keep(`u${u.id}`, `${world.style}${u.pic}${u.hue}${u.kind}`, () => tokenPicture(u, world.style));
  const doorPic = (d, place, unknown) => keep(`d${d.id}`, `${world.style}${d.state}${place}${unknown}`, () => picture(T + 8, T + 8, world.style, (k) => { k.translate(T / 2 + 4, T / 2 + 4); paintDoor(k, d, place, world.style, { unknown }); }, 1));
  const paper = () => keep('paper', 'paper', () => {
    const p = document.createElement('canvas');
    p.width = p.height = 512;
    const k = p.getContext('2d'), r = chance('paper');
    k.fillStyle = '#e6d3a5'; k.fillRect(0, 0, 512, 512);
    // Stains wrap around the edges, so the paper can repeat.
    for (let i = 0; i < 70; i++) { const [x, y, s] = [r() * 512, r() * 512, 20 + r() * 90]; for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { const g = k.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s); const col = r() < 0.5 ? '164 120 60' : '255 246 214'; g.addColorStop(0, `rgb(${col} / 0.09)`); g.addColorStop(1, `rgb(${col} / 0)`); k.fillStyle = g; k.fillRect(0, 0, 512, 512); } }
    for (let i = 0; i < 1400; i++) { k.fillStyle = `rgb(90 60 25 / ${r() * 0.16})`; k.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1); }
    return p;
  });

  // ---------- Camera ----------

  const toScreen = (x, y) => [(x - cam.x) * cam.z + size[0] / 2, (y - cam.y) * cam.z + size[1] / 2];
  const toSquare = (px, py) => [Math.floor((px - size[0] / 2) / cam.z + cam.x), Math.floor((py - size[1] / 2) / cam.z + cam.y)];
  const zoom = (z, px = size[0] / 2, py = size[1] / 2) => {
    const next = Math.min(130, Math.max(14, z));
    cam.x += (px - size[0] / 2) * (1 / cam.z - 1 / next); cam.y += (py - size[1] / 2) * (1 / cam.z - 1 / next);
    cam.z = next; cam.to = null; dirty = true;
  };
  const look = (x, y, now = false) => { if (now || still()) Object.assign(cam, { x, y, to: null }); else cam.to = [x, y]; dirty = true; };
  // Moves the camera only when the square is close to the edge of the screen.
  const follow = (x, y) => { const [px, py] = toScreen(x + 0.5, y + 0.5); if (px < size[0] * 0.22 || px > size[0] * 0.78 || py < size[1] * 0.25 || py > size[1] * 0.75) look(x + 0.5, y + 0.5); };
  function fit(all = false) {
    if (!world) return;
    const heroes = world.units.filter((u) => u.kind === 'hero');
    const rooms = world.rooms.filter((r) => r.seen || ui.master);
    if (!all && heroes.length) { look(heroes.reduce((s, u) => s + u.x + 0.5, 0) / heroes.length, heroes.reduce((s, u) => s + u.y + 0.5, 0) / heroes.length, true); cam.z = Math.min(72, Math.max(38, Math.min(size[0], size[1]) / 9)); return; }
    const x1 = Math.min(...rooms.map((r) => r.x)) - 1.5, y1 = Math.min(...rooms.map((r) => r.y)) - 1.5;
    const x2 = Math.max(...rooms.map((r) => r.x + r.rows[0].length)) + 1.5, y2 = Math.max(...rooms.map((r) => r.y + r.rows.length)) + 1.5;
    look((x1 + x2) / 2, (y1 + y2) / 2, true);
    cam.z = Math.min(72, Math.max(14, Math.min(size[0] / (x2 - x1), size[1] / (y2 - y1))));
  }

  // ---------- What just happened ----------

  function play(log, now) {
    const fresh = log.filter((l) => l.n > seen && l.fx);
    seen = Math.max(seen, ...log.map((l) => l.n), 0);
    busy = Math.max(busy, now);
    for (const { fx } of fresh.slice(-24)) {
      if (still() && fx.k === 'move') continue;
      if (fx.k === 'move') { const time = Math.min(1400, (fx.path.length - 1) * 95); moves.set(fx.id, { path: fx.path, from: busy, to: busy + time }); follow(...fx.path.at(-1)); busy += time; continue; }
      if (fx.k === 'room') { const r = world.rooms.find((x) => x.id === fx.id); if (r) { effects.push({ ...fx, from: busy, to: busy + 1100, x: r.x, y: r.y }); follow(r.x + r.rows[0].length / 2 - 0.5, r.y + r.rows.length / 2 - 0.5); } continue; }
      if (['fight', 'win'].includes(fx.k)) continue;
      const wait = ['shot', 'slash', 'miss', 'blast', 'cast'].includes(fx.k) ? 260 : 60;
      effects.push({ ...fx, from: busy, to: busy + (fx.k === 'ping' ? 1800 : 1000) });
      busy += wait;
    }
  }

  const place = (u, now) => {
    const m = moves.get(u.id);
    if (!m || now >= m.to) { moves.delete(u.id); return [u.x, u.y, 0]; }
    if (now <= m.from) return [...m.path[0], 0];
    const at = ((now - m.from) / (m.to - m.from)) * (m.path.length - 1), i = Math.floor(at), k = at - i;
    const [a, b] = [m.path[i], m.path[Math.min(i + 1, m.path.length - 1)]];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.abs(Math.sin(at * Math.PI)) * 0.09];
  };

  // ---------- Drawing ----------

  function draw(now) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const [w, h] = size, z = cam.z, ink = world.style === 'ink', pixel = world.style === 'pixel';
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.imageSmoothingEnabled = !pixel;
    if (ink) {
      const p = c.createPattern(paper(), 'repeat');
      p.setTransform(new DOMMatrix().translate(...toScreen(0, 0)).scale(z / 48));
      c.fillStyle = p;
    } else c.fillStyle = PENS[world.style].back;
    c.fillRect(0, 0, w, h);
    const visible = (r) => { const [x, y] = toScreen(r.x - 1, r.y - 1); return x < w && y < h && x + (r.rows[0].length + 2) * z > 0 && y + (r.rows.length + 2) * z > 0; };
    const rooms = world.rooms.filter((r) => r.seen || ui.master).filter(visible);
    for (const r of rooms) {
      const [x, y] = toScreen(r.x - 1, r.y - 1);
      const news = effects.find((e) => e.k === 'room' && e.id === r.id);
      c.globalAlpha = (r.seen ? 1 : 0.5) * (news ? Math.min(1, Math.max(0, (now - news.from) / 700)) : 1);
      c.drawImage(roomPic(r), x, y, (r.rows[0].length + 2) * z, (r.rows.length + 2) * z);
      if (world.grid && z > 22 && !['plank', 'slab', 'check', 'mosaic'].includes(PLACES[r.place].look.floor)) {
        c.beginPath();
        r.rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') c.rect(x + (i + 1) * z, y + (j + 1) * z, z, z); });
        c.strokeStyle = ink ? 'rgb(56 38 26 / 0.2)' : 'rgb(12 6 26 / 0.24)'; c.lineWidth = 1; c.stroke();
      }
    }
    c.globalAlpha = 1;
    for (const d of world.doors) {
      const r = world.rooms.find((q) => q.id === d.from) || world.rooms.find((q) => q.id === d.to);
      if (!r || !(r.seen || ui.master) || (d.hidden && !ui.master)) continue;
      const [x, y] = toScreen(d.x, d.y);
      if (x < -z || y < -z || x > w || y > h) continue;
      const pad = (4 / T) * z;
      c.drawImage(doorPic(d, r.place, ui.master && !d.to), x - pad, y - pad, z + pad * 2, z + pad * 2);
    }
    for (const r of rooms) if (r.trap && (ui.master || r.trap.found || r.trap.done)) { const [x, y] = toScreen(r.trap.x, r.trap.y); c.save(); if (!r.trap.found && !r.trap.done) c.globalAlpha = 0.6; c.drawImage(keep(`t${r.id}`, `${world.style}${r.trap.done}`, () => picture(T, T, world.style, (k) => { k.translate(32, 32); paintTrap(k, r.trap, world.style); })), x, y, z, z); c.restore(); }

    // Where you can go, and who you can reach.
    if (ui.ways) { c.beginPath(); for (const s of ui.ways) { const [x, y] = toScreen(s.x, s.y); if (x > -z && y > -z && x < w && y < h) c.roundRect(x + z * 0.07, y + z * 0.07, z * 0.86, z * 0.86, z * 0.14); } c.fillStyle = ink ? 'rgb(30 110 90 / 0.28)' : 'rgb(120 255 190 / 0.24)'; c.fill(); c.strokeStyle = ink ? 'rgb(20 80 66 / 0.6)' : 'rgb(150 255 205 / 0.55)'; c.lineWidth = 1.2; c.stroke(); }
    if (ui.area && ui.pick) { c.beginPath(); for (let j = -ui.area; j <= ui.area; j++) for (let i = -ui.area; i <= ui.area; i++) { const [x, y] = toScreen(ui.pick.x + i, ui.pick.y + j); c.rect(x, y, z, z); } c.fillStyle = 'rgb(255 120 40 / 0.32)'; c.fill(); }

    const units = world.units.filter((u) => !u.out).map((u) => ({ u, at: place(u, now) })).sort((a, b) => (a.u.hp > 0) - (b.u.hp > 0) || a.at[1] - b.at[1]);
    if (world.dark && !ink) light(now, rooms, units);
    else if (ink) { const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.6); g.addColorStop(0, 'rgb(90 55 20 / 0)'); g.addColorStop(1, 'rgb(90 55 20 / 0.35)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    if (ink || ui.master) names(rooms, ink);
    for (const v of ui.marks || []) mark(v, now);
    for (const { u, at: [ux, uy, hop] } of units) token(u, ux, uy, hop, now);
    if (ui.pick) { const [x, y] = toScreen(ui.pick.x, ui.pick.y); c.strokeStyle = '#ffc233'; c.lineWidth = 3; c.beginPath(); c.roundRect(x + 2, y + 2, z - 4, z - 4, z * 0.14); c.stroke(); }
    if (cursor && document.activeElement === canvas) { const [x, y] = toScreen(cursor.x, cursor.y); c.strokeStyle = '#fff'; c.lineWidth = 3; c.setLineDash([6, 4]); c.strokeRect(x + 2, y + 2, z - 4, z - 4); c.setLineDash([]); }
    for (const e of effects) if (now >= e.from && now < e.to) effect(e, (now - e.from) / (e.to - e.from));
  }

  const dusk = document.createElement('canvas');
  function light(now, rooms, units) {
    const k = 0.2, [w, h] = size;
    dusk.width = Math.ceil(w * k); dusk.height = Math.ceil(h * k);
    const q = dusk.getContext('2d');
    q.fillStyle = ui.master ? '#a49fb8' : '#6b6588';
    q.fillRect(0, 0, dusk.width, dusk.height);
    q.globalCompositeOperation = 'lighter';
    const lamp = (x, y, rad, [r, g, b], a) => { const [px, py] = toScreen(x + 0.5, y + 0.5); const R = rad * cam.z * k; if (px * k < -R || py * k < -R || px * k > dusk.width + R || py * k > dusk.height + R) return; const f = q.createRadialGradient(px * k, py * k, 0, px * k, py * k, R); f.addColorStop(0, `rgb(${r} ${g} ${b} / ${a})`); f.addColorStop(0.5, `rgb(${r} ${g} ${b} / ${a * 0.55})`); f.addColorStop(1, `rgb(${r} ${g} ${b} / 0)`); q.fillStyle = f; q.fillRect(px * k - R, py * k - R, R * 2, R * 2); };
    const waver = (id) => (still() ? 1 : 1 + 0.06 * Math.sin(now / 170 + id.charCodeAt(0) * 7) + 0.04 * Math.sin(now / 71 + id.charCodeAt(1)));
    for (const { u, at } of units) if (u.kind === 'hero') lamp(at[0], at[1], 6, [255, 226, 180], 0.62);
    const known = new Set(rooms.filter((r) => r.seen || ui.master).map((r) => r.id));
    if (known.size) for (const p of world.props) if (PROPS[p.k].glow && !(p.used && p.k === 'fire')) lamp(p.x, p.y, (p.k === 'torch' || p.k === 'fire' ? 4.6 : 3) * waver(p.id), { crystal: [90, 190, 255], orb: [255, 130, 235], mushroom: [90, 160, 255], altar: [170, 120, 255] }[p.k] || [255, 150, 70], 0.7);
    for (const r of rooms) if (PLACES[r.place].look.molten) r.rows.forEach((row, j) => { for (let i = 0; i < row.length; i += 2) if (row[i] === '~') lamp(r.x + i, r.y + j, 2.6, [255, 110, 30], 0.34); });
    c.save(); c.globalCompositeOperation = 'multiply'; c.imageSmoothingEnabled = true; c.drawImage(dusk, 0, 0, w, h); c.restore();
  }

  function names(rooms, ink) {
    if (cam.z < 17) return;
    for (const r of rooms) {
      const [x, y] = toScreen(r.x + r.rows[0].length / 2, r.y - (ink ? 0.55 : 0.6));
      const s = Math.max(13, Math.min(26, cam.z * 0.42));
      c.font = `600 ${s}px "Grenze Gotisch", serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = ink ? '#e6d3a5' : 'rgb(10 8 20 / 0.8)'; c.strokeText(r.name, x, y);
      c.fillStyle = ink ? '#8c2318' : r.seen ? '#f3e8cc' : '#b9b0d0'; c.fillText(r.name, x, y);
    }
  }

  function token(u, ux, uy, hop, now) {
    const z = cam.z, big = u.kind === 'foe' && (u.boss || u.danger >= 7) ? 1.32 : 1;
    const [x, y] = toScreen(ux + 0.5, uy + 0.5);
    if (x < -z || y < -z || x > size[0] + z || y > size[1] + z) return;
    const turn = world.turn === u.id && world.mode === 'fight', aimed = ui.targets.includes(u.id);
    if (turn || aimed || ui.unit === u.id) {
      const beat = still() ? 0.5 : 0.5 + 0.5 * Math.sin(now / 260);
      c.beginPath(); c.ellipse(x, y + z * 0.24, z * (0.46 + beat * 0.05) * big, z * (0.24 + beat * 0.03) * big, 0, 0, 7);
      c.fillStyle = aimed ? 'rgb(255 60 50 / 0.38)' : 'rgb(255 194 51 / 0.32)'; c.fill();
      c.strokeStyle = aimed ? '#ff4a3a' : '#ffc233'; c.lineWidth = Math.max(2, z * 0.05); c.stroke();
    }
    if (u.kind === 'pet') { c.beginPath(); c.ellipse(x, y + z * 0.24, z * 0.4, z * 0.2, 0, 0, 7); c.strokeStyle = '#54f096'; c.lineWidth = Math.max(2, z * 0.05); c.stroke(); }
    if (talking.has(u.id)) {
      const beat = still() ? 0.5 : (now / 900) % 1;
      for (const k of [beat, (beat + 0.5) % 1]) { c.beginPath(); c.ellipse(x, y + z * 0.24, z * (0.4 + k * 0.32) * big, z * (0.2 + k * 0.17) * big, 0, 0, 7); c.strokeStyle = `rgb(84 240 150 / ${1 - k})`; c.lineWidth = Math.max(2.5, z * 0.07); c.stroke(); }
    }
    const s = z * big, hit = effects.find((e) => ['hurt', 'fall'].includes(e.k) && e.x === u.x && e.y === u.y && now >= e.from && now < e.from + 260);
    c.save();
    c.translate(x + (hit ? Math.sin(now / 18) * z * 0.06 : 0), y + z * 0.3 - hop * z);
    if (u.hp <= 0) { c.rotate(1.45); c.globalAlpha = 0.65; }
    c.drawImage(tokenPic(u), -s / 2, -s * 0.94, s, s * 1.25);
    c.restore();
    if (z > 26) {
      const pct = Math.max(0, u.hp / u.max), W = z * 0.74 * big, bx = x - W / 2, by = y + z * 0.42;
      if (u.hp < u.max || world.mode === 'fight' || u.kind === 'hero') { c.fillStyle = 'rgb(12 8 20 / 0.85)'; c.beginPath(); c.roundRect(bx - 1.5, by - 1.5, W + 3, z * 0.09 + 3, 4); c.fill(); if (pct) { c.fillStyle = pct > 0.5 ? '#54d06a' : pct > 0.25 ? '#ffc233' : '#ff5a45'; c.beginPath(); c.roundRect(bx, by, W * pct, z * 0.09, 3); c.fill(); } }
      if (u.kind === 'hero' || ui.unit === u.id || aimed) { c.font = `700 ${Math.max(11, z * 0.2)}px "Alegreya Sans", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'top'; c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = 'rgb(12 8 20 / 0.85)'; c.strokeText(u.name, x, by + z * 0.13); c.fillStyle = '#fff'; c.fillText(u.name, x, by + z * 0.13); }
      u.conditions.slice(0, 4).forEach((name, i) => { c.fillStyle = '#c86bff'; c.strokeStyle = '#1b1230'; c.lineWidth = 2; c.beginPath(); c.arc(x + z * 0.36 * big, y - z * 0.34 + i * z * 0.17, z * 0.07, 0, 7); c.fill(); c.stroke(); });
    }
  }

  // A door the party can vote for, with the votes it has so far.
  function mark(v, now) {
    const z = cam.z, [x, y] = toScreen(v.x + 0.5, v.y + 0.5), beat = still() ? 0.5 : 0.5 + 0.5 * Math.sin(now / 260), col = v.mine ? '#54f096' : '#ff5db1';
    for (const [s, n] of [['#160d22', 7], [col, 4]]) { c.strokeStyle = s; c.lineWidth = n; c.beginPath(); c.arc(x, y, z * (0.56 + beat * 0.08), 0, 7); c.stroke(); }
    if (!v.n) return;
    const r = Math.max(11, z * 0.24), bx = x + z * 0.45, by = y - z * 0.45;
    c.fillStyle = col; c.beginPath(); c.arc(bx, by, r, 0, 7); c.fill(); c.strokeStyle = '#160d22'; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#160d22'; c.font = `800 ${r * 1.35}px "Alegreya Sans", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(v.n, bx, by + 1);
  }

  function effect(e, k) {
    const z = cam.z, [x, y] = toScreen(e.x + 0.5, e.y + 0.5), out = 1 - (1 - k) ** 3;
    c.save();
    c.lineCap = 'round';
    if (e.from2 === undefined && ['hurt', 'heal', 'fall', 'miss', 'xp'].includes(e.k)) {
      const text = e.k === 'miss' ? 'Miss' : e.k === 'heal' ? `+${e.n}` : e.k === 'xp' ? `+${e.n} XP` : `−${e.n}`;
      c.globalAlpha = Math.min(1, (1 - k) * 2.4);
      c.font = `700 ${z * (e.k === 'miss' ? 0.34 : 0.56)}px "Grenze Gotisch", serif`; c.textAlign = 'center'; c.lineWidth = z * 0.12; c.lineJoin = 'round'; c.strokeStyle = '#160d22';
      c.strokeText(text, x, y - z * (0.4 + out * 0.6)); c.fillStyle = ['heal', 'xp'].includes(e.k) ? '#7dff9c' : e.k === 'miss' ? '#e8e4f4' : '#ffd84a'; c.fillText(text, x, y - z * (0.4 + out * 0.6));
    }
    if (e.k === 'slash' && k < 0.35) { const a = k / 0.35; c.strokeStyle = `rgb(255 255 255 / ${1 - a * 0.6})`; c.lineWidth = z * 0.12 * (1 - a) + 2; c.beginPath(); c.arc(x - z * 0.1, y, z * 0.44, -1.9 + a * 1.2, -0.7 + a * 2.6); c.stroke(); }
    if (['shot', 'cast', 'blast'].includes(e.k) && e.origin && k < 0.28) { const [ox, oy] = toScreen(e.origin[0] + 0.5, e.origin[1] + 0.5), a = k / 0.28; const g = c.createRadialGradient(ox + (x - ox) * a, oy + (y - oy) * a, 0, ox + (x - ox) * a, oy + (y - oy) * a, z * 0.34); g.addColorStop(0, '#fff'); g.addColorStop(0.35, rgba(e.hue, 0.95)); g.addColorStop(1, rgba(e.hue, 0)); c.fillStyle = g; c.fillRect(0, 0, ...size); }
    if (['cast', 'blast', 'bless', 'loot', 'smash', 'spot', 'door', 'ping'].includes(e.k) && (k > 0.24 || !e.origin)) {
      const a = e.origin ? (k - 0.24) / 0.76 : k, rad = z * (0.5 + (e.r || 0) + (e.k === 'ping' ? 0.5 : 0)) * (0.3 + 0.8 * (1 - (1 - a) ** 3));
      const hue = e.k === 'loot' || e.k === 'spot' ? 85 : e.hue;
      if (e.k !== 'ping' && e.k !== 'spot' && e.k !== 'door') { const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, rgba(hue, 0.75 * (1 - a), 0.9)); g.addColorStop(0.7, rgba(hue, 0.5 * (1 - a))); g.addColorStop(1, rgba(hue, 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill(); }
      c.strokeStyle = rgba(hue, 1 - a, 0.85); c.lineWidth = z * 0.07 * (1 - a) + 1; c.beginPath(); c.arc(x, y, rad, 0, 7); c.stroke();
      if (e.k !== 'ping') for (let i = 0; i < 10; i++) { const t = i * 0.628 + (e.x % 5), d = rad * (0.6 + 0.6 * a); c.fillStyle = rgba(hue + i * 5, 1 - a, 0.88); c.beginPath(); c.arc(x + Math.cos(t) * d, y + Math.sin(t) * d - a * z * 0.3, z * 0.05 * (1 - a) + 0.6, 0, 7); c.fill(); }
    }
    c.restore();
  }

  // ---------- The loop ----------

  function frame(now) {
    if (!canvas.isConnected) { running = false; return; }
    requestAnimationFrame(frame);
    if (!world || !size[0]) return;
    if (cam.to) { const [x, y] = cam.to; cam.x += (x - cam.x) * 0.16; cam.y += (y - cam.y) * 0.16; if (Math.hypot(x - cam.x, y - cam.y) < 0.02) cam.to = null; dirty = true; }
    effects = effects.filter((e) => now < e.to);
    const lively = effects.length || moves.size;
    // Torches and rings only need a few frames each second.
    if (!dirty && !lively && (still() || now - last < 90)) return;
    dirty = false; last = now;
    draw(now);
  }
  let running = false;
  const start = () => { if (!running) { running = true; requestAnimationFrame(frame); } };
  new ResizeObserver(() => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight], dpr = Math.min(2, devicePixelRatio || 1);
    if (!w || !h) return;
    const first = !size[0];
    size = [w, h]; canvas.width = w * dpr; canvas.height = h * dpr; dirty = true;
    if (first) fit();
  }).observe(canvas);
  document.fonts?.ready.then(() => { dirty = true; });

  // ---------- Fingers, mouse and keys ----------

  const fingers = new Map();
  let start0 = null, spread = 0, dragged = false;
  const local = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    fingers.set(e.pointerId, local(e));
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    if (fingers.size === 1) { start0 = local(e); dragged = false; } else { dragged = true; const [a, b] = [...fingers.values()]; spread = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) { if (e.pointerType === 'mouse' && ui.hover) ui.hover(toSquare(...local(e))); return; }
    const old = fingers.get(e.pointerId), now = local(e);
    if (!dragged && Math.hypot(now[0] - start0[0], now[1] - start0[1]) < 8) return;
    dragged = true;
    fingers.set(e.pointerId, now);
    const n = fingers.size;
    cam.x -= (now[0] - old[0]) / cam.z / n; cam.y -= (now[1] - old[1]) / cam.z / n; cam.to = null; dirty = true;
    if (n === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread) zoom((cam.z * d) / spread, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); spread = d; }
  });
  const lift = (e) => { if (!fingers.delete(e.pointerId)) return; spread = 0; if (e.type === 'pointerup' && !dragged && !fingers.size) { cursor = null; const [x, y] = toSquare(...local(e)); onTap(x, y); } };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(cam.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), ...local(e)); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (step) { e.preventDefault(); const u = world.units.find((q) => q.id === ui.unit) || world.units[0] || world.rooms[0]; cursor ??= { x: u.x, y: u.y }; cursor = { x: cursor.x + step[0], y: cursor.y + step[1] }; follow(cursor.x, cursor.y); dirty = true; }
    if ((e.key === 'Enter' || e.key === ' ') && cursor) { e.preventDefault(); onTap(cursor.x, cursor.y); }
    if (e.key === '+' || e.key === '=') zoom(cam.z * 1.2);
    if (e.key === '-') zoom(cam.z / 1.2);
  });
  canvas.addEventListener('blur', () => { dirty = true; });

  return {
    talk(ids) { if (ids.size !== talking.size || [...ids].some((x) => !talking.has(x))) { talking = ids; dirty = true; } },
    canvas, fit, look, follow, zoom: (k) => zoom(cam.z * k),
    // How long until the current animations have played out.
    wait: () => Math.max(0, busy - performance.now()),
    screen: (x, y) => { const [a, b] = toScreen(x + 0.5, y + 0.5); return [a, b]; },
    show(next, options) {
      const fresh = !world || world.id !== next.id || world.floor !== next.floor || world.level !== next.level;
      world = next; ui = options; dirty = true;
      if (fresh) { seen = Math.max(0, ...next.log.map((l) => l.n)); moves.clear(); effects = []; if (size[0]) fit(); } else play(next.log.map((l) => (l.fx ? { ...l, fx: { ...l.fx, origin: l.fx.from } } : l)), performance.now());
      start();
    },
  };
}
