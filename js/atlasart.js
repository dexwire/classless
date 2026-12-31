// Draws a world map. The ground is worked out dot by dot so that coasts and
// borders curve; everything standing on it is drawn with the pens from art.js.
import { picture, chance, tone, pen, mix, light, css, P, box, ell, poly, line, blob, leafy, DRAW, INK, PAPER, pixelate, T } from './art.js';
import { iconPath } from './icons.js';
import { PLACES } from './places.js';

// ---------- The ground ----------

const COLORS = {
  painted: { '~': [38, 92, 122], '.': [116, 148, 70], f: [70, 112, 58], h: [140, 146, 84], m: [128, 120, 108], a: [178, 164, 84], d: [216, 182, 116], s: [92, 108, 72], n: [224, 234, 240], l: [70, 54, 56], shore: [92, 162, 170], sand: [220, 200, 150], edge: [44, 40, 34] },
  anime: { '~': [48, 128, 214], '.': [120, 206, 92], f: [68, 168, 90], h: [164, 206, 96], m: [166, 158, 176], a: [240, 210, 96], d: [252, 214, 132], s: [110, 146, 96], n: [242, 248, 255], l: [92, 62, 84], shore: [112, 212, 244], sand: [255, 236, 180], edge: [27, 18, 48] },
  ink: { '~': [212, 200, 164], '.': [236, 220, 180], f: [222, 214, 168], h: [232, 212, 168], m: [226, 206, 170], a: [238, 218, 158], d: [242, 222, 170], s: [214, 210, 172], n: [242, 234, 212], l: [212, 186, 156], shore: [212, 200, 164], sand: [236, 220, 180], edge: [56, 38, 26] },
};
COLORS.pixel = COLORS.anime;

const SIDE = 512;
function cloud(seed) {
  const r = chance(seed), base = Array.from({ length: 64 * 64 }, r), out = new Float32Array(SIDE * SIDE), soft = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    const i = x >> 3, j = y >> 3, u = soft((x & 7) / 8), v = soft((y & 7) / 8), at = (a, b) => base[(b & 63) * 64 + (a & 63)];
    out[y * SIDE + x] = (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v - 0.5;
  }
  return (x, y) => out[(Math.floor(y * 2) & 511) * SIDE + (Math.floor(x * 2) & 511)];
}
const [rough, wide, grain] = ['rough', 'wide', 'grain'].map(cloud);

function ground(c, m, style, S, x0, y0, x1, y1) {
  const W = x1 - x0, H = y1 - y0;
  if (W <= 0 || H <= 0) return;
  const img = c.createImageData(W, H), d = img.data, pal = COLORS[style], ink = style === 'ink', flat = style === 'anime' || style === 'pixel', lineW = (style === 'painted' ? 0.9 : style === 'pixel' ? 0.75 : 1.5) / S;
  const land = (x, y) => m.land[Math.max(0, Math.min(m.h - 1, y))][Math.max(0, Math.min(m.w - 1, x))];
  for (let py = 0, i = 0; py < H; py++) for (let px = 0; px < W; px++, i += 4) {
    const u = (px + x0 + 0.5) / S, v = (py + y0 + 0.5) / S;
    const bend = rough(u * 11, v * 11), slow = wide(u * 3.1 + v * 1.3, v * 3.1 - u * 1.3) * 0.7 + bend * 0.3, dot = grain((px + x0) * 1.7, (py + y0) * 1.7);
    const a = u - 0.5 + slow * 0.36 + bend * 0.12, b = v - 0.5 + wide(u * 4.5 + 50, v * 4.5 + 70) * 0.36, x = Math.floor(a), y = Math.floor(b), fx = a - x, fy = b - y;
    const t0 = land(x, y), same = t0 === land(x + 1, y) && t0 === land(x, y + 1) && t0 === land(x + 1, y + 1);
    const four = same ? [[t0, 1]] : [[land(x, y), (1 - fx) * (1 - fy)], [land(x + 1, y), fx * (1 - fy)], [land(x, y + 1), (1 - fx) * fy], [land(x + 1, y + 1), fx * fy]];
    let dry = bend * 0.12, R = 0, G = 0, B = 0, sum = 0, most = 0, top = '.';
    for (const [t, k] of four) {
      if (t === '~') continue;
      dry += k;
      const w = k + 0.0001 + (rough(u * 2.6 + t.charCodeAt(0) * 9, v * 2.6) * 1.5 + rough(u * 8 + t.charCodeAt(0) * 5, v * 8) * 0.35) * k;
      if (w > most) { most = w; top = t; }
      if (!flat) { const q = w ** 3, col = pal[t]; R += col[0] * q; G += col[1] * q; B += col[2] * q; sum += q; }
    }
    let r, g, bl;
    if (dry > 0.5) {
      if (flat || !sum) [r, g, bl] = pal[top]; else { r = R / sum; g = G / sum; bl = B / sum; }
      if (!ink && dry < 0.6) { const k = flat ? 1 : (0.6 - dry) * 10; r += (pal.sand[0] - r) * k; g += (pal.sand[1] - g) * k; bl += (pal.sand[2] - bl) * k; }
      const shade = flat ? (rough(u * 5 + 9, v * 5) > 0.1 ? 0.94 : 1) : 1 + (slow * 0.22 + bend * 0.14 + dot * 0.1) * (ink ? 0.35 : 1);
      r *= shade; g *= shade; bl *= shade;
    } else {
      [r, g, bl] = pal['~'];
      if (ink) {
        // Rings of fine lines along every coast, like an old sea chart.
        for (const [at, k] of [[0.4, 0.5], [0.28, 0.36], [0.16, 0.22]]) if (Math.abs(dry - at) < 0.7 / S) { r += (56 - r) * k; g += (38 - g) * k; bl += (26 - bl) * k; }
      } else {
        const near = Math.max(0, (dry - (flat ? 0.18 : 0)) * (flat ? 9 : 2)), k = flat ? (near > 0 ? 1 : 0) : Math.min(1, near);
        r += (pal.shore[0] - r) * k; g += (pal.shore[1] - g) * k; bl += (pal.shore[2] - bl) * k;
        if (!flat) { const w = 1 + slow * 0.3 + Math.sin(v * 26 + slow * 24 + u * 3) * 0.025; r *= w; g *= w; bl *= w; } else if (!k && rough(u * 3, v * 14) > 0.33) { r += 22; g += 22; bl += 18; }
      }
    }
    if (Math.abs(dry - 0.5) < lineW) { const k = style === 'painted' ? 0.6 : 0.92; r += (pal.edge[0] - r) * k; g += (pal.edge[1] - g) * k; bl += (pal.edge[2] - bl) * k; }
    if (ink) { const k = 1 + dot * 0.05 + wide(u * 2, v * 2) * 0.1; r *= k; g *= k; bl *= k; }
    d[i] = r; d[i + 1] = g; d[i + 2] = bl; d[i + 3] = 255;
  }
  c.putImageData(img, x0, y0);
}

// ---------- Things that stand on the land ----------

const house = (q, x, y, w, h, roof = '#b5523a', wall = '#e2cfa4') => {
  q.fill(box(x - w / 2, y - h, w, h, 0.6), wall, { line: 0.7, flat: q.style === 'ink' });
  q.fill(poly(x - w / 2 - 2.5, y - h + 1, x, y - h - w * 0.62, x + w / 2 + 2.5, y - h + 1), roof, { line: 0.8 });
  q.fill(box(x - 1.7, y - h * 0.62, 3.4, h * 0.62, 0.4), '#4a2f20', { flat: 1, line: 0.3 });
};
const turret = (q, x, y, w, h, col = '#b4b2c0', roof = null) => {
  q.fill(box(x - w / 2, y - h, w, h, 0.5), col, { line: 0.8 });
  if (roof) q.fill(poly(x - w / 2 - 2.5, y - h + 1, x, y - h - w * 1.25, x + w / 2 + 2.5, y - h + 1), roof, { line: 0.8 });
  else { const n = 3, k = w / (n * 2 - 1); for (let i = 0; i < n; i++) q.fill(box(x - w / 2 - 1 + i * k * 2.15, y - h - 4, k + 0.8, 5, 0.3), col, { line: 0.6, flat: 1 }); }
  q.fill(box(x - 1.3, y - h * 0.66, 2.6, 5, 1), '#2b2138', { flat: 1, line: 0.2 });
};
const flag = (q, x, y, col = '#d83b3b') => { q.mark(line(x, y, x, y - 13), '#4a3526', 1.8); q.fill(P(`M${x} ${y - 13}l10 3.2l-10 3.6z`), col, { flat: 1, line: 0.5 }); };
const PLACED = {
  city(q) { q.shadow(0, 23, 31, 7); turret(q, -21, 12, 9, 24); turret(q, 21, 12, 9, 24); house(q, -9, 8, 13, 10, '#c05a40'); house(q, 9, 8, 13, 10, '#a94a52'); turret(q, 0, 10, 12, 31, '#cbc8d6', '#3f74b0'); house(q, -13, 19, 13, 9, '#a94a52'); house(q, 13, 19, 13, 9, '#c05a40'); q.fill(box(-29, 12, 58, 12, 1), '#a7a4b4'); for (let i = 0; i < 6; i++) q.fill(box(-29 + i * 10.4, 8.5, 6, 5, 0.4), '#a7a4b4', { flat: 1, line: 0.6 }); q.fill(P('M-6 24v-7q0 -6 6 -6t6 6v7z'), '#38283a', { flat: 1, line: 0.8 }); flag(q, 0, -34); },
  town(q) { q.shadow(0, 22, 27, 6); house(q, -15, 9, 14, 10, '#a94a52'); house(q, 14, 8, 14, 10, '#b5523a'); turret(q, 0, 8, 9, 21, '#d9cfb8', '#7a4a8a'); house(q, -8, 22, 16, 11); house(q, 13, 22, 15, 11, '#8a6a3a'); },
  village(q) { q.shadow(0, 21, 23, 5); house(q, 2, 7, 13, 9, '#c79a4a'); house(q, -13, 19, 15, 10, '#b0803c'); house(q, 12, 21, 15, 10, '#c79a4a'); },
  port(q) { q.shadow(0, 21, 24, 5); house(q, -16, 11, 14, 11, '#3f74b0'); house(q, 0, 9, 14, 12, '#b5523a'); q.fill(box(-24, 13, 48, 4, 0.5), '#8a6236', { line: 0.7 }); for (const x of [-20, -6, 8, 20]) q.fill(box(x - 1.3, 15, 2.6, 9, 0.4), '#6d4324', { flat: 1, line: 0.5 }); q.fill(P('M8 7h22q-2 9 -11 9t-11 -9z'), '#7b5030', { line: 0.8 }); q.mark(line(19, 7, 19, -20), '#5b3d24', 2.2); q.fill(P('M20 -18q12 9 9 21h-9z'), '#f2ead6', { line: 0.7 }); q.fill(P('M18 -14q-9 8 -8 17h8z'), '#e6dcc4', { line: 0.7 }); },
  castle(q) { q.shadow(0, 23, 29, 7); turret(q, -10, 6, 10, 26, '#9d9aac', '#7a3b52'); turret(q, 11, 6, 10, 30, '#9d9aac', '#7a3b52'); q.fill(box(-22, 0, 44, 24, 1), '#b4b2c0'); for (let i = 0; i < 5; i++) q.fill(box(-22 + i * 9.4, -4, 5.6, 5, 0.4), '#b4b2c0', { flat: 1, line: 0.6 }); turret(q, -23, 24, 11, 34, '#c4c1d0', '#7a3b52'); turret(q, 23, 24, 11, 34, '#c4c1d0', '#7a3b52'); q.fill(P('M-6 24v-9q0 -7 6 -7t6 7v9z'), '#2b2138', { flat: 1, line: 0.8 }); flag(q, 11, -36, '#f0b93a'); },
  tower(q) { q.shadow(1, 23, 15, 5); q.fill(blob(q.r, 0, 20, 18, 7), '#8b8580'); q.fill(poly(-8, 20, -6, -16, 6, -16, 8, 20), '#b4b2c0'); q.fill(box(-9.5, -24, 19, 9, 1), '#c4c1d0'); q.fill(poly(-12, -23, 0, -43, 12, -23), '#5a4a9a'); q.fill(ell(0, -8, 2.2, 3.4), '#ffe37a', { line: 0.6 }); q.fill(ell(1, 6, 2, 3), '#ffe37a', { line: 0.6 }); q.fill(P('M-4 20v-6q0 -4 4 -4t4 4v6z'), '#2b2138', { flat: 1, line: 0.6 }); },
  temple(q) { q.shadow(0, 23, 28, 6); q.fill(box(-27, 17, 54, 7, 0.6), '#cfc7b0'); q.fill(box(-23, 11, 46, 7, 0.6), '#ddd6c0'); q.fill(box(-17, -8, 34, 20, 0), '#4a3a4a', { flat: 1 }); for (const x of [-18, -7, 4, 15]) q.fill(box(x - 1, -8, 6, 20, 1), '#ece6d4', { line: 0.7 }); q.fill(poly(-26, -7, 0, -25, 26, -7), '#d9b45a'); q.fill(ell(0, -13, 3.6), '#c94a4a', { line: 0.7 }); },
  ruins(q) { q.shadow(0, 22, 26, 6); q.fill(P('M-25 23v-28l6 4l4 -9l5 8v25z'), '#a7a295'); q.fill(P('M5 23v-22q8 -13 18 -3v25h-6v-17q-3 -6 -7 0v17z'), '#b7b2a4'); q.fill(box(-10, 15, 13, 8, 1), '#8f8a7e'); q.fill(blob(q.r, 0, 22, 6, 4), '#8f8a7e'); q.mark(P('M-22 6q5 5 9 1M10 -2q4 -5 9 0'), '#4f8f3e', 2.6, 0.9); },
  cave(q) { q.shadow(0, 22, 27, 6); q.fill(P('M-28 23q-1 -21 10 -27q8 -15 21 -11q14 1 17 17q9 6 8 21z'), '#8b8177'); q.fill(P('M-13 23q-1 -21 13 -21t13 21z'), '#1d1522', { flat: 1 }); q.fill(poly(-7, 4, -4, 12, -2, 3), '#a59a8d', { line: 0.5, flat: 1 }); q.fill(poly(3, 3, 5, 11, 8, 6), '#a59a8d', { line: 0.5, flat: 1 }); },
  mine(q) { PLACED.cave(q); for (const x of [-13, 10]) q.fill(box(x - 1, 2, 5, 22, 0.5), '#8a6236', { line: 0.7 }); q.fill(box(-17, -2, 34, 6, 0.5), '#9c6636', { line: 0.8 }); q.fill(box(-6, 14, 14, 8, 1), '#5c6472', { line: 0.8 }); q.fill(ell(1, 14, 6, 3), '#f0b93a', { line: 0.6 }); },
  camp(q) { q.c.save(); q.c.translate(-9, 0); q.c.scale(0.72, 0.8); DRAW.tent(q); q.c.restore(); q.c.save(); q.c.translate(16, 10); q.c.scale(0.55, 0.55); DRAW.fire(q); q.c.restore(); flag(q, -9, -19); },
  inn(q) { q.shadow(0, 22, 22, 6); q.fill(box(-17, 1, 34, 22, 0.8), '#e2cfa4', { line: 0.8 }); q.mark(line(-17, 11, 17, 11), '#6d4324', 2); q.mark(line(0, 1, 0, 11), '#6d4324', 2); q.fill(poly(-22, 3, -12, -18, 12, -18, 22, 3), '#8a4a34'); q.fill(box(7, -25, 6, 11, 0.5), '#9a97a6', { line: 0.7 }); q.fill(box(-4, 13, 7, 10, 1), '#4a2f20', { flat: 1, line: 0.6 }); for (const x of [-13, 7]) q.fill(box(x, 14, 6, 5, 0.6), '#ffd766', { flat: 1, line: 0.6 }); q.mark(line(17, 4, 27, 4), '#5b3d24', 2); q.fill(box(20, 5, 8, 8, 1.5), '#f0b93a', { line: 0.7 }); },
  stones(q) { q.shadow(0, 20, 26, 7); for (const [x, y, h] of [[-9, 4, 15], [8, 4, 16], [-21, 13, 18], [21, 13, 17], [-11, 23, 19], [10, 23, 20]]) q.fill(P(`M${x - 4.5} ${y}l1 ${-h}q4 -3 7 1l1 ${h - 1}z`), '#9a9aa8', { line: 0.8 }); q.fill(box(-12, -14, 23, 5, 1), '#aeaebb', { line: 0.8 }); },
  graves(q) { q.shadow(0, 21, 25, 6); for (const [x, y] of [[-15, 5], [2, 3], [18, 6]]) q.fill(P(`M${x - 5} ${y}v-9q0 -5 5 -5t5 5v9z`), '#9a9aa8', { line: 0.7 }); for (const [x, y] of [[-8, 22], [12, 22]]) { q.fill(box(x - 2, y - 19, 4, 19, 0.6), '#b4b2c0', { line: 0.7 }); q.fill(box(x - 6.5, y - 14.5, 13, 4, 0.6), '#b4b2c0', { line: 0.7 }); } },
  light(q) { q.fill(blob(q.r, 0, 20, 20, 7), '#8b8580'); q.glow(0, -25, 34, '#ffe07a', 0.55); for (let i = 0; i < 4; i++) q.fill(poly(-8 + i * 1, 19 - i * 9.6, -7 + i, 9.5 - i * 9.6, 7 - i, 9.5 - i * 9.6, 8 - i, 19 - i * 9.6), i % 2 ? '#f3ede0' : '#cf4538', { line: 0.7 }); q.fill(box(-5.5, -29, 11, 9, 1), '#ffe37a', { line: 0.8 }); q.fill(poly(-8, -28, 0, -38, 8, -28), '#5c6472', { line: 0.8 }); },
  wreck(q) { q.c.save(); q.c.rotate(-0.22); q.fill(P('M-25 6h47q0 15 -13 17h-20q-11 -2 -14 -17z'), '#7b5030'); q.fill(blob(q.r, -5, 14, 5, 4), '#1d1522', { flat: 1 }); q.mark(line(-7, 6, -10, -22), '#5b3d24', 3); q.mark(line(9, 6, 15, -9), '#5b3d24', 3); q.fill(P('M-9 -20q14 5 9 18l-3 -4l-3 5l-1 -6z'), '#d9cfb8', { line: 0.7 }); q.c.restore(); q.mark(P('M-29 23q7 -5 14 0t14 0t14 0t14 0'), '#dff4ff', 2.4, 0.9); },
  lair(q) { q.shadow(0, 23, 28, 6); q.fill(P('M-29 24l11 -26l7 7l8 -24l9 17l7 -9l15 35z'), '#6a5560'); q.glow(-1, 11, 26, '#ff6a2a', 0.6); q.fill(P('M-10 24q0 -16 10 -16t10 16z'), '#2a1018', { flat: 1 }); for (const x of [-4, 4]) q.fill(ell(x, 17, 2, 1.5), '#ffcf4a', { flat: 1, line: 0.3 }); q.c.save(); q.c.translate(18, 18); q.c.scale(0.5, 0.5); DRAW.skull(q); q.c.restore(); },
  giant(q) { q.shadow(0, 24, 24, 7); q.fill(P('M-15 25q9 -6 8 -28h14q-1 22 8 28q-8 -3 -15 0q-7 -3 -15 0z'), '#7a5230'); for (const [x, y, a, b, k] of [[-15, -8, 16, 13, -0.2], [16, -7, 16, 13, -0.1], [-7, -20, 17, 13, 0], [9, -22, 16, 12, 0.12]]) { q.c.save(); q.c.translate(x, y); q.fill(leafy(q.r, a, b), light('#4f9a4e', k)); q.c.restore(); } q.fill(P('M-3 24v-7q0 -4 3 -4t3 4v7z'), '#2b1a14', { flat: 1, line: 0.6 }); },
  treasure(q) { q.mark(P('M-15 -9L15 17M15 -9L-15 17'), '#5b140e', 10); q.mark(P('M-15 -9L15 17M15 -9L-15 17'), '#d8362b', 6.5); },
  // The party's own dungeons: a round seal with the picture of the place.
  dungeon(q, s) {
    const place = PLACES[s.place] || PLACES.crypt, col = tone(place.hue, 0.6, 0.15), { c } = q;
    q.shadow(0, 21, 20, 6);
    q.fill(poly(-8, 12, 0, 25, 8, 12), '#f0b93a', { line: 0.8 });
    q.fill(ell(0, -4, 23), '#f0b93a', { line: 1.1 }); q.fill(ell(0, -4, 18.5), q.style === 'ink' ? '#f3e6c4' : light(col, -0.25), { line: 0.8, flat: q.style === 'ink' });
    c.save(); c.translate(-13.5, -17.5); c.scale(27 / 512, 27 / 512); c.fillStyle = q.style === 'ink' ? INK : '#fff8e6'; c.fill(new Path2D(iconPath(place.pic))); c.restore();
  },
};

const GROWN = {
  mountain(q, { v }) {
    const { style, r } = q, h = [44, 52, 38, 48][v % 4], lean = [0, 3, -4, 2][v % 4], w = [27, 29, 25, 30][v % 4], y = 24;
    const out = P(`M${-w} ${y}L${-w * 0.45} ${y - h * 0.46}L${lean - 4} ${y - h * 0.86}L${lean} ${y - h}L${lean + 5} ${y - h * 0.8}L${w * 0.5} ${y - h * 0.38}L${w} ${y}Q0 ${y + 5} ${-w} ${y}z`);
    if (style === 'ink') {
      q.c.fillStyle = css(mix('#b9a98c', PAPER, 0.72)); q.c.fill(out); q.mark(P(`M${-w} ${y}L${-w * 0.45} ${y - h * 0.46}L${lean - 4} ${y - h * 0.86}L${lean} ${y - h}L${lean + 5} ${y - h * 0.8}L${w * 0.5} ${y - h * 0.38}L${w} ${y}`), INK, 2.4);
      q.mark(P(`M${lean} ${y - h}l3 ${h * 0.3}l-5 ${h * 0.2}l4 ${h * 0.26}`), INK, 1.6, 0.85);
      for (let i = 0; i < 9; i++) { const k = 0.2 + i * 0.085, a = lean + (w - lean) * k; q.mark(line(a - 1, y - h * (1 - k) + 2, a - 5 - i * 0.9 - r() * 3, y - h * (1 - k) + 9 + i * 1.3), INK, 1.2, 0.65); }
      return;
    }
    const col = style === 'painted' ? '#8d8478' : '#a79fb8';
    q.fill(out, col);
    q.c.save(); q.c.clip(out); q.c.fillStyle = css(light(col, -0.42), 0.55); q.c.fill(P(`M${lean} ${y - h}l4 ${h * 0.34}l-7 ${h * 0.2}l5 ${h * 0.5}h60v${-h}z`));
    q.c.fillStyle = style === 'painted' ? '#eef3f5' : '#ffffff'; q.c.fill(P(`M${lean - 13} ${y - h * 0.62}l6 -3l3 6l5 -7l4 5l7 -4L${lean + 3} ${y - h - 6}h-10z`)); q.c.restore();
  },
  hill(q, { v }) { const w = [24, 20, 26][v % 3]; const p = P(`M${-w} 20Q${-w * 0.5} ${-12 - v * 2} ${2 - v} ${-8 - v}Q${w * 0.6} ${-6} ${w} 20z`); if (q.style === 'ink') { q.c.fillStyle = css(mix('#c9b98c', PAPER, 0.7)); q.c.fill(p); q.mark(P(`M${-w} 20Q${-w * 0.5} ${-12 - v * 2} ${2 - v} ${-8 - v}Q${w * 0.6} ${-6} ${w} 20`), INK, 2); for (let i = 0; i < 4; i++) q.mark(line(w * 0.3 + i * 4, 0 + i * 4, w * 0.2 + i * 3.4, 9 + i * 3), INK, 1.1, 0.6); } else { q.fill(p, q.style === 'painted' ? '#93a05a' : '#a5cf62', { line: 0.8 }); } },
  tree(q, { v }) { const c = q.style === 'painted' ? ['#5d8c3f', '#4f7f3b', '#6f9440'][v % 3] : ['#58b45a', '#3f9e58', '#7bc255'][v % 3]; if (q.style !== 'ink') q.shadow(2, 22, 14, 5); q.fill(box(-3, 8, 6, 15, 1), '#7a5230', { line: 0.7 }); q.c.save(); q.c.translate(0, -5); q.fill(leafy(q.r, 16, 16), c); q.c.restore(); },
  pine(q, { v }) { const c = q.style === 'painted' ? '#3f6f4c' : '#3f9a72'; q.fill(box(-2.5, 14, 5, 9, 1), '#6f4a2a', { line: 0.7 }); for (const [y, w] of [[16, 14], [4, 11.5], [-8, 8]]) q.fill(P(`M0 ${y - 19}L${w} ${y}Q0 ${y + 4} ${-w} ${y}z`), v % 3 ? c : light(c, 0.55), { line: 0.8 }); },
  tuft(q) { for (let i = 0; i < 4; i++) q.mark(P(`M${i * 5 - 9} 18q1 -6 ${i * 2 - 3} -10`), css(light(q.style === 'painted' ? '#74944a' : '#58a848', 0.12)), 2, 0.9); },
  reed(q, { v }) { q.mark(P('M-20 20h17M-3 24h22'), q.style === 'painted' ? '#4c6a5c' : '#4a86a0', 3, 0.8); for (let i = 0; i < 6; i++) { const x = i * 6 - 16; q.mark(P(`M${x} 20q${i - 3} -11 ${(i - 3) * 1.5} ${-20 - ((i * 7 + v) % 9)}`), '#7d8f48', 2.4); if (i % 2) q.fill(box(x + (i - 3) * 1.5 - 2, -8 - ((i * 7 + v) % 9), 4, 9, 2), '#7a4a26', { line: 0.6 }); } },
  dune(q, { v }) { const c = css(light(q.style === 'painted' ? '#c89c58' : '#e0aa58', -0.12)); q.mark(P(`M-24 14q13 ${-16 - v * 2} 27 -3q8 8 21 3`), c, 2.6, 0.9); q.mark(P('M-6 21q9 -8 19 -1'), c, 2, 0.7); },
  drift(q, { v }) { q.mark(P(`M-20 ${10 + v}q10 -9 20 -1t20 -2`), q.style === 'painted' ? '#a9bfcc' : '#9cc3ea', 2.4, 0.8); },
  crack(q, { v }) { if (q.style !== 'ink') q.glow(0, 6, 24, '#ff5a1f', 0.35); q.mark(P(`M-22 ${8 + v}l10 -7l7 8l10 -9l8 6l9 -5`), q.style === 'painted' ? '#ff7a2f' : '#ff8a3a', 3.4); q.fill(poly(-8, 22, -3, 12, 4, 22), '#4a3a42', { line: 0.7 }); },
  volcano(q) { q.fill(P('M-30 24L-9 -20Q0 -14 9 -20L30 24Q0 29 -30 24z'), '#5f4a52'); q.glow(0, -20, 28, '#ff6a20', 0.7); q.fill(P('M-9 -20Q0 -14 9 -20L13 -8L7 2L4 -9L-1 8L-5 -8L-11 -4z'), '#ff7a2f', { line: 0.6 }); q.mark(P('M-2 -24q-9 -8 1 -13t-2 -12'), q.style === 'ink' ? INK : '#8a808c', 5, 0.55); },
  field(q, { v }) { const c = ['#c9a94a', '#a9b552', '#d9b85a'][v % 3]; q.c.save(); q.c.rotate((v - 1) * 0.09); q.fill(box(-24, -16, 47, 34, 3), c, { flat: 1, line: 0.6 }); for (let i = 0; i < 5; i++) q.mark(line(-22, -10 + i * 6.6, 21, -10 + i * 6.6), css(light(c, -0.35)), 1.6, 0.6); q.c.restore(); },
  wave(q) { q.mark(P('M-18 4q6 -7 12 0t12 0t12 0'), q.style === 'painted' ? '#9fd0d8' : '#c8f0ff', 2.2, 0.65); },
  serpent(q) { const c = q.style === 'painted' ? '#4a8a7a' : '#3fb08a'; for (const [x, w, h] of [[14, 9, 13], [30, 6, 8]]) q.fill(P(`M${x - w} 20q${w} ${-h * 2.4} ${w * 2} 0h-5q${-w + 5} ${-h * 1.3} ${-2 * w + 10} 0z`), c, { line: 0.8 }); q.fill(P('M-14 20q-7 -23 -1 -34q6 -8 14 -3l-5 5l7 3q-6 5 -9 3q-3 11 2 26z'), c); q.fill(ell(-7, -14, 1.7), '#fff3c0', { line: 0.5 }); q.mark(P('M-26 21q7 -5 14 0t14 0t14 0t14 0t10 0'), '#dff4ff', 2.2, 0.8); },
  rose(q) { const { c } = q, col = q.style === 'ink' ? '#8c2318' : '#f0b93a'; q.mark(ell(0, 0, 40), q.style === 'ink' ? INK : '#1b1230', 2, 0.8); q.mark(ell(0, 0, 34), q.style === 'ink' ? INK : '#1b1230', 1, 0.6); for (const [n, a, w] of [[8, 26, 5], [4, 52, 8]]) for (let i = 0; i < n; i++) { c.save(); c.rotate((i / n) * Math.PI * 2 + (n === 8 ? Math.PI / 8 : 0)); c.fillStyle = css(mix(col, '#ffffff', 0.35)); c.fill(poly(0, -a, -w, -w, 0, 0)); c.fillStyle = css(light(col, -0.35)); c.fill(poly(0, -a, w, -w, 0, 0)); q.mark(poly(0, -a, -w, -w, 0, 0, w, -w), q.style === 'ink' ? INK : '#1b1230', 1.3); c.restore(); } c.font = '700 20px "Grenze Gotisch", serif'; c.textAlign = 'center'; c.fillStyle = q.style === 'ink' ? INK : '#fff'; c.strokeStyle = '#1b1230'; c.lineWidth = 4; if (q.style !== 'ink') c.strokeText('N', 0, -55); c.fillText('N', 0, -55); },
};

// Every tree and peak comes from a small stock of ready pictures.
const stock = new Map();
function stamp(name, v, style, S, big = 1, extra = null) {
  const key = `${name}${v}${style}${S}${big}${extra ? extra.place : ''}`;
  if (!stock.has(key)) {
    if (stock.size > 900) stock.clear();
    const px = Math.max(3, Math.round(S * big * 2)), can = document.createElement('canvas');
    can.width = can.height = px;
    const c = can.getContext('2d', style === 'pixel' ? { willReadFrequently: true } : undefined);
    c.scale(px / 128, px / 128); c.translate(64, 76);
    const q = pen(c, style, chance(name + v));
    // Small pictures need thinner outlines, or they turn into dark blots.
    if (style !== 'ink' && style !== 'painted') { const full = q.fill, thin = style === 'pixel' ? 0.42 : 0.6; q.fill = (p, col, o = {}) => full(p, style === 'pixel' ? light(col, 0.12) : col, { ...o, line: (o.line ?? 1) * thin }); }
    (GROWN[name] || PLACED[name])(q, extra || { v });
    if (style === 'pixel') pixelate(can);
    stock.set(key, can);
  }
  return stock.get(key);
}

// ---------- The whole map ----------

const hash = (x, y, n = 0) => { let h = Math.imul(x + 17, 374761393) ^ Math.imul(y + 31, 668265263) ^ Math.imul(n + 7, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const mapScale = (style) => (style === 'pixel' ? 24 : 40);

function ways(c, m, rows, style, S, kind) {
  const on = (x, y) => rows[y]?.[x] === '1', at = (x, y) => [(x + 0.5 + (hash(x, y, 3) - 0.5) * 0.42) * S, (y + 0.5 + (hash(x, y, 4) - 0.5) * 0.42) * S];
  const p = new Path2D();
  const wet = (x, y) => m.land[y]?.[x] === '~';
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (!on(x, y)) continue;
    const [cx, cy] = at(x, y), links = [];
    for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (on(x + a, y + b)) { const [nx, ny] = at(x + a, y + b); links.push([(cx + nx) / 2, (cy + ny) / 2]); } else if (kind === 'river' && wet(x + a, y + b) && !links.some((l) => l.sea)) links.push(Object.assign([(x + 0.5 + a * 0.62) * S, (y + 0.5 + b * 0.62) * S], { sea: true }));
    if (!links.length) { p.moveTo(cx - S * 0.2, cy); p.lineTo(cx + S * 0.2, cy); }
    if (links.length === 1) { p.moveTo(cx, cy); p.lineTo(...links[0]); }
    for (let i = 1; i < links.length; i++) { p.moveTo(...links[i - 1]); p.quadraticCurveTo(cx, cy, ...links[i]); }
  }
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  const pal = COLORS[style], draw = (col, w, dash = []) => { c.strokeStyle = col; c.lineWidth = Math.max(1, w * S); c.setLineDash(dash.map((v) => v * S)); c.stroke(p); };
  if (kind === 'river') { if (style === 'ink') { draw(INK, 0.15); draw(css(pal['~']), 0.08); } else { draw(css(pal.edge, style === 'painted' ? 0.5 : 0.85), style === 'painted' ? 0.19 : 0.24); draw(css(pal.shore), 0.14); } } else if (style === 'ink') draw('#8c2318', 0.06, [0.17, 0.14]); else { draw(css(pal.edge, style === 'painted' ? 0.4 : 0.8), 0.17, style === 'painted' ? [] : [0.2, 0.22]); draw(style === 'painted' ? '#d9bd86' : '#fff1c4', 0.1, [0.2, 0.22]); }
  c.restore();
}

// Paints the map, or only the squares inside "area" after a small change.
export function paintAtlas(canvas, m, area = null) {
  const S = mapScale(m.style), style = m.style, full = !area || canvas.width !== m.w * S;
  if (full) { canvas.width = m.w * S; canvas.height = m.h * S; }
  const c = canvas.getContext('2d', style === 'pixel' ? { willReadFrequently: true } : undefined);
  const a = full ? [0, 0, m.w, m.h] : [Math.max(0, area[0] - 2), Math.max(0, area[1] - 2), Math.min(m.w, area[2] + 3), Math.min(m.h, area[3] + 3)];
  c.save();
  c.beginPath(); c.rect(a[0] * S, a[1] * S, (a[2] - a[0]) * S, (a[3] - a[1]) * S); c.clip();
  ground(c, m, style, S, a[0] * S, a[1] * S, a[2] * S, a[3] * S);
  ways(c, m, m.river, style, S, 'river');
  ways(c, m, m.road, style, S, 'road');
  const put = (name, v, x, y, big, extra) => { const pic = stamp(name, v, style, S, big, extra); c.drawImage(pic, Math.round(x * S - pic.width / 2), Math.round(y * S - pic.height * 0.594)); };
  const taken = new Map(m.sites.filter((s) => s.k !== 'label').map((s) => [`${s.x},${s.y}`, s]));
  const words = m.sites.filter((s) => s.k === 'label' && m.names);
  const get = (x, y) => m.land[y]?.[x];
  for (let y = Math.max(0, a[1] - 1); y < Math.min(m.h, a[3] + 2); y++) {
    const row = [];
    for (let x = Math.max(0, a[0] - 1); x < Math.min(m.w, a[2] + 1); x++) {
      const t = get(x, y), r = (n) => hash(x, y, n), s = taken.get(`${x},${y}`), v = Math.floor(r(1) * 4), way = m.road[y][x] === '1' || m.river[y][x] === '1';
      if (s) { row.push([y + 0.9, () => put(s.k, 0, x + 0.5, y + 0.56, 1.36, s.k === 'dungeon' ? s : null)]); if (t !== 'a') continue; }
      const cold = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => get(x + i, y + j) === 'n');
      if (t === 'm' && !way) row.push([y + 0.75, () => put('mountain', v, x + 0.5 + (r(2) - 0.5) * 0.45, y + 0.5 + (r(3) - 0.5) * 0.5, 1.05 + Math.floor(r(4) * 3) * 0.16)]);
      else if ((t === 'h' || t === 'm') && (!way || r(5) < 0.4)) row.push([y + 0.6, () => put('hill', v % 3, x + 0.5 + (r(2) - 0.5) * 0.5, y + 0.5 + (r(3) - 0.5) * 0.55, 0.75 + Math.floor(r(4) * 3) * 0.12)]);
      else if (t === 'f') { const n = way ? 2 : 5; for (let i = 0; i < n; i++) { const dx = [0.2, 0.78, 0.48, 0.12, 0.86][i] + (r(i + 10) - 0.5) * 0.22, dy = way ? [0.05, 0.95][i] : [0.2, 0.3, 0.55, 0.78, 0.84][i] + (r(i + 20) - 0.5) * 0.2; row.push([y + dy, () => put(cold || (y / m.h < 0.25 && r(i + 40) < 0.5) ? 'pine' : 'tree', Math.floor(r(i + 30) * 4), x + dx, y + dy, 0.6)]); } } else if (t === 's' && !way) row.push([y + 0.5, () => put('reed', v, x + 0.5 + (r(2) - 0.5) * 0.4, y + 0.45 + (r(3) - 0.5) * 0.4, 0.85)]);
      else if (t === 'd') { if (!way && r(6) < 0.7) row.push([y, () => put('dune', v, x + 0.5, y + 0.5, 0.75)]); } else if (t === 'n') { if (!way && r(6) < 0.14) row.push([y + 0.6, () => put('pine', 0, x + 0.5, y + 0.5, 0.65)]); else if (r(6) < 0.5) row.push([y, () => put('drift', v, x + 0.5, y + 0.5, 0.7)]); } else if (t === 'l') { if (!way) row.push([y + 0.5, () => (r(6) < 0.09 ? put('volcano', 0, x + 0.5, y + 0.4, 1.3) : r(6) < 0.6 ? put('crack', v, x + 0.5, y + 0.45, 0.7) : null)]); } else if (t === 'a') row.push([y, () => put('field', v % 3, x + 0.5, y + 0.52, 0.86)]);
      else if (t === '.') { if (!way && r(6) < 0.2) row.push([y + 0.3, () => put('tuft', v, x + 0.3 + r(7) * 0.4, y + 0.4, 0.7)]); else if (!way && r(6) > 0.9) row.push([y + 0.5, () => put('tree', v, x + 0.3 + r(7) * 0.4, y + 0.5, 0.6)]); } else if (t === '~') { const deep = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0]].every(([i, j]) => (get(x + i, y + j) ?? '~') === '~'); if (deep && r(6) < 0.012) row.push([y, () => put('serpent', 0, x + 0.5, y + 0.5, 1.1)]); else if (r(6) < 0.12) row.push([y - 1, () => put('wave', v, x + 0.5, y + 0.5, 0.6)]); }
      if (m.road[y][x] === '1' && m.river[y][x] === '1') row.push([y + 0.2, () => { c.save(); c.translate((x + 0.5 + (hash(x, y, 3) - 0.5) * 0.42) * S, (y + 0.5 + (hash(x, y, 4) - 0.5) * 0.42) * S); c.scale(S / 64, S / 64); if (m.road[y][x - 1] !== '1' && m.road[y][x + 1] !== '1') c.rotate(1.571); pen(c, style, chance('b')).fill(box(-15, -7, 30, 14, 2), '#a8794a', { line: 0.9, flat: 1 }); c.restore(); }]);
    }
    for (const [, go] of row.sort((p, q) => p[0] - q[0])) go();
  }
  // Names go on last, so nothing covers them.
  const write = (text, x, y, size, col, edge, more = '') => { c.font = `${more}600 ${size}px "Grenze Gotisch", serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = size * 0.3; c.strokeStyle = edge; c.strokeText(text, x, y); c.fillStyle = col; c.fillText(text, x, y); };
  const ink = style === 'ink';
  if (m.names) for (const s of taken.values()) if (s.name && s.k !== 'treasure') write(s.name, (s.x + 0.5) * S, (s.y + 1.27) * S, S * (s.k === 'city' ? 0.46 : 0.38), ink ? INK : '#fff', ink ? 'rgb(236 220 180 / 0.85)' : 'rgb(20 12 30 / 0.8)');
  for (const s of words) { const sea = get(s.x, s.y) === '~'; write(s.name, (s.x + 0.5) * S, (s.y + 0.5) * S, S * 0.66, ink ? (sea ? '#4a5a5c' : '#8c2318') : sea ? '#d8f1ff' : '#ffe9ad', ink ? 'rgb(236 220 180 / 0.8)' : 'rgb(20 12 30 / 0.7)'); }
  c.restore();
}
// The compass goes to whichever corner has the most open water.
export function roseSpot(m) {
  const spots = [[2.2, m.h - 2.2], [m.w - 2.2, m.h - 2.2], [m.w - 2.2, 2.4], [2.2, 2.4]];
  const wet = ([x, y]) => { let n = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if ((m.land[Math.floor(y + j)]?.[Math.floor(x + i)] ?? '~') === '~' && !m.sites.some((s) => s.x === Math.floor(x + i) && s.y === Math.floor(y + j))) n += 1; return n; };
  const best = spots.sort((a, b) => wet(b) - wet(a))[0];
  return wet(best) > 17 ? best : null;
}
export const rosePicture = (style) => picture(140, 140, style, (c) => { c.translate(70, 78); GROWN.rose(pen(c, style, chance('rose'))); }, style === 'pixel' ? 1 : 1.3);
export const sitePicture = (s, style) => stamp(s.k, 0, style, style === 'pixel' ? 26 : 60, 1, s.k === 'dungeon' ? s : null);
export function atlasPicture(m) { const canvas = document.createElement('canvas'); paintAtlas(canvas, m); return canvas; }
export const landPicture = (t, style) => { const rows = Array(3).fill(t.repeat(4)); const none = Array(3).fill('0000'); const pic = atlasPicture({ w: 4, h: 3, land: rows, river: none, road: none, sites: [], style, names: false }); return pic; };
