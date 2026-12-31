// Dice rolling. Uses the browser's secure random source, so rolls are fair.

export function die(sides) {
  const limit = Math.floor(0x100000000 / sides) * sides;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return (buf[0] % sides) + 1;
}

// Turns "2d6+1d4-1" into terms, or returns null when it cannot be read.
export function parse(expr) {
  const text = String(expr).toLowerCase().replace(/\s+/g, '');
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(text)) return null;
  const terms = text.match(/[+-]?[^+-]+/g).map((raw) => {
    const sign = raw[0] === '-' ? -1 : 1;
    const body = raw.replace(/^[+-]/, '');
    if (!body.includes('d')) return { sign, flat: +body };
    const [n, sides] = body.split('d');
    return { sign, count: n === '' ? 1 : +n, sides: +sides };
  });
  const ok = terms.every((t) => (t.sides === undefined ? t.flat <= 9999 : t.count >= 1 && t.count <= 100 && t.sides >= 2 && t.sides <= 1000));
  return ok ? terms : null;
}

// Rolls an expression. A critical hit rolls every die twice, as in D&D.
export function roll(expr, { crit = false, bonus = 0 } = {}) {
  const terms = parse(expr);
  if (!terms) return null;
  let total = bonus;
  const parts = [];
  const dice = [];
  for (const t of terms) {
    const sign = t.sign < 0 ? '−' : parts.length ? '+' : '';
    if (t.sides === undefined) {
      total += t.sign * t.flat;
      parts.push(`${sign} ${t.flat}`);
    } else {
      const rolls = Array.from({ length: t.count * (crit ? 2 : 1) }, () => die(t.sides));
      dice.push(...rolls.map((value) => ({ sides: t.sides, value })));
      total += t.sign * rolls.reduce((a, b) => a + b, 0);
      parts.push(`${sign} ${rolls.length}d${t.sides} (${rolls.join(', ')})`);
    }
  }
  if (bonus) parts.push(`${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)}`);
  return { total: Math.max(0, total), detail: parts.join(' ').trim(), dice };
}

// Rolls a d20 check. mode is 1 for advantage, -1 for disadvantage, 0 for neither.
export function d20(mod = 0, mode = 0) {
  const rolls = mode ? [die(20), die(20)] : [die(20)];
  const natural = mode < 0 ? Math.min(...rolls) : Math.max(...rolls);
  const shown = mode ? `d20 (${rolls.join(', ')}, kept ${natural})` : `d20 (${natural})`;
  const kept = rolls.indexOf(natural);
  const dice = rolls.map((value, i) => ({ sides: 20, value, dropped: i !== kept }));
  return { natural, dice, total: natural + mod, detail: `${shown} ${mod < 0 ? '−' : '+'} ${Math.abs(mod)}` };
}

// The same seed always gives the same row of numbers from 0 to 1.
export function seeded(seed) { let h = seed >>> 0; return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
