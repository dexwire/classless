// Saved characters. Guests save on this device. Each signed-in account has its
// own slot, so two people sharing a browser never mix characters.
import { ABILITIES, OLD_COSTS, MASTERY_NEEDS } from './traits.js';
import { CONDITIONS, ARMOR, DICE, clamp, tidy } from './rules.js';
import { CHARMS, RUNES } from './gear.js';

const GUEST = 'classless.guest';
const LEGACY = 'tabletopTraitState';

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
export const num = (v, lo, hi, dflt = lo) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, Math.trunc(+v))) : dflt);
export const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
export const safeId = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : newId());

export function cleanItem(i) {
  let kind = ['weapon', 'armor', 'shield', 'charm', 'scroll', 'other'].includes(i?.kind) ? i.kind : 'other';
  if ((kind === 'charm' && !Object.hasOwn(CHARMS, i.magic)) || (kind === 'scroll' && !ABILITIES.has(i.spell))) kind = 'other';
  const magic = (kind === 'charm' || (kind === 'weapon' && Object.hasOwn(RUNES, i.magic || ''))) && { magic: i.magic };
  return {
    id: safeId(i?.id), name: str(i?.name, 60) || 'Item', kind, qty: num(i?.qty, 1, 9999, 1), bonus: num(i?.bonus, -5, 10, 0),
    die: DICE.includes(i?.die) ? i.die : 'd4', style: i?.style === 'ranged' ? 'ranged' : 'melee',
    armor: Object.hasOwn(ARMOR, i?.armor) ? i.armor : 'light', equipped: !['other', 'scroll'].includes(kind) && !!i?.equipped,
    ...magic, ...(kind === 'scroll' ? { spell: i.spell } : {}),
  };
}

// Makes any saved, imported or synced character safe to use.
export function clean(c) {
  const claimed = new Set(Array.isArray(c?.owned) ? c.owned : []);
  const owned = [];
  for (const a of ABILITIES.values()) {
    if (!claimed.has(a.id) || (a.needs && !owned.includes(a.needs.id))) continue;
    if (a.mastery && a.path.abilities.filter((b) => owned.includes(b.id)).length < MASTERY_NEEDS) continue;
    owned.push(a.id);
  }
  // Traits became cheaper in version 2, so older characters get the difference.
  const back = c?.v === 2 ? 0 : owned.reduce((sum, id) => { const a = ABILITIES.get(id); return sum + (OLD_COSTS[a.step] ?? a.cost) - a.cost; }, 0);
  const ch = {
    v: 2, id: safeId(c?.id), name: str(c?.name, 60) || 'Unnamed', ancestry: str(c?.ancestry, 60), origin: str(c?.origin, 80),
    looks: str(c?.looks, 2000), notes: str(c?.notes, 20000),
    xp: Math.min(9999, num(c?.xp, 0, 9999, 0) + back), hp: num(c?.hp, 0, 9999, 20), mp: num(c?.mp, 0, 9999, 0), temp: num(c?.temp, 0, 999, 0),
    owned, goal: ABILITIES.has(c?.goal) && !owned.includes(c.goal) ? c.goal : null,
    uses: Object.fromEntries(Object.entries(c?.uses || {}).filter(([id]) => owned.includes(id)).map(([id, n]) => [id, num(n, 0, 99)])),
    conditions: (Array.isArray(c?.conditions) ? c.conditions : []).filter((x) => Object.hasOwn(CONDITIONS, x)),
    death: { pass: num(c?.death?.pass, 0, 3), fail: num(c?.death?.fail, 0, 3) },
    items: (Array.isArray(c?.items) ? c.items : []).slice(0, 200).map(cleanItem),
    coins: { gold: num(c?.coins?.gold, 0, 9999999), silver: num(c?.coins?.silver, 0, 9999999), copper: num(c?.coins?.copper, 0, 9999999) },
    resting: !!c?.resting, updatedAt: num(c?.updatedAt, 0, Number.MAX_SAFE_INTEGER, 0),
  };
  tidy(ch);
  clamp(ch);
  return ch;
}

function read(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key));
    return { characters: (raw?.characters || []).map(clean), deleted: raw?.deleted || {} };
  } catch {
    return { characters: [], deleted: {} };
  }
}

export const store = { key: localStorage.getItem('classless.slot') || GUEST, characters: [], deleted: {}, onSave: null, saveFailed: false };

export function persist() {
  try {
    localStorage.setItem(store.key, JSON.stringify({ characters: store.characters, deleted: store.deleted }));
    store.saveFailed = false;
  } catch (error) {
    console.error('Could not save', error);
    store.saveFailed = true;
  }
}

// Another tab on this device saved.
export const reread = () => Object.assign(store, read(store.key));

export const find = (id) => store.characters.find((c) => c.id === id);

// Call after changing a character. Each version is newer than the last one, even
// if this device's clock is behind the one that made the previous change.
export function touch(ch) {
  ch.updatedAt = Math.max(Date.now(), ch.updatedAt + 1);
  persist();
  store.onSave?.(ch);
}

export function add(data) {
  const ch = clean({ ...data, id: newId() });
  store.characters.push(ch);
  touch(ch);
  return ch;
}

// Takes a removed character back, newer than its removal so that this wins online too.
export function restore(ch) {
  if (find(ch.id)) return;
  ch.updatedAt = Math.max(ch.updatedAt, store.deleted[ch.id] || 0);
  delete store.deleted[ch.id];
  store.characters.push(ch);
  touch(ch);
}

export function remove(ch) {
  store.characters = store.characters.filter((c) => c !== ch);
  store.deleted[ch.id] = Math.max(Date.now(), ch.updatedAt + 1);
  persist();
  store.onSave?.({ id: ch.id, deleted: true, updatedAt: store.deleted[ch.id] });
}

export function useSlot(accountId) {
  const key = accountId ? `classless.account.${accountId}` : GUEST;
  if (key === store.key) return;
  // Characters made as a guest move into the account that signs in.
  const guests = accountId && store.key === GUEST ? store.characters : [];
  // So do the games they were running, unless the account already has some.
  if (accountId && store.key === GUEST) for (const part of ['dm', 'games', 'world']) {
    const saved = localStorage.getItem(`${GUEST}.${part}`);
    if (!saved) continue;
    if (!localStorage.getItem(`${key}.${part}`)) localStorage.setItem(`${key}.${part}`, saved);
    localStorage.removeItem(`${GUEST}.${part}`);
  }
  store.key = key;
  Object.assign(store, read(key));
  for (const g of guests) if (!find(g.id)) store.characters.push(g);
  persist();
  if (store.saveFailed) return;
  if (accountId) { localStorage.setItem('classless.slot', key); localStorage.removeItem(GUEST); }
  else localStorage.removeItem('classless.slot');
}

// The first version of Classless had different paths, so its characters arrive
// with every XP they had spent ready to spend again.
function importLegacy() {
  const raw = localStorage.getItem(LEGACY);
  if (!raw || store.characters.length) return;
  try {
    for (const old of JSON.parse(raw).characters || []) {
      const levels = Object.values(old.traits || {}).flatMap((p) => Object.values(p || {}));
      const spent = levels.reduce((sum, n) => sum + (n * (n + 1)) / 2, 0);
      store.characters.push(clean({ name: old.name, ancestry: old.race, xp: (old.xp || 0) + spent, updatedAt: Date.now() }));
    }
    persist();
    if (store.saveFailed) return;
    localStorage.setItem(`${LEGACY}.backup`, raw);
    localStorage.removeItem(LEGACY);
  } catch (error) {
    console.error('Could not read old characters', error);
  }
}

Object.assign(store, read(store.key));
if (store.key === GUEST) importLegacy();
