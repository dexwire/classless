// A character's sigil: one ray per path around their face, growing and forking
// as traits are learned. A new character has bare rays, and no two builds match.
import { PATHS } from './traits.js';
import { icon } from './icons.js';

const paths = [...PATHS.values()];
const step = 360 / paths.length;
const at = (r, deg) => { const a = ((deg - 90) * Math.PI) / 180; return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`; };
// One line per ability, in the order traits.js lists them. Each branch grows
// outward by one piece for every ability learned on it, and mastery tips the ray.
const BRANCH = [0, 0, -1, -1, 1, 1, 0, -1, -1, 1, 1, 0, 0, 0];
const PIECE = [0, 0, 0, 0, 0, 0, 0, 1, 2, 1, 2, 1, 2, 0];
const line = (mid, n) => {
  if (n === 0) return `M${at(19, mid)}L${at(27, mid)}`;
  if (n === 13) return `M${at(49, mid - step * 0.3)}L${at(49, mid + step * 0.3)}`;
  const side = mid + BRANCH[n] * step * 0.3;
  if (n === 1 || n === 2 || n === 4) return `M${at(27, mid)}L${at(35, side)}`;
  const from = 36.6 + PIECE[n] * 3.7;
  return `M${at(from, side)}L${at(from + 2, side)}`;
};

export const RACES = ['Human', 'Elf', 'Dwarf', 'Halfling', 'Orc', 'Goblin', 'Tiefling', 'Dragonborn', 'Lizardfolk', 'Birdfolk', 'Giantkin', 'Trollkin', 'Fairy', 'Construct', 'Spirit',
  'Gnome', 'Catfolk', 'Foxfolk', 'Wolffolk', 'Bearfolk', 'Rabbitfolk', 'Mousefolk', 'Frogfolk', 'Turtlefolk', 'Merfolk', 'Sharkfolk', 'Octofolk', 'Minotaur', 'Centaur', 'Goatfolk', 'Deerfolk', 'Horsefolk', 'Lionfolk', 'Boarfolk', 'Elephantfolk', 'Apefolk', 'Owlfolk', 'Ravenfolk', 'Batfolk', 'Snakefolk', 'Beefolk', 'Mothfolk', 'Spiderfolk', 'Mushroomfolk', 'Treefolk', 'Slimefolk', 'Skeleton', 'Vampire', 'Angelborn', 'Genie', 'Cyclops', 'Shadowkin', 'Starborn',
  'Gargoyle', 'Gorgon', 'Harpy', 'Oni', 'Scarecrow', 'Mummy', 'Crabfolk', 'Scorpionfolk', 'Crocfolk'];
// Races the player typed in get their initial instead of a picture.
function face({ ancestry, name }) {
  const race = RACES.find((r) => r.toLowerCase() === (ancestry || '').trim().toLowerCase());
  if (race) return icon(`r.${race}`);
  const letter = (name || '').match(/\p{L}/u)?.[0];
  return letter ? `<b class="initial" aria-hidden="true">${letter.toUpperCase()}</b>` : icon('start');
}

export function sigil(ch, focus = null) {
  const owned = new Set(ch.owned);
  const rays = paths.map((path, i) => {
    const on = [];
    const off = [];
    path.abilities.forEach((a, n) => (owned.has(a.id) ? on : off).push(line(i * step, n)));
    const dim = focus && !focus.includes(path) ? ' dim' : '';
    return `<g class="ray${dim}" style="--hue:${path.hue}"><path class="off" d="${off.join('')}"/><path class="on" d="${on.join('')}"/></g>`;
  });
  return `<span class="sigil"><svg viewBox="-50 -50 100 100" aria-hidden="true"><circle class="core" r="16"/>${rays.join('')}</svg>${face(ch)}</span>`;
}
