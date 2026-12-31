// The world map on screen: moving around it, painting on it, and the marks that
// sit on top, such as the party, the chosen place and the votes.
import { PENS, tokenPicture } from './art.js';
import { paintAtlas, roseSpot, rosePicture, sitePicture } from './atlasart.js';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// "on" has tap(x, y), dab(x, y), started() and lifted(). While ui.brush is set,
// one finger paints and two fingers move the map.
export function makeAtlasView(on) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { className: 'board', tabIndex: 0 });
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'World map. Arrow keys choose a spot, Enter picks it.');
  const c = canvas.getContext('2d'), base = document.createElement('canvas'), cam = { x: 0, y: 0, z: 30, to: null };
  let m = null, ui = {}, size = [0, 0], dirty = true, last = 0, cursor = null, hover = null, running = false, sign = '', areas = [], rose = null, spot = null, walker = null;

  const toScreen = (x, y) => [(x - cam.x) * cam.z + size[0] / 2, (y - cam.y) * cam.z + size[1] / 2];
  const toSquare = (px, py) => [Math.floor((px - size[0] / 2) / cam.z + cam.x), Math.floor((py - size[1] / 2) / cam.z + cam.y)];
  const least = () => (m ? Math.min(size[0] / m.w, size[1] / m.h) * 0.9 : 8);
  // Keeps the edge of the map at the edge of the screen.
  const within = (v, n, s) => { const half = s / cam.z / 2; return half * 2 >= n ? n / 2 : Math.min(n - half, Math.max(half, v)); };
  function hold() { cam.x = within(cam.x, m.w, size[0]); cam.y = within(cam.y, m.h, size[1]); }
  function zoom(z, px = size[0] / 2, py = size[1] / 2) {
    const next = Math.min(110, Math.max(least(), z));
    cam.x += (px - size[0] / 2) * (1 / cam.z - 1 / next); cam.y += (py - size[1] / 2) * (1 / cam.z - 1 / next);
    cam.z = next; cam.to = null; dirty = true; hold();
  }
  const look = (x, y) => { [x, y] = [within(x, m.w, size[0]), within(y, m.h, size[1])]; if (still()) Object.assign(cam, { x, y }); else cam.to = [x, y]; dirty = true; };
  // Fills the screen with map, or shows the whole of it on request.
  function fit(all = false) {
    if (!m || !size[0]) return;
    cam.to = null;
    cam.z = all ? least() / 0.9 : Math.min(60, Math.max(size[0] / m.w, size[1] / m.h, 22));
    const p = !all && (ui.party || null);
    Object.assign(cam, p ? { x: p.x + 0.5, y: p.y + 0.5 } : { x: m.w / 2, y: m.h / 2 });
    hold();
    dirty = true;
  }

  const seen = () => ({ ...m, sites: m.sites.filter((s) => !s.hidden) });
  function repaint() {
    if (!m) return;
    if (areas === null) paintAtlas(base, seen());
    else if (areas.length) paintAtlas(base, seen(), [0, 1].map((i) => Math.min(...areas.map((a) => a[i]))).concat([2, 3].map((i) => Math.max(...areas.map((a) => a[i])))));
    if (areas === null || areas.length) { spot = roseSpot(m); rose ??= rosePicture(m.style); }
    areas = [];
  }

  function draw(now) {
    repaint();
    const dpr = Math.min(2, devicePixelRatio || 1), [w, h] = size, z = cam.z, ink = m.style === 'ink', beat = still() ? 0.5 : 0.5 + 0.5 * Math.sin(now / 260);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.imageSmoothingEnabled = m.style !== 'pixel';
    c.fillStyle = ink ? '#5b4327' : PENS[m.style].back; c.fillRect(0, 0, w, h);
    const [x0, y0] = toScreen(0, 0);
    c.drawImage(base, x0, y0, m.w * z, m.h * z);
    c.strokeStyle = ink ? '#38261a' : '#ffc233'; c.lineWidth = 3; c.strokeRect(x0, y0, m.w * z, m.h * z);
    if (spot) { const s = z * 3.6, [x, y] = toScreen(...spot); c.drawImage(rose, x - s / 2, y - s / 2, s, s); }
    for (const s of m.sites) if (s.hidden) {
      const [x, y] = toScreen(s.x + 0.5, s.y + 0.5);
      if (s.k !== 'label') { const wide = z * 2.72; c.globalAlpha = 0.5; c.drawImage(sitePicture(s, m.style), x - wide / 2, y + z * 0.06 - wide * 0.594, wide, wide); c.globalAlpha = 1; }
      c.setLineDash([5, 4]); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, z * 0.62, 0, 7); c.stroke(); c.setLineDash([]);
      text(`${s.name} (secret)`, x, y + z * 0.85, Math.max(12, z * 0.32));
    }
    for (const s of m.sites) if (s.done) { const r = Math.max(8, z * 0.24), [x, y] = toScreen(s.x + 1, s.y + 0.1); c.fillStyle = '#54f096'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = '#160d22'; c.lineWidth = 2.5; c.stroke(); c.beginPath(); c.moveTo(x - r * 0.45, y); c.lineTo(x - r * 0.08, y + r * 0.4); c.lineTo(x + r * 0.5, y - r * 0.4); c.stroke(); }
    const chosen = m.sites.find((s) => s.id === ui.sel);
    if (chosen) ring(chosen, '#ffc233', beat);
    for (const v of ui.marks || []) {
      const [x, y] = toScreen(v.x + 0.5, v.y + 0.5);
      ring(v, v.mine ? '#54f096' : '#ff5db1', beat);
      if (v.n) { const r = Math.max(11, z * 0.28), bx = x + z * 0.55, by = y - z * 0.6; c.fillStyle = v.mine ? '#54f096' : '#ff5db1'; c.beginPath(); c.arc(bx, by, r, 0, 7); c.fill(); c.strokeStyle = '#160d22'; c.lineWidth = 2.5; c.stroke(); c.fillStyle = '#160d22'; c.font = `800 ${r * 1.3}px "Alegreya Sans", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(v.n, bx, by + 1); }
    }
    if (ui.party) { walker = !walker || still() ? { ...ui.party } : { x: walker.x + (ui.party.x - walker.x) * 0.09, y: walker.y + (ui.party.y - walker.y) * 0.09 }; if (Math.hypot(walker.x - ui.party.x, walker.y - ui.party.y) < 0.02) walker = { ...ui.party }; else dirty = true; flag(walker); }
    const at = (document.activeElement === canvas && cursor) || (ui.brush && hover);
    if (at) { const n = ui.brush?.wide || 1, [x, y] = toScreen(at.x + 1 - n, at.y + 1 - n); c.strokeStyle = '#160d22'; c.lineWidth = 5; c.strokeRect(x, y, z * (n * 2 - 1), z * (n * 2 - 1)); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.strokeRect(x, y, z * (n * 2 - 1), z * (n * 2 - 1)); }
  }
  function text(t, x, y, s) { c.font = `600 ${s}px "Grenze Gotisch", serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = s * 0.3; c.strokeStyle = 'rgb(20 12 30 / 0.85)'; c.strokeText(t, x, y); c.fillStyle = '#fff'; c.fillText(t, x, y); }
  function ring(o, col, beat) { const [x, y] = toScreen(o.x + 0.5, o.y + 0.5), r = cam.z * (0.72 + beat * 0.08); for (const [s, n] of [['#160d22', 6], [col, 3.5]]) { c.strokeStyle = s; c.lineWidth = n; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); } }
  // The party stands beside the place it is at, so both can be seen.
  const tokens = new Map();
  function flag(p) {
    const z = Math.max(26, cam.z * 0.95), [x, y] = toScreen(p.x + 0.5, p.y + 0.5), list = (ui.heroes || []).slice(0, 4);
    const foot = y - cam.z * 0.5;
    if (!list.length) { c.strokeStyle = '#160d22'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, foot + z * 0.2); c.lineTo(x, foot - z * 0.9); c.stroke(); c.fillStyle = '#e5322d'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, foot - z * 0.9); c.lineTo(x + z * 0.62, foot - z * 0.65); c.lineTo(x, foot - z * 0.4); c.closePath(); c.fill(); c.stroke(); return; }
    list.forEach((u, i) => {
      const key = `${m.style}${u.pic}${u.hue}`;
      if (!tokens.has(key)) tokens.set(key, tokenPicture(u, m.style));
      c.drawImage(tokens.get(key), x + (i - (list.length - 1) / 2) * z * 0.5 - z / 2, foot - z * 0.95, z, z * 1.25);
    });
  }

  function frame(now) {
    if (!canvas.isConnected) { running = false; return; }
    requestAnimationFrame(frame);
    if (!m || !size[0]) return;
    if (cam.to) { const [x, y] = cam.to; cam.x += (x - cam.x) * 0.16; cam.y += (y - cam.y) * 0.16; if (Math.hypot(x - cam.x, y - cam.y) < 0.02) cam.to = null; dirty = true; }
    const lively = ui.sel || ui.marks?.length;
    if (!dirty && !(lively && !still() && now - last > 60)) return;
    dirty = false; last = now;
    draw(now);
  }
  new ResizeObserver(() => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight], dpr = Math.min(2, devicePixelRatio || 1);
    if (!w || !h) return;
    const first = !size[0];
    size = [w, h]; canvas.width = w * dpr; canvas.height = h * dpr; dirty = true;
    if (first) fit();
  }).observe(canvas);
  document.fonts?.load('600 20px "Grenze Gotisch"').then(() => { areas = null; dirty = true; });

  // ---------- Fingers, mouse and keys ----------

  const fingers = new Map();
  let start = null, spread = 0, moved = false, painting = false, from = null;
  const local = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  // Every square between two points, so quick strokes leave no gaps.
  function stroke(x, y) {
    if (!painting) { painting = true; on.started(); }
    const [a, b] = from || [x, y], n = Math.max(1, Math.abs(x - a), Math.abs(y - b));
    for (let i = from ? 1 : 0; i <= n; i++) on.dab(Math.round(a + ((x - a) * i) / n), Math.round(b + ((y - b) * i) / n));
    from = [x, y];
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 1) return;
    if (e.button === 1) e.preventDefault();
    fingers.set(e.pointerId, local(e));
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    if (fingers.size === 1) { start = local(e); moved = false; from = null; painting = false; canvas.dataset.pan = e.button === 1 || e.shiftKey ? '1' : ''; } else { const [a, b] = [...fingers.values()]; spread = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = true; canvas.dataset.pan = '1'; }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) { if (e.pointerType === 'mouse' && ui.brush) { const [x, y] = toSquare(...local(e)); if (hover?.x !== x || hover?.y !== y) { hover = { x, y }; dirty = true; } } return; }
    const old = fingers.get(e.pointerId), now = local(e);
    if (!moved && Math.hypot(now[0] - start[0], now[1] - start[1]) < 7) return;
    if (ui.brush && !canvas.dataset.pan) { if (!moved) stroke(...toSquare(...start)); moved = true; fingers.set(e.pointerId, now); const [x, y] = toSquare(...now); hover = { x, y }; stroke(x, y); return; }
    moved = true;
    fingers.set(e.pointerId, now);
    const n = fingers.size;
    cam.x -= (now[0] - old[0]) / cam.z / n; cam.y -= (now[1] - old[1]) / cam.z / n; cam.to = null; dirty = true; hold();
    if (n === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread) zoom((cam.z * d) / spread, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); spread = d; }
  });
  const lift = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    spread = 0;
    if (fingers.size) return;
    if (e.type === 'pointerup' && !moved) { cursor = null; const [x, y] = toSquare(...local(e)); if (ui.brush) stroke(x, y); else on.tap(x, y); }
    if (painting) { painting = false; from = null; on.lifted(); }
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointerleave', () => { if (hover) { hover = null; dirty = true; } });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(cam.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), ...local(e)); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (step && m) { e.preventDefault(); cursor ??= { x: Math.floor(cam.x), y: Math.floor(cam.y) }; cursor = { x: Math.min(m.w - 1, Math.max(0, cursor.x + step[0])), y: Math.min(m.h - 1, Math.max(0, cursor.y + step[1])) }; const [x, y] = toScreen(cursor.x + 0.5, cursor.y + 0.5); if (x < 40 || y < 40 || x > size[0] - 40 || y > size[1] - 40) look(cursor.x, cursor.y); dirty = true; }
    if ((e.key === 'Enter' || e.key === ' ') && cursor) { e.preventDefault(); if (ui.brush) { on.started(); on.dab(cursor.x, cursor.y); on.lifted(); } else on.tap(cursor.x, cursor.y); }
    if (e.key === '+' || e.key === '=') zoom(cam.z * 1.2);
    if (e.key === '-') zoom(cam.z / 1.2);
  });
  canvas.addEventListener('blur', () => { dirty = true; });

  return {
    canvas, fit, look, zoom: (k) => zoom(cam.z * k),
    screen: (x, y) => toScreen(x + 0.5, y + 0.5),
    // Only the squares around a small change are painted again.
    touch(x0, y0, x1, y1) { if (areas) areas.push([x0, y0, x1, y1]); dirty = true; },
    fresh() { areas = null; dirty = true; },
    show(next, options) {
      const key = `${next.id}${next.style}${next.w}`, first = m?.id !== next.id;
      if (key !== sign) { areas = null; rose = null; sign = key; if (m?.id !== next.id) walker = null; }
      m = next; ui = options; dirty = true;
      if (first) fit();
      if (!running) { running = true; requestAnimationFrame(frame); }
    },
  };
}
