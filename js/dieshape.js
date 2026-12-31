// Pictures of dice. Each one has the outline of the real die, seen from the front:
// a d4 is a triangle, a d6 a cube, a d8 a diamond, a d10 a kite with blunt sides,
// a d12 has a pentagon face and a d20 a triangle face.
// outline, the front face, the edges to draw, and where the number sits.
const SHAPES = {
  4: { out: 'M24 3 46 42H2Z', face: 'M24 9 40.5 38.5H7.5Z', edges: 'M24 3V9M46 42 40.5 38.5M2 42 7.5 38.5', y: 30, size: 19 },
  6: { out: 'M3 13 13 3H45V35L35 45H3Z', face: 'M3 13H35V45H3Z', edges: 'M35 13 45 3', x: 19, y: 29.5, size: 22 },
  8: { out: 'M24 1 45 25 24 47 3 25Z', face: 'M24 1 45 25 24 34 3 25Z', edges: 'M24 34V47', y: 21.5, size: 17 },
  10: { out: 'M24 2 46 20V28L24 46 2 28V20Z', face: 'M24 2 37 28 24 35 11 28Z', edges: 'M37 28 46 28M11 28 2 28M24 35V46', y: 23.5, size: 15 },
  12: { out: 'M24 1 37.5 5.4 45.9 16.900V31.100L37.5 42.6 24 47 10.5 42.6 2.1 31.100V16.900L10.5 5.400Z', face: 'M24 10 37.3 19.7 32.2 35.300H15.800L10.7 19.700Z', edges: 'M24 10V1M37.3 19.7 45.9 16.900M32.2 35.3 37.5 42.600M15.8 35.3 10.5 42.600M10.7 19.7 2.1 16.9', y: 24.5, size: 16 },
  20: { out: 'M24 1 44 12.5V35.5L24 47 4 35.5V12.5Z', face: 'M24 7.5 39 34H9Z', edges: 'M24 1V7.5M44 12.5 24 7.5M4 12.5 24 7.5M44 12.5 39 34M44 35.5 39 34M24 47 39 34M24 47 9 34M4 35.5 9 34M4 12.5 9 34', y: 26.5, size: 16 },
  other: { out: 'M24 2A22 22 0 1 1 23.9 2Z', face: 'M24 7A17 17 0 1 1 23.9 7Z', edges: '', y: 24.5, size: 16 },
};

function one(sides, label, cls) {
  const s = SHAPES[sides] || SHAPES.other;
  const size = String(label).length > 2 ? s.size * 0.72 : s.size;
  return `<svg class="die d${SHAPES[sides] ? sides : 'x'}${cls}" viewBox="0 0 48 48" aria-hidden="true"><path class="die-out" d="${s.out}"/><path class="die-face" d="${s.face}"/><path class="die-edge" d="${s.face}${s.edges}"/><text x="${s.x || 24}" y="${s.y}" font-size="${size}">${label}</text></svg>`;
}

// A die showing a number. Without one it shows its highest side.
// A d100 is really two ten-sided dice: one for the tens and one for the ones.
export function die(sides, value, cls = '') {
  const c = cls && ` ${cls}`;
  if (sides !== 100) return one(sides, value ?? sides, c);
  const tens = value === undefined ? '00' : String(Math.floor((value % 100) / 10) * 10).padStart(2, '0');
  return `<span class="die-pair">${one(10, tens, c)}${one(10, (value ?? 0) % 10, c)}</span>`;
}
