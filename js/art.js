// The art. Every floor, wall, object and token is drawn by code through one
// "pen", and each style is a different pen: the same barrel can be an ink
// sketch, an oil painting, a cel from a cartoon or 24 pixels wide.
import { iconPath } from './icons.js';
import { PLACES } from './places.js';

export const T = 64; // one square, in drawing units

// ---------- Color and chance ----------

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const css = (c, a = 1) => `rgb(${c.map((v) => Math.round(Math.min(255, Math.max(0, v)))).join(' ')}${a < 1 ? ` / ${a}` : ''})`;
const rgb = (c) => (typeof c === 'string' ? hex(c) : c);
const mix = (a, b, t) => { const [p, q] = [rgb(a), rgb(b)]; return p.map((v, i) => v + (q[i] - v) * t); };
const light = (c, t) => mix(c, t > 0 ? [255, 250, 232] : [18, 12, 34], Math.abs(t));
// The app names colors by oklch hue, so tokens use the same one.
export function tone(hue, l = 0.72, c = 0.14) {
  const a = c * Math.cos((hue * Math.PI) / 180), b = c * Math.sin((hue * Math.PI) / 180);
  const [x, y, z] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3);
  return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z].map((v) => 255 * (v <= 0.0031308 ? 12.92 * Math.max(0, v) : 1.055 * v ** (1 / 2.4) - 0.055));
}
export function chance(text) {
  let h = 1779033703;
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 3432918353), h = (h << 13) | (h >>> 19);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- Shapes ----------

const P = (d) => new Path2D(d);
const ell = (x, y, rx, ry = rx) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, 0, 0, 7); return p; };
const box = (x, y, w, h, r = 2) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
const poly = (...n) => { const p = new Path2D(); for (let i = 0; i < n.length; i += 2) p[i ? 'lineTo' : 'moveTo'](n[i], n[i + 1]); p.closePath(); return p; };
const line = (...n) => { const p = new Path2D(); for (let i = 0; i < n.length; i += 2) p[i ? 'lineTo' : 'moveTo'](n[i], n[i + 1]); return p; };
const blob = (r, x, y, rx, ry = rx, rough = 0.2, n = 9) => {
  const pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = 1 - rough + r() * rough * 2; return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]; });
  const p = new Path2D();
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  p.moveTo(...mid(pts.at(-1), pts[0]));
  pts.forEach((q, i) => p.quadraticCurveTo(...q, ...mid(q, pts[(i + 1) % n])));
  p.closePath();
  return p;
};

// A round treetop with a bumpy, leafy edge.
const leafy = (r, rx, ry) => {
  const p = new Path2D(), n = 10, turn = r() * 6;
  const pt = (i, k) => { const a = turn + (i / n) * Math.PI * 2; return [Math.cos(a) * rx * k, Math.sin(a) * ry * k]; };
  p.moveTo(...pt(0, 0.86));
  for (let i = 0; i < n; i++) p.quadraticCurveTo(...pt(i + 0.5, 1.22 + r() * 0.12), ...pt(i + 1, 0.86));
  p.closePath();
  return p;
};

// ---------- Pens ----------

const PAPER = '#ecdcb4', INK = '#38261a', OUTLINE = '#1b1230';
export const PENS = {
  ink: { res: 72, back: '#e6d3a5' }, painted: { res: 72, back: '#14110f' }, anime: { res: 72, back: '#181430' }, pixel: { res: 24, back: '#0f0d1a' },
};

function pen(c, style, r) {
  const fill = {
    ink(p, col, o) {
      c.fillStyle = css(mix(col, PAPER, 0.62));
      c.fill(p);
      if (!o.flat) {
        c.save(); c.clip(p); c.strokeStyle = INK; c.globalAlpha = 0.5; c.lineWidth = 1.1; c.beginPath();
        for (let i = 0; i < 24; i++) { const x = i * 4.6 - 30 + r() * 1.5; c.moveTo(x + 32, 2 - 10 + i * 0.6); c.lineTo(x, 36 + r() * 6); }
        c.stroke(); c.restore();
      }
      c.strokeStyle = INK; c.lineWidth = 2 * (o.line ?? 1); c.lineJoin = 'round'; c.stroke(p);
    },
    anime(p, col, o) {
      c.fillStyle = css(o.flat ? rgb(col) : mix(col, '#2b1a58', 0.42)); c.fill(p);
      if (!o.flat) {
        c.save(); c.clip(p); c.translate(-5, -6); c.fillStyle = css(rgb(col)); c.fill(p);
        c.translate(-9, -10); c.globalAlpha = 0.55; c.fillStyle = css(light(col, 0.4)); c.fill(p); c.restore();
      }
      c.strokeStyle = OUTLINE; c.lineWidth = 2.7 * (o.line ?? 1); c.lineJoin = 'round'; c.stroke(p);
    },
    painted(p, col, o) {
      const g = c.createLinearGradient(-24, -30, 22, 30);
      g.addColorStop(0, css(light(col, 0.32))); g.addColorStop(0.45, css(rgb(col))); g.addColorStop(1, css(light(col, -0.58)));
      c.fillStyle = o.flat ? css(rgb(col)) : g; c.fill(p);
      if (!o.flat) {
        c.save(); c.clip(p); c.lineCap = 'round';
        for (let i = 0; i < 16; i++) { const x = r() * 64 - 32, y = r() * 64 - 32; c.strokeStyle = css(light(col, r() < 0.5 ? 0.5 : -0.6), 0.2); c.lineWidth = 1.5 + r() * 4; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 6, y + 3, x + 9 + r() * 9, y + 9 * r()); c.stroke(); }
        c.strokeStyle = css(light(col, 0.75), 0.4); c.lineWidth = 2.4; c.translate(1.3, 1.6); c.stroke(p); c.restore();
      }
      c.strokeStyle = css(light(col, -0.82), 0.8); c.lineWidth = 1.3 * (o.line ?? 1); c.lineJoin = 'round'; c.stroke(p);
    },
  };
  fill.pixel = (p, col, o) => { fill.anime(p, light(col, 0.04), { ...o, line: 1.5 * (o.line ?? 1) }); };
  return {
    c, r, style,
    fill: (p, col, o = {}) => fill[style](p, col, o),
    // A line with a dark edge, for ropes, handles and stems.
    rod(p, col, w = 4) {
      c.lineCap = 'round'; c.lineJoin = 'round';
      if (style === 'ink') { c.strokeStyle = INK; c.lineWidth = w + 1.6; c.stroke(p); if (w > 2) { c.strokeStyle = css(mix(col, PAPER, 0.62)); c.lineWidth = w - 1.4; c.stroke(p); } return; }
      c.strokeStyle = style === 'painted' ? css(light(col, -0.7)) : OUTLINE; c.lineWidth = w + (style === 'painted' ? 1.8 : 4); c.stroke(p);
      c.strokeStyle = css(rgb(col)); c.lineWidth = w; c.stroke(p);
    },
    mark(p, col = INK, w = 1.6, a = 1) { c.save(); c.globalAlpha *= a; c.lineCap = 'round'; c.strokeStyle = style === 'ink' ? INK : typeof col === 'string' ? col : css(col); c.lineWidth = style === 'pixel' ? Math.max(2.7, w) : w; c.stroke(p); c.restore(); },
    shadow(x, y, rx, ry) {
      if (style === 'ink') { c.save(); c.strokeStyle = INK; c.globalAlpha = 0.45; c.lineWidth = 1.2; c.beginPath(); for (let i = -2; i <= 3; i++) { const w = rx * Math.sqrt(Math.max(0, 1 - (i / 3.6) ** 2)); c.moveTo(x - w * 0.6, y + i * ry * 0.3); c.lineTo(x + w * 1.15, y + i * ry * 0.3); } c.stroke(); c.restore(); return; }
      c.save(); c.fillStyle = style === 'painted' ? 'rgb(8 4 10 / 0.42)' : 'rgb(20 8 48 / 0.38)'; if (style === 'painted') c.filter = 'blur(2px)'; c.fill(ell(x + 3, y, rx, ry)); c.restore();
    },
    glow(x, y, rad, col, a = 0.8) {
      if (style === 'ink') return;
      const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, css(rgb(col), a)); g.addColorStop(1, css(rgb(col), 0.001));
      c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); c.restore();
    },
  };
}

// ---------- Objects ----------
// Drawn around 0,0 inside one square, standing on y = 24 or so.

const WOOD = '#9c6636', DARKWOOD = '#6d4324', IRON = '#7c8596', GOLD = '#f0b93a', BONE = '#e9dfc4', STONE = '#9a97a6', LEAF = '#4f8f3e';
const flame = (q, x, y, s = 1) => { q.glow(x, y - 6 * s, 30 * s, '#ff8a2a', 0.55); q.fill(P(`M${x} ${y - 20 * s}q${9 * s} ${9 * s} ${7 * s} ${16 * s}q${-1 * s} ${6 * s} ${-7 * s} ${6 * s}q${-7 * s} 0 ${-8 * s} ${-7 * s}q0 ${-6 * s} ${4 * s} ${-7 * s}q1 ${-4 * s} ${4 * s} ${-8 * s}z`), '#ff8b26', { line: 0.7 }); q.fill(ell(x, y - 2 * s, 3.4 * s, 4.6 * s), '#ffe37a', { flat: 1, line: 0.01 }); };
const DRAW = {
  chest(q, used) {
    q.shadow(0, 20, 25, 7);
    if (used) { q.fill(box(-21, -20, 42, 14, 5), DARKWOOD); q.fill(box(-22, -4, 44, 24, 3), WOOD); q.fill(ell(0, -3, 18, 4), '#2a1a14', { flat: 1 }); } else { q.fill(box(-22, 0, 44, 21, 3), WOOD); q.fill(P('M-22 1v-9q0-11 11-11h22q11 0 11 11v9z'), '#b0753e'); }
    for (const x of [-15, 11]) q.fill(box(x, used ? -4 : -18, 5, used ? 24 : 39, 1), GOLD, { line: 0.6 });
    if (!used) q.fill(box(-5, -4, 10, 11, 2), GOLD, { line: 0.8 });
  },
  barrel(q, used) {
    q.shadow(0, 21, 19, 6);
    if (used) { for (const [x, y, a] of [[-12, 12, 0.5], [6, 15, -0.3], [-2, 5, 1.4], [13, 7, 0.9]]) { q.c.save(); q.c.translate(x, y); q.c.rotate(a); q.fill(box(-12, -3, 24, 6, 1), WOOD, { line: 0.8 }); q.c.restore(); } return; }
    q.fill(P('M-16 -14q-5 17 0 33q16 8 32 0q5 -16 0 -33z'), WOOD); q.mark(line(-6, -10, -7, 21), '#5b371c', 1.4, 0.7); q.mark(line(6, -10, 7, 21), '#5b371c', 1.4, 0.7);
    q.fill(P('M-18 -4q18 7 36 0v5q-18 7 -36 0z'), IRON, { line: 0.7 }); q.fill(P('M-18 11q18 7 36 0v5q-18 7 -36 0z'), IRON, { line: 0.7 }); q.fill(ell(0, -15, 16, 6), '#b98046', { line: 0.8 });
  },
  crate(q, used) {
    if (used) { DRAW.barrel(q, true); return; }
    q.shadow(0, 21, 22, 6); q.fill(box(-20, -6, 40, 28, 1), WOOD); q.fill(poly(-20, -6, -14, -20, 26 - 6, -20, 20, -6), '#c08a50'); q.mark(line(-19, -5, 19, 21), '#573419', 2.4, 0.8); q.mark(line(19, -5, -19, 21), '#573419', 2.4, 0.8); q.mark(box(-16, -2, 32, 20, 1), '#573419', 1.6, 0.8);
  },
  jar(q, used) { q.shadow(0, 21, 15, 5); if (used) { q.fill(poly(-14, 20, -8, 8, 0, 20), '#c06f3f'); q.fill(poly(2, 21, 8, 10, 15, 20), '#c06f3f'); return; } q.fill(P('M-7 -18h14v5q12 6 12 19q0 15 -11 16h-16q-11 -1 -11 -16q0 -13 12 -19z'), '#c5743f'); q.mark(line(-17, 0, -8, 6, 0, 0, 8, 6, 17, 0), '#5a2712', 2.2); },
  table(q) { q.shadow(0, 22, 27, 7); for (const x of [-21, 17]) q.fill(box(x, 4, 5, 18, 1), DARKWOOD, { line: 0.8 }); q.fill(box(-27, -16, 54, 24, 4), WOOD); q.mark(line(-24, -8, 24, -8), '#5b371c', 1.2, 0.6); q.mark(line(-24, 0, 24, 0), '#5b371c', 1.2, 0.6); q.fill(ell(-11, -7, 7, 4.5), '#d9d4c3', { line: 0.7 }); q.fill(box(6, -15, 7, 10, 1), '#b9893f', { line: 0.7 }); q.fill(box(17, -14, 3, 7, 1), '#f3ead0', { line: 0.5 }); },
  chair(q) { q.shadow(0, 20, 13, 4); q.fill(box(-10, -20, 20, 20, 3), DARKWOOD); q.fill(box(-12, 0, 24, 9, 2), WOOD); q.fill(box(-11, 9, 4, 12, 1), DARKWOOD, { line: 0.7 }); q.fill(box(7, 9, 4, 12, 1), DARKWOOD, { line: 0.7 }); },
  bed(q) { q.shadow(0, 26, 22, 5); q.fill(box(-20, -28, 40, 54, 4), DARKWOOD); q.fill(box(-17, -24, 34, 47, 3), '#e8e0d0'); q.fill(box(-13, -22, 26, 12, 4), '#fbf6ea', { line: 0.7 }); q.fill(P('M-17 -5q17 6 34 0v28h-34z'), '#a83a44'); q.mark(line(-15, 6, 15, 6), '#f0b93a', 2, 0.8); },
  shelf(q, used) {
    q.shadow(0, 23, 27, 5); q.fill(box(-27, -26, 54, 49, 2), DARKWOOD);
    const cols = ['#a63d3d', '#3d6aa6', '#4a8a4a', '#b8893a', '#7a4a9a', '#c9bfa8'];
    for (const y of [-22, -7, 8]) { q.fill(box(-23, y, 46, 12, 0), '#33200f', { flat: 1, line: 0.5 }); let x = -22; while (x < 18) { const w = 3 + q.r() * 4; if (q.r() > (used ? 0.45 : 0.12)) q.fill(box(x, y + 2 + q.r() * 3, w, 9 - q.r() * 2, 0.5), cols[Math.floor(q.r() * 6)], { flat: 1, line: 0.45 }); x += w + 0.6; } }
  },
  altar(q, used) { if (!used) q.glow(0, -16, 34, '#b48cff', 0.5); q.shadow(0, 22, 27, 6); q.fill(box(-24, -4, 48, 26, 2), STONE); q.fill(box(-28, -14, 56, 12, 2), '#b8b4c4'); q.fill(P('M-14 -14l14 14l14 -14z'), '#7c3a8a', { line: 0.7 }); q.fill(ell(0, 10, 6), used ? '#55505f' : '#c79bff', { line: 0.8 }); for (const x of [-20, 20]) { q.fill(box(x - 2, -24, 4, 11, 1), '#f3ead0', { line: 0.7 }); if (!used) flame(q, x, -23, 0.5); } },
  fountain(q, used) { q.shadow(0, 21, 28, 8); q.fill(ell(0, 10, 28, 15), STONE); q.fill(ell(0, 7, 22, 10), used ? '#6c6a70' : '#4fb6d8', { flat: 1 }); q.fill(box(-4, -16, 8, 24, 2), '#b8b4c4'); q.fill(ell(0, -15, 12, 5), '#b8b4c4'); if (!used) { q.mark(P('M-9 -15q-8 4 -9 18'), '#c9f4ff', 2.4, 0.9); q.mark(P('M9 -15q8 4 9 18'), '#c9f4ff', 2.4, 0.9); q.glow(0, 4, 26, '#4fd0ff', 0.3); } },
  fire(q, used) { q.shadow(0, 18, 20, 6); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; q.fill(blob(q.r, Math.cos(a) * 20, 12 + Math.sin(a) * 9, 5, 4), '#8d8794', { line: 0.8 }); } q.rod(line(-10, 15, 10, 8), DARKWOOD, 5); q.rod(line(10, 15, -10, 8), WOOD, 5); if (!used) flame(q, 0, 11, 1.35); },
  torch(q) { q.shadow(0, 22, 9, 4); q.fill(box(-9, 16, 18, 6, 2), IRON); q.fill(box(-2.5, -6, 5, 24, 1), IRON, { line: 0.8 }); q.fill(P('M-9 -9h18l-4 9h-10z'), '#5c6472'); flame(q, 0, -8, 0.95); },
  crystal(q) { q.shadow(0, 20, 18, 6); q.glow(0, 0, 38, '#74e0ff', 0.45); q.fill(poly(-16, 20, -19, 3, -12, -7, -5, 4, -4, 21), '#58b9dd'); q.fill(poly(4, 21, 6, 2, 14, -10, 20, 4, 17, 19), '#7ad3ef'); q.fill(poly(-7, 23, -9, -10, 1, -27, 10, -9, 7, 23), '#93e6fb'); q.mark(line(1, -25, -1, 21), '#ffffff', 1.6, 0.7); },
  orb(q) { q.shadow(0, 22, 14, 5); q.glow(0, -6, 40, '#ff9df2', 0.6); q.fill(P('M-10 22l4 -12h12l4 12z'), '#6a5aa8'); q.fill(ell(0, -6, 15), '#d7b4ff'); q.mark(ell(0, -6, 22, 7), '#ffe39a', 2.6); },
  mushroom(q) { q.glow(0, 0, 28, '#6fd0ff', 0.25); for (const [x, y, s] of [[-13, 8, 0.75], [12, 11, 0.6], [1, 2, 1.15]]) { q.shadow(x, y + 15 * s, 11 * s, 4 * s); q.fill(P(`M${x - 4 * s} ${y + 15 * s}q1 ${-9 * s} 0 ${-16 * s}h${8 * s}q-1 ${8 * s} 0 ${16 * s}z`), '#efe4cd'); q.fill(P(`M${x - 15 * s} ${y}q${1 * s} ${-19 * s} ${15 * s} ${-19 * s}q${14 * s} 0 ${15 * s} ${19 * s}q${-15 * s} ${6 * s} ${-30 * s} 0z`), '#4c8fd6'); for (const [a, b] of [[-6, -8], [5, -11], [7, -3]]) q.fill(ell(x + a * s, y + b * s, 2.4 * s, 2 * s), '#d8f3ff', { flat: 1, line: 0.01 }); } },
  coffin(q) { q.shadow(2, 26, 19, 5); q.fill(poly(-10, -28, 10, -28, 19, -12, 11, 27, -11, 27, -19, -12), '#7b5030'); q.fill(poly(-7, -23, 7, -23, 14, -11, 8, 22, -8, 22, -14, -11), '#95653e'); q.fill(P('M-2.5 -16h5v7h7v5h-7v17h-5v-17h-7v-5h7z'), GOLD, { line: 0.7 }); },
  pillar(q) { q.shadow(3, 23, 20, 7); q.fill(box(-17, 12, 34, 11, 2), STONE); q.fill(P('M-12 14v-34h24v34q-12 5 -24 0z'), '#b5b1c0'); for (const x of [-6, 0, 6]) q.mark(line(x, -17, x, 14), '#5a566a', 1.4, 0.6); q.fill(box(-17, -28, 34, 10, 2), '#c6c2d0'); },
  column(q) { q.shadow(3, 22, 24, 7); q.fill(box(-15, 11, 30, 11, 2), STONE); q.fill(poly(-11, 13, -11, -6, -5, -13, 0, -5, 6, -10, 11, -2, 11, 13), '#b5b1c0'); q.fill(blob(q.r, 20, 16, 7, 6), STONE); q.fill(blob(q.r, -20, 19, 5, 4), STONE); },
  statue(q) { q.shadow(2, 23, 20, 6); q.fill(box(-16, 11, 32, 12, 2), STONE); q.fill(P('M-10 12q-3 -16 -1 -22q5 -5 11 -5t11 5q2 6 -1 22z'), '#aeb4bd'); q.fill(ell(0, -20, 7, 8), '#bcc2ca'); q.rod(line(14, 10, 14, -24), '#aeb4bd', 3); q.fill(P('M-17 -9h11v12q-5 5 -11 0z'), '#9aa1ab'); },
  rack(q) { q.shadow(0, 21, 26, 5); q.fill(box(-26, -8, 52, 6, 2), DARKWOOD); q.fill(box(-26, 12, 52, 6, 2), DARKWOOD); for (const [x, c] of [[-17, IRON], [-5, '#b7bec9'], [7, IRON]]) { q.fill(poly(x - 3, 14, x - 3, -20, x, -27, x + 3, -20, x + 3, 14), c); q.fill(box(x - 6, 9, 12, 4, 1), GOLD, { line: 0.6 }); } q.fill(P('M13 -14h12v15q-6 9 -12 0z'), '#a63d3d'); },
  tent(q) { q.shadow(0, 23, 30, 6); q.fill(poly(-29, 23, 0, -27, 29, 23), '#b08a55'); q.fill(poly(-9, 23, 0, -12, 9, 23), '#2c1e18', { flat: 1 }); q.mark(line(-19, 19, -1, -20), '#5b3d1c', 1.6, 0.6); q.mark(line(19, 19, 1, -20), '#5b3d1c', 1.6, 0.6); },
  rocks(q) { q.shadow(0, 20, 25, 7); q.fill(blob(q.r, -9, 6, 16, 14), '#8b8580'); q.fill(blob(q.r, 13, 12, 12, 10), '#a09a92'); q.fill(blob(q.r, -1, 18, 7, 5), '#77716c'); },
  stalagmite(q) { q.shadow(0, 21, 20, 6); q.fill(poly(-19, 21, -12, -3, -5, 20), '#857668'); q.fill(poly(-9, 23, 1, -28, 11, 23), '#9c8b79'); q.fill(poly(7, 22, 14, 2, 21, 21), '#857668'); },
  icicle(q) { q.shadow(0, 21, 20, 6); q.fill(poly(-20, 21, -13, -9, -6, 21), '#a8d8ee'); q.fill(poly(-9, 23, 0, -28, 10, 23), '#cfeffc'); q.fill(poly(6, 22, 14, -4, 21, 21), '#a8d8ee'); },
  tree(q) { q.shadow(2, 24, 24, 8); q.fill(P('M-6 25q3 -13 1 -24h9q-2 13 3 24z'), '#7a5230'); const c = q.r() < 0.2 ? '#b98a34' : LEAF; for (const [x, y, a, b, k] of [[-12, -4, 14, 12, -0.16], [13, -3, 14, 12, -0.08], [0, -13, 18, 14, 0]]) { q.c.save(); q.c.translate(x, y); q.fill(leafy(q.r, a, b), light(c, k)); q.c.restore(); } for (let i = 0; i < 6; i++) q.mark(P(`M${q.r() * 28 - 16} ${q.r() * 20 - 24}q3 -4 6 0`), css(light(c, 0.45)), 1.6, 0.7); },
  pine(q) { q.shadow(2, 24, 20, 7); q.fill(box(-4, 12, 8, 12, 1), '#6f4a2a'); for (const [y, w] of [[15, 22], [2, 18], [-10, 13]]) q.fill(P(`M0 ${y - 20}l${w} 20q${-w / 2} 5 ${-w} 1q${-w / 2} 4 ${-w} -1z`), '#3b7a4c'); },
  deadtree(q) { q.shadow(2, 24, 18, 6); q.rod(P('M0 24q-3 -20 1 -34M0 6q-12 -6 -17 -20M1 -2q12 -4 15 -20M1 -10q-6 -6 -6 -16M-10 -5l-11 -1M10 -9l12 2'), '#6b5a48', 5); },
  bush(q) { q.shadow(0, 18, 23, 6); q.fill(blob(q.r, -9, 6, 14, 12, 0.18), '#4a8538'); q.fill(blob(q.r, 10, 8, 14, 11, 0.18), '#5b9a45'); for (let i = 0; i < 5; i++) q.fill(ell(q.r() * 34 - 17, q.r() * 14, 2.6), '#e2475a', { flat: 1, line: 0.4 }); },
  log(q) { q.shadow(0, 19, 28, 6); q.fill(box(-26, -2, 50, 19, 8), '#7c5632'); q.fill(ell(22, 7.5, 7, 9.5), '#c79a63'); q.mark(ell(22, 7.5, 3.4, 5), '#6d4324', 1.4); q.mark(line(-18, 4, 8, 3), '#4a2f18', 1.6, 0.6); q.fill(ell(-12, -1, 7, 3), '#6fa04c', { line: 0.6 }); },
  cactus(q) { q.shadow(2, 24, 16, 5); q.fill(P('M-15 -8v9q0 7 9 7M15 -14v10q0 7 -9 7'), '#4d8f4a', { flat: 1, line: 0.1 }); q.rod(P('M-15 -8v7q0 8 11 8'), '#4d8f4a', 8); q.rod(P('M15 -14v9q0 8 -11 8'), '#4d8f4a', 8); q.fill(box(-7, -26, 14, 50, 7), '#5aa356'); q.fill(ell(0, -27, 4, 3), '#ff7aa2', { line: 0.6 }); },
  cannon(q) { q.shadow(0, 21, 27, 6); q.fill(box(-18, 4, 34, 12, 2), WOOD); q.fill(P('M-20 -8q0 -8 8 -8l34 3q5 1 5 6t-5 6l-34 3q-8 0 -8 -10z'), '#555c6b'); q.fill(ell(26, -7, 3, 5), '#1f222c', { flat: 1 }); for (const x of [-10, 9]) { q.fill(ell(x, 17, 7), DARKWOOD); q.fill(ell(x, 17, 2), IRON, { line: 0.5 }); } },
  mast(q) { q.shadow(3, 23, 14, 5); q.fill(box(-6, -30, 12, 54, 4), '#a8794a'); q.fill(box(-11, 13, 22, 10, 3), DARKWOOD); q.mark(line(-6, -16, 6, -12), '#e6d6ac', 3); q.mark(line(-6, -10, 6, -6), '#e6d6ac', 3); q.rod(line(-24, -20, 24, -20), '#a8794a', 5); },
  egg(q) { q.shadow(0, 21, 17, 5); q.fill(P('M0 -22q16 13 16 28q0 14 -16 14t-16 -14q0 -15 16 -28z'), '#d86a45'); for (const [x, y, s] of [[-6, -2, 4], [6, 6, 5], [-3, 12, 3], [4, -10, 3]]) q.fill(ell(x, y, s, s * 0.8), '#ffc27a', { flat: 1, line: 0.4 }); },
  lever(q, used) { q.shadow(0, 20, 16, 5); q.fill(box(-15, 8, 30, 13, 3), STONE); q.rod(line(0, 12, used ? 15 : -15, -16), IRON, 5); q.fill(ell(used ? 15 : -15, -17, 6), '#d0392f'); },
  stairs(q) { q.fill(box(-29, -29, 58, 58, 2), '#17131f', { flat: 1 }); for (let i = 0; i < 6; i++) q.fill(box(-26 + i * 2, 20 - i * 9, 52 - i * 4, 8, 0), light('#8f8a9c', -i * 0.14), { flat: 1, line: 0.7 }); },
  up(q) { q.shadow(0, 24, 30, 5); for (let i = 0; i < 6; i++) q.fill(box(-28 + i * 2, 17 - i * 9, 56 - i * 4, 11, 1), light('#8f8a9c', i * 0.1), { line: 0.8 }); q.fill(P('M0 -24l11 13h-6v13h-10v-13h-6z'), GOLD, { line: 0.8 }); },
  trapdoor(q) { q.fill(box(-24, -8, 48, 32, 2), DARKWOOD); q.fill(box(-19, -4, 38, 24, 1), '#0d0a12', { flat: 1 }); q.rod(line(-8, -4, -8, 19), '#a8794a', 3); q.rod(line(8, -4, 8, 19), '#a8794a', 3); for (const y of [3, 11]) q.rod(line(-8, y, 8, y), '#a8794a', 3); q.fill(P('M-24 -8l4 -20h40l4 20z'), WOOD); for (const x of [-9, 0, 9]) q.mark(line(x, -27, x * 1.15, -9), '#4a2f18', 1.4, 0.6); q.mark(ell(0, -22, 4), IRON, 2.6); },
  ladder(q) { q.shadow(0, 23, 20, 5); q.fill(ell(0, -22, 24, 9), '#f4e3b0', { flat: 1, line: 0.5 }); q.rod(line(-12, 24, -9, -26), '#b98650', 5); q.rod(line(12, 24, 9, -26), '#b98650', 5); for (const y of [16, 6, -4, -14]) q.rod(line(-11, y, 11, y), '#b98650', 4); },
  exit(q) { q.shadow(0, 25, 28, 5); q.fill(P('M-26 25v-29q0 -26 26 -26t26 26v29z'), STONE); q.fill(P('M-17 25v-27q0 -19 17 -19t17 19v27z'), '#ffe27a', { flat: 1 }); q.fill(P('M-17 25v-9q9 -8 17 -3t17 -4v16z'), '#4fae5a', { flat: 1 }); q.fill(ell(6, -6, 4.5), '#fff6d0', { flat: 1, line: 0.4 }); },
  portal(q) { q.shadow(0, 25, 28, 5); q.fill(P('M-26 25v-29q0 -26 26 -26t26 26v29z'), STONE); q.fill(P('M-17 25v-27q0 -19 17 -19t17 19v27z'), '#3f7fd0', { flat: 1 }); q.fill(P('M-17 25v-27q0 -19 17 -19l-7 9v33z'), WOOD); q.fill(ell(-10, 6, 2.2), GOLD, { flat: 1, line: 0.4 }); },
  coins(q) { q.shadow(0, 18, 24, 6); q.fill(P('M-24 18q3 -17 14 -19q9 -13 20 -2q12 5 15 21q-25 7 -49 0z'), GOLD); for (let i = 0; i < 14; i++) q.fill(ell(q.r() * 40 - 20, 19 - q.r() * 18, 4, 2.6), q.r() < 0.8 ? '#ffd766' : '#e8e8f0', { flat: 1, line: 0.5 }); q.fill(poly(-3, -2, 2, -8, 7, -2, 2, 4), '#e2475a', { line: 0.6 }); },
  rug(q) { q.fill(box(-30, -21, 60, 42, 1), '#97303f'); q.mark(box(-26, -17, 52, 34, 1), GOLD, 2.4); q.fill(poly(0, -13, 17, 0, 0, 13, -17, 0), '#2f5d86', { flat: 1, line: 0.7 }); for (let i = -28; i <= 28; i += 5) { q.mark(line(-30, i * 0.72, -34 + 2, i * 0.72), '#e6d6ac', 1.4); } },
  web(q) { for (let i = 0; i < 7; i++) { const a = (i / 6) * 1.571; q.mark(line(-31, -31, -31 + Math.cos(a) * 52, -31 + Math.sin(a) * 52), '#e8ecf5', 1.2, 0.65); } for (const d of [14, 26, 38, 48]) { const p = new Path2D(); for (let i = 0; i < 7; i++) { const a = (i / 6) * 1.571, k = i % 2 ? d * 0.93 : d; p[i ? 'lineTo' : 'moveTo'](-31 + Math.cos(a) * k, -31 + Math.sin(a) * k); } q.mark(p, '#e8ecf5', 1.1, 0.6); } },
  bones(q) { const bone = (x, y, a) => { q.c.save(); q.c.translate(x, y); q.c.rotate(a); q.rod(line(-9, 0, 9, 0), BONE, 4); for (const s of [-10, 10]) for (const t of [-2.4, 2.4]) q.fill(ell(s, t, 2.8), BONE, { flat: 1, line: 0.4 }); q.c.restore(); }; bone(-7, 13, 0.4); bone(9, 9, -0.6); DRAW.skull(q, -3, -4, 0.9); },
  skull(q, x = 0, y = 0, s = 1) { q.fill(P(`M${x - 10 * s} ${y}q0 ${-13 * s} ${10 * s} ${-13 * s}t${10 * s} ${13 * s}q0 ${5 * s} ${-4 * s} ${6 * s}v${5 * s}h${-12 * s}v${-5 * s}q${-4 * s} ${-1 * s} ${-4 * s} ${-6 * s}z`), BONE); q.fill(ell(x - 4 * s, y - 1 * s, 2.8 * s), '#241a20', { flat: 1, line: 0.01 }); q.fill(ell(x + 4 * s, y - 1 * s, 2.8 * s), '#241a20', { flat: 1, line: 0.01 }); },
  skulls(q) { q.shadow(0, 20, 22, 5); DRAW.skull(q, -11, 11, 0.95); DRAW.skull(q, 11, 12, 0.95); DRAW.skull(q, 0, -3, 1); },
  grass(q) { for (let i = 0; i < 12; i++) { const x = q.r() * 48 - 24, y = 22 - q.r() * 20; q.mark(P(`M${x} ${y}q${q.r() * 6 - 3} -9 ${q.r() * 12 - 6} ${-13 - q.r() * 9}`), css(light('#5f9a3c', q.r() * 0.5 - 0.25)), 2.6); } },
  reeds(q) { for (let i = 0; i < 9; i++) { const x = i * 5.4 - 22 + q.r() * 3, h = 26 + q.r() * 18; q.mark(P(`M${x} 24q${q.r() * 4 - 2} ${-h / 2} ${q.r() * 6 - 3} ${-h}`), '#7f8f45', 2.4); if (i % 2) q.fill(box(x - 2.4, 24 - h - 3, 5, 12, 2.5), '#7a4a26', { line: 0.7 }); } },
  rope(q) { for (const k of [17, 12, 7]) q.rod(ell(0, 6, k, k * 0.6), '#c9a86a', 4); },
};

// ---------- Rooms ----------

const FLOORS = {
  slab(q, x, y, base) { const { r } = q; const cut = r(); const bits = cut < 0.55 ? [[0, 0, 64, 64]] : cut < 0.75 ? [[0, 0, 64, 32], [0, 32, 64, 32]] : cut < 0.9 ? [[0, 0, 32, 64], [32, 0, 32, 64]] : [[0, 0, 32, 32], [32, 0, 32, 32], [0, 32, 32, 32], [32, 32, 32, 32]]; for (const [a, b, w, h] of bits) stone(q, a, b, w, h, light(base, r() * 0.18 - 0.09)); if (r() < 0.16) q.mark(line(8 + r() * 20, 6, 20 + r() * 20, 26, 14 + r() * 30, 44), css(light(base, -0.45)), 1.5, 0.7); },
  check(q, x, y, base) { stone(q, 0, 0, 64, 64, light(base, (x + y) % 2 ? 0.2 : -0.18)); },
  mosaic(q, x, y, base) { FLOORS.slab(q, x, y, base); if ((x + y) % 2 === 0) { const c = q.c; c.save(); c.globalAlpha = 0.6; c.fillStyle = q.style === 'ink' ? css(mix('#a5483a', PAPER, 0.5)) : (x % 4 ? '#a5483a' : '#2f6f86'); c.fill(poly(32, 18, 46, 32, 32, 46, 18, 32)); c.restore(); q.mark(poly(32, 18, 46, 32, 32, 46, 18, 32), css(light(base, -0.4)), 1.2, 0.6); } },
  rock(q, x, y, base) { spots(q, base, 5, 12, 0.13); if (q.r() < 0.5) q.mark(P(`M${q.r() * 40} ${q.r() * 50}q10 ${q.r() * 12 - 6} 20 ${q.r() * 14}`), css(light(base, -0.4)), 1.6, 0.6); pebbles(q, base, 2); },
  dirt(q, x, y, base) { spots(q, base, 5, 10, 0.12); pebbles(q, base, 3); },
  grass(q, x, y, base) { spots(q, base, 4, 15, 0.1); for (let i = 0; i < 9; i++) { const a = q.r() * 64, b = q.r() * 60 + 4; q.mark(P(`M${a} ${b}l${q.r() * 5 - 2.5} ${-5 - q.r() * 4}`), css(light(base, q.r() * 0.5 - 0.2)), 1.7, 0.75); } if (q.r() < 0.18) { const [a, b] = [q.r() * 50 + 7, q.r() * 50 + 7]; q.c.fillStyle = q.style === 'ink' ? INK : ['#ffe06a', '#ffffff', '#ff9ac2'][Math.floor(q.r() * 3)]; for (let i = 0; i < 4; i++) q.c.fill(ell(a + Math.cos(i * 1.57) * 2.8, b + Math.sin(i * 1.57) * 2.8, 1.9)); } },
  mud(q, x, y, base) { spots(q, base, 6, 15, 0.16); if (q.r() < 0.25) { q.c.fillStyle = css(light('#4a6b45', -0.1), q.style === 'ink' ? 0.2 : 0.6); q.c.fill(blob(q.r, 32, 32, 14, 8)); } },
  ice(q, x, y, base) { spots(q, base, 3, 18, 0.14); for (let i = 0; i < 3; i++) { const a = q.r() * 50, b = q.r() * 50; q.mark(line(a, b, a + 10 + q.r() * 12, b - 8 - q.r() * 8), '#ffffff', 1.8, 0.65); } if (q.r() < 0.2) q.mark(line(4, 30, 22, 36, 30, 52, 60, 58), css(light(base, -0.4)), 1.3, 0.6); },
  sand(q, x, y, base) { spots(q, base, 3, 18, 0.08); for (let i = 0; i < 3; i++) { const b = 10 + i * 20 + q.r() * 8; q.mark(P(`M${q.r() * 14} ${b}q12 -6 24 0t24 -1`), css(light(base, -0.3)), 1.4, 0.5); } },
  plank(q, x, y, base) { for (let i = 0; i < 4; i++) { const col = light(base, q.r() * 0.2 - 0.1); q.c.fillStyle = q.style === 'ink' ? css(mix(col, PAPER, 0.75)) : css(col); q.c.fillRect(0, i * 16, 64, 16); q.mark(line(0, i * 16, 64, i * 16), css(light(base, -0.6)), 1.5, 0.75); const cut = 8 + ((x * 23 + i * 37 + y * 11) % 48); if ((x + i) % 2) { q.mark(line(cut, i * 16, cut, i * 16 + 16), css(light(base, -0.6)), 1.5, 0.75); } q.mark(P(`M${q.r() * 20} ${i * 16 + 8}q14 ${q.r() * 6 - 3} 30 0`), css(light(base, -0.4)), 1, 0.4); } },
  glass(q, x, y, base) { stone(q, 0, 0, 64, 64, light(base, q.r() * 0.2 - 0.1)); for (let i = 0; i < 4; i++) { q.c.fillStyle = q.style === 'ink' ? INK : `rgb(255 240 255 / ${0.4 + q.r() * 0.5})`; q.c.fill(ell(q.r() * 64, q.r() * 64, 0.7 + q.r() * 1.3)); } },
};
function stone(q, x, y, w, h, col) {
  const { c, style } = q;
  if (style === 'ink') { q.mark(box(x + 1, y + 1, w - 2, h - 2, 2), INK, 0.8, 0.28); return; }
  c.fillStyle = css(light(col, -0.5)); c.fillRect(x, y, w, h);
  c.fillStyle = css(col); c.fill(box(x + 1, y + 1, w - 2.4, h - 2.4, 3));
  c.save(); c.clip(box(x + 1, y + 1, w - 2.4, h - 2.4, 3));
  if (style === 'painted') { for (let i = 0; i < 6; i++) { c.fillStyle = css(light(col, q.r() - 0.5), 0.13); c.fill(blob(q.r, x + q.r() * w, y + q.r() * h, 14, 8, 0.4)); } }
  c.strokeStyle = css(light(col, 0.4), 0.6); c.lineWidth = 2.6; c.stroke(line(x + 1, y + h, x + 1, y + 1.4, x + w, y + 1.4));
  c.strokeStyle = css(light(col, -0.4), 0.5); c.stroke(line(x + w - 1.8, y, x + w - 1.8, y + h - 1.8, x, y + h - 1.8));
  c.restore();
}
function spots(q, base, n, size, k) { for (let i = 0; i < n; i++) { q.c.fillStyle = css(light(base, (q.r() - 0.5) * 2 * k), q.style === 'ink' ? 0.12 : q.style === 'painted' ? 0.5 : 0.75); q.c.fill(blob(q.r, q.r() * 64, q.r() * 64, size * (0.5 + q.r()), size * (0.3 + q.r() * 0.6), 0.3)); } }
function pebbles(q, base, n) { for (let i = 0; i < n; i++) if (q.r() < 0.6) { const [x, y, s] = [q.r() * 58 + 3, q.r() * 58 + 3, 1.6 + q.r() * 2.6]; if (q.style !== 'ink') { q.c.fillStyle = css(light(base, -0.45)); q.c.fill(ell(x + 0.8, y + 1, s, s * 0.8)); q.c.fillStyle = css(light(base, 0.25)); q.c.fill(ell(x, y, s, s * 0.8)); } else q.mark(ell(x, y, s, s * 0.8), INK, 0.9, 0.5); } }

// Draws one room with its walls and furniture. The picture starts one square
// up and to the left of the room, because walls stand outside the floor.
export function paintRoom(c, room, props, style) {
  const look = PLACES[room.place].look;
  const r = chance(room.id);
  const q = pen(c, style, r);
  const h = room.rows.length, w = room.rows[0].length;
  const t = (x, y) => room.rows[y]?.[x] ?? '.';
  const solid = (x, y) => t(x, y) !== '.' && t(x, y) !== undefined;
  const ink = style === 'ink';
  const each = (fn) => { for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) { c.save(); c.translate((x + 1) * T, (y + 1) * T); fn(x, y); c.restore(); } };
  const wallAt = (x, y) => !solid(x, y) && [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => solid(x + dx, y + dy)));
  const edge = (x, y) => [[0, -1, 0, 0, 64, 0], [0, 1, 0, 64, 64, 64], [-1, 0, 0, 0, 0, 64], [1, 0, 64, 0, 64, 64]].filter(([dx, dy]) => solid(x, y) && !solid(x + dx, y + dy));

  // Walls, before the floor covers their inner edge.
  if (ink) each((x, y) => { if (wallAt(x, y)) inkEdge(q, look, (dx, dy) => solid(x + dx, y + dy)); });
  else if (look.wall !== 'void' && look.wall !== 'trees') {
    each((x, y) => { if (wallAt(x, y)) { c.fillStyle = css(light(look.stone, -0.35)); c.fillRect(-0.5, -0.5, 65, 65); } });
    each((x, y) => {
      if (!wallAt(x, y)) return;
      for (let i = 0; i < 4; i++) { c.fillStyle = css(light(look.stone, r() * 0.24 - 0.42), 0.8); c.fill(look.wall === 'rock' ? blob(r, r() * 64, r() * 64, 13, 10) : box((i % 2) * 32 + 2, Math.floor(i / 2) * 32 + 2, 28, 28, 4)); }
    });
    // The stone fades into the dark, so rooms never end in a hard edge.
    c.save(); c.globalCompositeOperation = 'destination-out';
    each((x, y) => {
      if (!wallAt(x, y)) return;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        if (wallAt(x + dx, y + dy) && x + dx >= -1 && y + dy >= -1 && x + dx <= w && y + dy <= h) continue;
        if (solid(x + dx, y + dy)) continue;
        const [a, b] = [dx < 0 ? 0 : 64, dy < 0 ? 0 : 64];
        const g = dx ? c.createLinearGradient(a, 0, a - dx * 46, 0) : c.createLinearGradient(0, b, 0, b - dy * 46);
        g.addColorStop(0, 'rgb(0 0 0 / 1)'); g.addColorStop(1, 'rgb(0 0 0 / 0)');
        c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      }
    });
    c.restore();
  }

  // Floor.
  each((x, y) => { if (solid(x, y)) { c.fillStyle = ink ? css(mix(look.color, '#f6eccb', 0.8)) : css(rgb(look.color)); c.fillRect(-0.5, -0.5, 65, 65); } });
  each((x, y) => { if (solid(x, y) && t(x, y) !== '~') { c.save(); c.beginPath(); c.rect(0, 0, 64, 64); c.clip(); FLOORS[look.floor](q, room.x + x, room.y + y, look.color); if (t(x, y) === ':') { c.restore(); c.save(); c.translate(32, 32); q.fill(blob(r, -10, 4, 9, 7), look.stone); q.fill(blob(r, 12, 10, 8, 6), look.stone); q.fill(blob(r, 6, -14, 6, 5), look.stone); } c.restore(); } });

  // Water, lava or a drop into nothing.
  const pool = (x, y) => t(x, y) === '~';
  const wet = new Path2D();
  each((x, y) => { if (pool(x, y)) { const m = c.getTransform(), o = [(x + 1) * T, (y + 1) * T]; void m; const g = (dx, dy) => (pool(x + dx, y + dy) ? 0 : 7); const [l, u, rr, d] = [g(-1, 0), g(0, -1), g(1, 0), g(0, 1)]; wet.roundRect(o[0] + l, o[1] + u, 64 - l - rr, 64 - u - d, [l && u ? 18 : 0, rr && u ? 18 : 0, rr && d ? 18 : 0, l && d ? 18 : 0]); } });
  c.save();
  if (ink) { q.mark(wet, INK, 4); c.fillStyle = css(mix(look.pool, PAPER, 0.55)); c.fill(wet); } else {
    c.strokeStyle = css(light(look.color, -0.45)); c.lineWidth = 9; c.stroke(wet);
    c.fillStyle = look.pool; c.fill(wet);
  }
  c.clip(wet);
  each((x, y) => {
    if (!pool(x, y)) return;
    if (look.chasm) { for (let i = 0; i < 7; i++) { c.fillStyle = `rgb(255 255 255 / ${0.3 + r() * 0.7})`; c.fill(ell(r() * 64, r() * 64, 0.6 + r() * 1.4)); } return; }
    if (look.molten) { for (let i = 0; i < 3; i++) { c.fillStyle = ink ? 'rgb(56 38 26 / 0.3)' : css(light('#8a2410', -0.2), 0.8); c.fill(blob(r, r() * 64, r() * 64, 13, 8, 0.4)); } q.glow(32, 32, 50, '#ffb03a', 0.35); return; }
    for (let i = 0; i < 4; i++) { const [a, b] = [r() * 44, r() * 60]; q.mark(P(`M${a} ${b}q5 -5 10 0t10 0`), css(light(look.pool, 0.55)), 1.9, 0.7); }
    if (style === 'painted') q.glow(r() * 64, r() * 64, 26, look.pool, 0.35);
  });
  c.restore();

  // The front of the walls, and the shadow they throw.
  if (!ink) {
    each((x, y) => { for (const [dx, dy] of edge(x, y)) { const g = dy ? c.createLinearGradient(0, dy < 0 ? 0 : 64, 0, dy < 0 ? 24 : 54) : c.createLinearGradient(dx < 0 ? 0 : 64, 0, dx < 0 ? 16 : 52, 0); if (look.wall === 'void') continue; g.addColorStop(0, 'rgb(10 4 24 / 0.55)'); g.addColorStop(1, 'rgb(10 4 24 / 0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); } });
    each((x, y) => { if (!solid(x, y) && solid(x, y + 1)) wallFront(q, look); if (look.wall === 'void' && solid(x, y) && !solid(x, y + 1)) { c.translate(0, 64); for (let i = 0; i < 4; i++) { c.fillStyle = css(light(look.stone, 0.3 - i * 0.2), 1 - i * 0.2); c.fillRect(i * 2, i * 6, 64 - i * 4, 7); } } });
    const rim = new Path2D();
    each((x, y) => { for (const [, , a, b, d, e] of edge(x, y)) { const [ox, oy] = [(x + 1) * T, (y + 1) * T]; rim.moveTo(ox + a, oy + b); rim.lineTo(ox + d, oy + e); } });
    c.lineCap = 'round';
    if (look.wall === 'void') { c.strokeStyle = '#ff9df2'; c.lineWidth = 3; c.stroke(rim); } else if (look.wall !== 'trees') { c.strokeStyle = style === 'painted' ? css(light(look.stone, -0.75), 0.8) : OUTLINE; c.lineWidth = style === 'painted' ? 2.4 : style === 'pixel' ? 5 : 3.6; c.stroke(rim); }
    if (look.wall === 'rock') each((x, y) => { for (const [dx, dy] of edge(x, y)) if (dy >= 0) for (let i = 0; i < 3; i++) { const k = 10 + i * 22 + r() * 6; q.fill(dy ? blob(r, k, 65, 11, 6) : blob(r, dx < 0 ? -1 : 65, k, 6, 11), light(look.stone, -0.12), { flat: 1, line: 0.8 }); } });
  } else {
    // Ink walls are double lines drawn by an unsteady hand.
    each((x, y) => { for (const [dx, dy, a, b, d, e] of edge(x, y)) { const j = () => r() * 2.4 - 1.2; q.mark(P(`M${a + j()} ${b + j()}Q${(a + d) / 2 + j() * 1.6} ${(b + e) / 2 + j() * 1.6} ${d + j()} ${e + j()}`), INK, 4); q.mark(line(a + dx * 5 + j(), b + dy * 5 + j(), d + dx * 5 + j(), e + dy * 5 + j()), INK, 1.2, 0.8); } });
  }

  // Trees stand around open places instead of walls.
  if (look.wall === 'trees' && !ink) each((x, y) => { if (!wallAt(x, y)) return; for (const [a, b] of [[14, 12], [46, 20], [28, 42]]) { c.save(); c.translate(a + r() * 10 - 5, b + r() * 10 - 5); q.fill(leafy(r, 25, 22), light(look.stone, r() * 0.34 - 0.24), { line: 0.9 }); for (let i = 0; i < 5; i++) q.mark(P(`M${r() * 24 - 14} ${r() * 20 - 14}q3 -4 6 0`), css(light(look.stone, 0.4)), 1.6, 0.5); c.restore(); } });

  for (const p of [...props].sort((a, b) => a.y - b.y)) {
    c.save();
    c.translate((p.x - room.x + 1.5) * T, (p.y - room.y + 1.5) * T);
    paintProp(c, p, style);
    c.restore();
  }
}
export function paintProp(c, p, style) { DRAW[p.k]?.(pen(c, style, chance(p.id)), p.used); }

function wallFront(q, look) {
  const { c, r } = q;
  const top = 24;
  c.save();
  c.beginPath(); c.rect(0, top, 64, 40); c.clip();
  if (look.wall === 'trees' || look.wall === 'void') { c.restore(); return; }
  c.fillStyle = css(light(look.stone, -0.3)); c.fillRect(0, top, 64, 40);
  if (look.wall === 'brick') for (let row = 0; row < 3; row++) for (let i = -1; i < 3; i++) { const x = i * 26 + (row % 2) * 13; c.fillStyle = css(light(look.stone, 0.06 + r() * 0.2)); c.fill(box(x + 1, top + 1 + row * 13.4, 24, 11.6, 2)); c.fillStyle = css(light(look.stone, 0.42), 0.5); c.fillRect(x + 2, top + 2 + row * 13.4, 22, 1.8); }
  if (look.wall === 'wood') for (let i = 0; i < 4; i++) { c.fillStyle = css(light(look.stone, 0.05 + r() * 0.2)); c.fillRect(i * 16 + 1, top, 14, 40); c.fillStyle = css(light(look.stone, 0.4), 0.4); c.fillRect(i * 16 + 1, top, 2, 40); }
  if (look.wall === 'rock') for (let i = 0; i < 5; i++) { c.save(); c.translate(i * 15 + r() * 6, top + 18 + r() * 14); q.fill(blob(r, 0, 0, 14, 16, 0.25), light(look.stone, r() * 0.24), { line: 0.6 }); c.restore(); }
  c.fillStyle = css(light(look.stone, 0.35)); c.fillRect(0, top, 64, 4);
  const g = c.createLinearGradient(0, top, 0, 64); g.addColorStop(0, 'rgb(10 4 24 / 0)'); g.addColorStop(1, 'rgb(10 4 24 / 0.4)'); c.fillStyle = g; c.fillRect(0, top, 64, 40);
  c.restore();
  q.mark(line(0, top, 64, top), q.style === 'painted' ? css(light(look.stone, -0.7)) : OUTLINE, q.style === 'painted' ? 1.6 : 2.6);
}

// Hatching for stone, and little trees and hills for places under the sky.
function inkEdge(q, look, near) {
  const { r } = q;
  const dist = (x, y) => { let d = 99; for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) if (near(dx, dy)) d = Math.min(d, Math.hypot(Math.max(dx * T - x, 0, x - dx * T - T), Math.max(dy * T - y, 0, y - dy * T - T))); return d; };
  if (look.wall === 'trees') { for (const [a, b] of [[14, 16], [44, 24], [26, 48]]) { const [x, y] = [a + r() * 8, b + r() * 8]; q.mark(P(`M${x} ${y + 12}v-7M${x - 9} ${y + 5}q-3 -8 4 -10q1 -8 7 -6q7 -1 6 7q5 4 -1 9q-8 4 -16 0`), INK, 1.5, 0.85); } return; }
  if (look.wall === 'void') { for (let i = 0; i < 3; i++) { const [x, y] = [r() * 64, r() * 64]; q.mark(P(`M${x - 4} ${y}h8M${x} ${y - 4}v8`), INK, 1, 0.6); } return; }
  for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
    const [x, y] = [gx * 16 + 8, gy * 16 + 8];
    if (dist(x, y) > 34 + r() * 8) continue;
    const a = r() * 3.14, [ux, uy] = [Math.cos(a) * 9, Math.sin(a) * 9], [vx, vy] = [-uy / 9 * 4.6, ux / 9 * 4.6];
    for (let i = -1; i <= 1; i++) q.mark(line(x - ux + vx * i, y - uy + vy * i, x + ux + vx * i + r() * 2, y + uy + vy * i + r() * 2), INK, 1.15, 0.72);
  }
}

// ---------- Doors ----------

export function paintDoor(c, d, place, style, { unknown = false } = {}) {
  const look = PLACES[place].look;
  const q = pen(c, style, chance(d.id));
  const flat = d.dir === 'n' || d.dir === 's';
  // The floor continues through the doorway.
  c.fillStyle = style === 'ink' ? css(mix(look.color, '#f6eccb', 0.8)) : css(light(look.color, -0.2));
  if (flat) c.fillRect(-24, -33, 48, 66); else c.fillRect(-33, -24, 66, 48);
  c.save(); if (flat) c.beginPath(), c.rect(-24, -32, 48, 64); else c.beginPath(), c.rect(-32, -24, 64, 48); c.clip(); c.translate(-32, -32); FLOORS[look.floor](q, d.x, d.y, light(look.color, -0.12)); c.restore();
  if (look.open) {
    if (d.state !== 'open') { q.fill(blob(q.r, 0, 0, 22, 22, 0.2), '#3d4a35'); q.fill(blob(q.r, -8, 6, 14, 12, 0.2), '#58704a'); q.mark(P('M-14 -8q14 -10 28 2M-12 8q12 8 26 -2'), '#2b2016', 3); }
  } else {
    const post = light(look.stone, 0.22);
    if (flat) { q.fill(box(-31, -14, 9, 28, 2), post); q.fill(box(22, -14, 9, 28, 2), post); } else { q.fill(box(-14, -31, 28, 9, 2), post); q.fill(box(-14, 22, 28, 9, 2), post); }
    if (d.state === 'open') { if (flat) q.fill(box(-23, -22, 7, 24, 1), WOOD); else q.fill(box(-22, -23, 24, 7, 1), WOOD); } else if (flat) {
      q.fill(box(-22, -12, 44, 24, 3), WOOD); for (const x of [-11, 0, 11]) q.mark(line(x, -10, x, 10), '#4e2f16', 1.6, 0.8); q.fill(box(-21, -7, 42, 4, 1), IRON, { line: 0.6 }); q.fill(box(-21, 4, 42, 4, 1), IRON, { line: 0.6 }); q.fill(ell(15, 0, 3.4), GOLD, { line: 0.7 });
    } else {
      q.fill(box(-9, -22, 18, 44, 3), WOOD); q.mark(line(0, -20, 0, 20), '#4e2f16', 1.6, 0.8); q.fill(box(-8, -15, 16, 4, 1), IRON, { line: 0.6 }); q.fill(box(-8, 11, 16, 4, 1), IRON, { line: 0.6 }); q.fill(ell(4, 0, 3.4), GOLD, { line: 0.7 });
    }
  }
  if (d.state === 'locked') { q.mark(P('M-5 -2v-5q0 -6 5 -6t5 6v5'), '#e8ecf5', 3.4); q.fill(box(-8, -3, 16, 13, 2), GOLD); q.fill(ell(0, 3, 2.2), '#2a1a14', { flat: 1, line: 0.01 }); }
  if (unknown) { q.fill(ell(0, 0, 13), '#ffc233', { line: 1 }); c.fillStyle = '#221a08'; c.font = '800 20px "Alegreya Sans", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, 1.5); }
}
export function paintTrap(c, t, style) {
  const q = pen(c, style, chance(t.name));
  c.globalAlpha = t.done ? 0.4 : 1;
  q.fill(box(-24, -24, 48, 48, 3), t.done ? '#6a6570' : '#8a3340', { flat: 1 });
  for (const [x, y] of [[-14, -6], [2, -6], [18, -6], [-6, 12], [10, 12]]) q.fill(poly(x - 6, y + 5, x, y - 13, x + 5, y + 5), '#d5dae4');
}

// ---------- Tokens ----------

const shapes = new Map();
const iconShape = (name) => { if (!shapes.has(name)) shapes.set(name, new Path2D(iconPath(name))); return shapes.get(name); };
// A figure on a colored base. Heroes stand on a round one, enemies on a jagged one.
export function paintToken(c, u, style) {
  const q = pen(c, style, chance(u.id));
  const foe = u.kind === 'foe';
  const main = tone(u.hue, foe ? 0.62 : 0.74, foe ? 0.15 : 0.13);
  const pale = tone(u.hue, foe ? 0.82 : 0.9, foe ? 0.1 : 0.07);
  q.shadow(0, 21, 25, 9);
  if (foe) { const p = new Path2D(); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, k = i % 2 ? 1 : 0.8; p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 27 * k, 17 + Math.sin(a) * 11 * k); } p.closePath(); q.fill(p, light(main, -0.35)); } else { q.fill(ell(0, 18, 25, 10), light(main, -0.2)); q.fill(ell(0, 15, 25, 10), main); }
  const p = new Path2D();
  p.addPath(iconShape(u.pic), new DOMMatrix().translate(-25, -33).scale(50 / 512));
  c.lineJoin = 'round';
  c.strokeStyle = style === 'ink' ? css(rgb('#fbf3d8')) : style === 'painted' ? css(light(main, -0.85)) : OUTLINE;
  c.lineWidth = style === 'ink' ? 7 : style === 'painted' ? 5 : 7;
  c.stroke(p);
  c.fillStyle = c.strokeStyle; c.fill(p);
  if (style === 'ink') { c.fillStyle = css(light(tone(u.hue, 0.4, 0.12), -0.1)); c.fill(p); return; }
  const g = c.createLinearGradient(-14, -32, 14, 18);
  if (style === 'painted') { g.addColorStop(0, css(light(pale, 0.5))); g.addColorStop(0.5, css(pale)); g.addColorStop(1, css(light(main, -0.2))); } else { g.addColorStop(0, css(light(pale, 0.35))); g.addColorStop(0.55, css(light(pale, 0.35))); g.addColorStop(0.551, css(pale)); g.addColorStop(0.8, css(pale)); g.addColorStop(0.801, css(main)); }
  c.fillStyle = g; c.fill(p);
}

// ---------- Making pictures ----------

// Turns a smooth drawing into clean pixel art: hard edges and few colors.
function pixelate(canvas) {
  const c = canvas.getContext('2d');
  const img = c.getImageData(0, 0, canvas.width, canvas.height), d = img.data;
  const step = 28;
  for (let i = 0, n = 0; i < d.length; i += 4, n++) {
    if (d[i + 3] < 110) { d[i + 3] = 0; continue; }
    const x = n % canvas.width, y = Math.floor(n / canvas.width);
    const dither = ((x + y) % 2 ? 0.16 : -0.16) * step;
    for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, Math.round((d[i + k] + dither) / step) * step);
    d[i + 3] = d[i + 3] < 215 ? 150 : 255;
  }
  c.putImageData(img, 0, 0);
}
export function picture(w, h, style, draw, scale = 1) {
  const canvas = document.createElement('canvas');
  const res = PENS[style].res * scale;
  canvas.width = Math.max(1, Math.round((w * res) / T)); canvas.height = Math.max(1, Math.round((h * res) / T));
  const c = canvas.getContext('2d', style === 'pixel' ? { willReadFrequently: true } : undefined);
  c.scale(res / T, res / T);
  draw(c);
  if (style === 'pixel') pixelate(canvas);
  return canvas;
}
export const roomPicture = (room, props, style, scale) => picture((room.rows[0].length + 2) * T, (room.rows.length + 2) * T, style, (c) => paintRoom(c, room, props, style), scale);
export const tokenPicture = (u, style) => picture(T, T + 16, style, (c) => { c.translate(32, 40); paintToken(c, u, style); }, style === 'pixel' ? 1.34 : 1.4);
// Shared with the world map, which draws with the same pens.
export { pen, mix, light, css, P, box, ell, poly, line, blob, leafy, DRAW, INK, PAPER, pixelate };
