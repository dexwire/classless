// Lobbies. The dungeon master's device runs the game and shows it to the
// players. Players send back what they want to do. SpacetimeDB carries both.
import { CLOUD } from './config.js';
import { forPlayers, cleanWorld, act, addHero, setSheet, refresh } from './world.js';

export const net = { role: null, status: 'off', code: '', error: '', guests: [], title: '', hostOnline: true, seat: '' };

const TOKEN = 'classless.guest-key', LAST = 'classless.seat';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => LETTERS[b % 32]).join('');
export const readCode = (text) => String(text).toUpperCase().match(/(?:^|[^A-Z0-9])([A-Z0-9]{3})[- ]?([A-Z0-9]{3})$/)?.slice(1).join('') || '';
export const showCode = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;
export const inviteLink = (code) => `${location.origin}${location.pathname}#/join/${code}`;

let link = null, hooks = {}, retry = 1500, timer = null, wanted = null, state = { places: [], guests: [], wishes: [], parts: [] };
let world = null, sent = {}, sending = null, handled = 0n, parts = {};
const tell = () => hooks.changed?.();
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
export const lastSeat = () => { const s = read(LAST); return s && /^[A-Z0-9]{6}$/.test(s.code) ? s : null; };

function friendly(error) {
  const text = String(error?.message || error || '');
  return /No game uses|removed you|is full|catch up|taken/.test(text) ? text.replace(/^.*?(No game|The dungeon|This game|Wait|That code)/, '$1') : 'Could not reach the game server. Check your connection and try again.';
}

async function connect() {
  clearTimeout(timer);
  if (!wanted) return;
  net.status = 'connecting';
  tell();
  const mine = wanted;
  try {
    const { lobbies } = await import('../vendor/cloud.js');
    const l = await lobbies(CLOUD, localStorage.getItem(TOKEN), {
      onChange(next) { if (wanted === mine) { state = next; received(); } },
      onClose() { if (link === l) { link = null; if (wanted) again(); } },
    });
    if (wanted !== mine) { l.close(); return; }
    link = l;
    localStorage.setItem(TOKEN, l.token);
    sent = {}; parts = {};
    if (mine.role === 'host') await l.open(mine.code, mine.title);
    else { await l.join(mine.code, mine.name); if (mine.sheet) await l.wish(mine.code, JSON.stringify({ do: 'sheet', sheet: mine.sheet() })); }
    retry = 1500;
    Object.assign(net, { status: 'on', error: '' });
    l.refresh();
    if (mine.role === 'host') publish();
    tell();
  } catch (error) {
    const reason = friendly(error);
    // Some answers will not change by asking again.
    if (/No game uses|removed you|is full|taken/.test(reason)) { leave(false); Object.assign(net, { status: 'failed', error: reason }); tell(); return; }
    net.error = reason;
    link?.close();
    link = null;
    again();
  }
}
function again() {
  net.status = 'lost';
  tell();
  clearTimeout(timer);
  timer = setTimeout(connect, retry);
  retry = Math.min(30000, retry * 1.8);
}

function received() {
  const place = state.places.find((p) => p.code === net.code && p.mine === (net.role === 'host'));
  if (net.role === 'host') {
    net.guests = state.guests.filter((g) => g.code === net.code);
    const fresh = state.wishes.filter((w) => w.code === net.code && w.n > handled).sort((a, b) => (a.n < b.n ? -1 : 1));
    for (const w of fresh) { handled = w.n; try { wish(w.seat, JSON.parse(w.json)); } catch (error) { console.error('Skipped a damaged request', error); } }
    if (fresh.length) { link?.done(net.code, handled).catch(() => {}); hooks.played?.(); }
  } else if (net.role === 'guest') {
    if (place) Object.assign(net, { title: place.title, hostOnline: place.online, seat: place.seat });
    else if (net.status === 'on') { leave(false); Object.assign(net, { status: 'failed', error: 'You are no longer in this game.' }); tell(); return; }
    let news = false;
    for (const p of state.parts) if (p.code === net.code && parts[p.name]?.n !== p.n) { parts[p.name] = { n: p.n, json: p.json }; news = true; }
    if (news && parts.map && parts.live && parts.sheets) {
      try {
        const w = cleanWorld({ ...JSON.parse(parts.map.json), ...JSON.parse(parts.live.json), sheets: JSON.parse(parts.sheets.json), guest: true });
        if (w) hooks.world?.(w);
      } catch (error) { console.error('Could not read the game', error); }
    }
  }
  tell();
}
// Something a player asked for. The rules in world.js decide if it may happen.
function wish(seat, intent) {
  if (!world) return;
  if (intent?.do === 'sheet') {
    const id = intent.sheet?.id;
    const u = world.units.find((x) => x.charId === id);
    if (u && u.owner && u.owner !== seat) return;
    // One character per seat. Coming back with another one swaps them.
    for (const old of world.units.filter((x) => x.kind === 'hero' && x.owner === seat && x.charId !== id)) hooks.removed?.(old.id);
    if (!u) addHero(world, intent.sheet, seat);
    else if (!setSheet(world, intent.sheet)) refresh(world, u);
    return;
  }
  act(world, seat, intent);
}

// Sends the parts of the game that changed, a few times a second at most.
export function publish() {
  if (net.role !== 'host' || !link || sending) return;
  sending = setTimeout(async () => {
    sending = null;
    if (!link || !world || net.role !== 'host') return;
    const { rooms, doors, props, sheets, ...live } = forPlayers(world);
    for (const [name, data] of [['map', { rooms, doors, props }], ['sheets', sheets], ['live', live]]) {
      const json = JSON.stringify(data);
      if (sent[name] === json) continue;
      sent[name] = json;
      try { await link.show(net.code, name, json); } catch (error) { delete sent[name]; console.error('Could not send the game', error); }
    }
  }, 120);
}

export function setHooks(h) { hooks = h; }
export function setWorld(w) { world = w; if (net.role === 'host') publish(); }
export function host(w) {
  if (net.role === 'host' && net.code === w.code) return;
  leave(false);
  world = w;
  w.code ||= newCode();
  handled = 0n;
  Object.assign(net, { role: 'host', code: w.code, title: w.name, error: '', guests: [] });
  wanted = { role: 'host', code: w.code, title: w.name };
  connect();
}
export function join(code, name, sheet) {
  leave(false);
  Object.assign(net, { role: 'guest', code, error: '', title: '', hostOnline: true });
  wanted = { role: 'guest', code, name, sheet };
  localStorage.setItem(LAST, JSON.stringify({ code, charId: sheet().id }));
  connect();
}
export function leave(forGood = true) {
  clearTimeout(timer);
  if (forGood && link) { const l = link, { code, role } = net; (role === 'host' ? l.shut(code) : l.leave(code)).catch(() => {}).finally(() => l.close()); if (role === 'guest') localStorage.removeItem(LAST); } else link?.close();
  link = null; wanted = null; parts = {}; sent = {}; state = { places: [], guests: [], wishes: [], parts: [] };
  Object.assign(net, { role: null, status: 'off', code: '', guests: [], seat: '', error: '' });
}
export const removeGuest = (id) => link?.remove(net.code, id).catch(() => {});
export async function ask(intent) {
  if (!link) return 'You are not connected right now.';
  try { await link.wish(net.code, JSON.stringify(intent)); return ''; } catch (error) { return friendly(error); }
}
