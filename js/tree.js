// How a player finds a path: every choice opens exactly three more, until a
// choice is a path. Groups only help people browse. They have no rules.
import { PATHS, DISCIPLINES } from './traits.js';

const path = (id) => ({ id, path: PATHS.get(id) });
const disc = (key, hint, ...children) => {
  const d = DISCIPLINES.find((x) => x.key === key);
  return { id: key, name: d.name, hint, hue: d.hue, children };
};
const group = (id, name, hint, ...children) => ({ id, name, hint, children });

export const ROOT = group('start', 'Start here', '',
  group('body', 'Body', 'Be strong, quick or tough',
    disc('str', 'Lift, break and grab', path('str.might'), path('str.fury'), path('str.grappling')),
    disc('dex', 'Move, sneak and dodge',
      group('quick', 'Quickness', 'Move and react fast', path('dex.reaction'), path('dex.mobility'), path('dex.riding')),
      path('dex.stealth'), path('dex.precision')),
    disc('con', 'Take hits and heal',
      group('tough', 'Toughness', 'Get hurt less', path('con.mitigation'), path('con.armor'), path('con.endurance')),
      path('con.regeneration'), path('con.pain'))),
  group('wits', 'Mind', 'Be clever, aware or charming',
    disc('int', 'Know, plan and solve',
      group('study', 'Study', 'Know things others don’t', path('int.arcana'), path('int.lore'), path('int.investigation')),
      path('int.tactics'), path('int.planning')),
    disc('wis', 'Notice, track and care',
      group('wilds', 'The Wild', 'Senses, trails and beasts', path('wis.perception'), path('wis.survival'), path('wis.beast-bond')),
      path('wis.medicine'), path('wis.insight')),
    disc('cha', 'Talk, perform and lead',
      group('words', 'Words', 'Charm, trick or entertain', path('cha.persuasion'), path('cha.deception'), path('cha.performance')),
      path('cha.conviction'), path('cha.leadership'))),
  group('power', 'Power', 'Use magic, weapons or tools',
    disc('mag', 'Cast spells',
      group('elements', 'Elements', 'Fire, ice and storm', path('mag.fire'), path('mag.ice'), path('mag.storm')),
      group('nature', 'Nature', 'Stone, plants and beasts', path('mag.stone'), path('mag.growth'), path('mag.shapeshifting')),
      group('mystic', 'Mystic', 'Spirits, light and minds', path('mag.summoning'), path('mag.mind'),
        group('heavens', 'Light and Dark', 'Sun, moon and shadow', path('mag.light'), path('mag.moon'), path('mag.shadow')))),
    disc('wpn', 'Fight with skill',
      group('close', 'Up Close', 'Blades, fists and shields', path('wpn.melee'), path('wpn.unarmed'), path('wpn.shields')),
      path('wpn.ranged'), path('wpn.throwing')),
    disc('cra', 'Make useful things',
      group('workshop', 'Workshop', 'Metal, runes and machines', path('cra.smithing'), path('cra.runes'), path('cra.gadgets')),
      path('cra.alchemy'), path('cra.cooking'))));

export const NODES = new Map();
(function index(node, parent, hue) {
  node.parent = parent;
  node.hue = node.hue ?? hue;
  if (node.path) Object.assign(node, { name: node.path.name, hint: node.path.about, hue: node.path.hue });
  NODES.set(node.id, node);
  // Every path under this node, used to show how much of it has been learned.
  node.paths = node.path ? [node.path] : node.children.flatMap((c) => { index(c, node, node.hue); return c.paths; });
})(ROOT, null, undefined);
Object.assign(NODES.get('body'), { hue: 20 });
Object.assign(NODES.get('wits'), { hue: 225 });
Object.assign(NODES.get('power'), { hue: 262 });

// The choices that lead to a node, starting below the root.
export function trailTo(id) {
  const trail = [];
  for (let n = NODES.get(id); n?.parent; n = n.parent) trail.unshift(n.id);
  return trail;
}
