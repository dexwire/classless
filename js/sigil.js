// A character's sigil: one ray per path, growing and forking as traits are
// learned. A new character is an empty ring, and no two builds look the same.
import { PATHS } from './traits.js';

const paths = [...PATHS.values()];
const at = (r, deg) => { const a = ((deg - 90) * Math.PI) / 180; return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`; };

export function sigil(ch, focus = null) {
  const owned = new Set(ch.owned);
  const step = 360 / paths.length;
  const rays = paths.map((path, i) => {
    const mid = i * step;
    const joint = at(30, mid);
    const lines = [
      [at(15, mid), at(22, mid)], [at(23, mid), joint],
      [joint, at(39, mid - step * 0.24)], [at(40, mid - step * 0.24), at(47, mid - step * 0.24)],
      [joint, at(39, mid + step * 0.24)], [at(40, mid + step * 0.24), at(47, mid + step * 0.24)],
    ];
    const on = [];
    const off = [];
    path.abilities.forEach((a, n) => (owned.has(a.id) ? on : off).push(`M${lines[n][0]}L${lines[n][1]}`));
    const dim = focus && focus !== path.disc.key ? ' dim' : '';
    return `<g class="ray${dim}" style="--hue:${path.disc.hue}"><path class="off" d="${off.join('')}"/><path class="on" d="${on.join('')}"/></g>`;
  });
  return `<svg class="sigil" viewBox="-50 -50 100 100" aria-hidden="true"><circle class="core" r="11"/>${rays.join('')}</svg>`;
}
