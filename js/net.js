// Lobbies. The dungeon master's device runs the game and shows it to the
// players. Players send back what they want to do. SpacetimeDB carries both.
import { CLOUD } from './config.js';
import { voiceLink, voiceNews, leaveVoice } from './voice.js';
import { forPlayers, cleanWorld, act, addHero, setSheet, refresh } from './world.js';

export const net = { role: null, status: 'off', code: '', error: '', guests: [], title: '', hostOnline: true, seat: '' };

const TOKEN = 'classless.guest-key', LAST = 'classless.seat', DESK = 'classless.host-tab';
const TAB = crypto.randomUUID?.() || String(Math.random());
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => LETTERS[b % 32]).join('');
export const readCode = (text) => String(text).toUpperCase().match(/(?:^|[^A-Z0-9])([A-Z0-9]{3})[- ]?([A-Z0-9]{3})$/)?.slice(1).join('') || '';
export const showCode = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;
export const inviteLink = (code) => `${location.origin}${location.pathname}#/join/${code}`;

let link = null, hooks = {}, retry = 1500, timer = null, wanted = null, state = { places: [], guests: [], wishes: [], parts: [], voices: [], signals: [] };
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
      onClose() { if (link === l) { link = null; voiceLink(null); if (wanted) again(); } },
    });
    if (wanted !== mine) { l.close(); return; }
    link = l;
    localStorage.setItem(TOKEN, l.token);
    sent = {}; parts = {};
    if (mine.role === 'host') await l.open(mine.code, mine.title);
    else { await l.join(mine.code, mine.name); if (mine.sheet) await l.wish(mine.code, JSON.stringify({ do: 'sheet', sheet: mine.sheet() })); }
    retry = 1500;
    Object.assign(net, { status: 'on', error: '' });
    voiceLink(l, mine.code, mine.role === 'host');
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
    voiceLink(null);
    if (wanted === mine) again();
  }
}
function again() {
  net.status = 'lost';
  tell();
  clearTimeout(timer);
  timer = setTimeout(connect, retry);
  retry = Math.min(30000, retry * 1.8);
}

// A phone that slept or changed networks may hold a line that is already dead.
let asking = false;
async function check() {
  if (!wanted || asking) return;
  if (!link) { if (net.status === 'lost') { retry = 1500; connect(); } return; }
  if (net.status !== 'on') return;
  const l = link;
  asking = true;
  const fine = await Promise.race([l.here(net.code, net.role === 'host').then(() => true, () => true), new Promise((r) => setTimeout(r, 6000, false))]);
  asking = false;
  if (fine || link !== l) return;
  link = null;
  voiceLink(null);
  l.close();
  retry = 1500;
  again();
}
addEventListener('online', check);
addEventListener('pageshow', check);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { check(); stayAwake(); } });
setInterval(check, 25000);

// The game stops when the dungeon master's screen sleeps, so keep it awake.
let awake = null;
async function stayAwake() {
  if (!wanted || document.hidden || (awake && !awake.released)) return;
  try { awake = await navigator.wakeLock?.request('screen'); } catch { /* the battery saver may refuse */ }
}
// Leaving by accident is one tap away, so the browser asks first.
addEventListener('beforeunload', (event) => { if (net.role === 'host' && net.guests.some((g) => g.online)) event.preventDefault(); });
// The same game opened in a second tab moves there. Two tabs running it would
// do everything twice.
addEventListener('storage', (event) => { if (event.key === DESK && event.newValue && event.newValue !== TAB && net.role === 'host') { leave(false); hooks.moved?.(); } });

function received() {
  const place = state.places.find((p) => p.code === net.code && p.mine === (net.role === 'host'));
  if (net.role === 'host') {
    net.guests = state.guests.filter((g) => g.code === net.code);
    if (world) world.away = net.guests.filter((g) => !g.online).map((g) => g.id);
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
  voiceNews(state);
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
    const { rooms, doors, props, atlas, sheets, ...live } = forPlayers(world);
    for (const [name, data] of [['map', { rooms, doors, props, atlas }], ['sheets', sheets], ['live', live]]) {
      const json = JSON.stringify(data);
      if (sent[name] === json) continue;
      sent[name] = json;
      try { await link.show(net.code, name, json); } catch (error) { delete sent[name]; console.error('Could not send the game', error); }
    }
  }, 120);
}

export function setHooks(h) { hooks = h; }
export function setWorld(w) {
  world = w;
  // The party went to another dungeon and took the lobby along.
  if (w && net.role === 'host' && net.code === w.code && net.title !== w.name) { net.title = wanted.title = w.name; link?.open(w.code, w.name).catch(() => {}); }
  if (net.role === 'host') publish();
}
export const claim = () => { try { localStorage.setItem(DESK, TAB); } catch { /* a single tab then */ } };
export function host(w) {
  if (net.role === 'host' && net.code === w.code) return;
  leave(false);
  claim();
  world = w;
  w.code ||= newCode();
  handled = 0n;
  Object.assign(net, { role: 'host', code: w.code, title: w.name, error: '', guests: [] });
  wanted = { role: 'host', code: w.code, title: w.name };
  connect();
  stayAwake();
}
export function join(code, name, sheet) {
  leave(false);
  Object.assign(net, { role: 'guest', code, error: '', title: '', hostOnline: true });
  wanted = { role: 'guest', code, name, sheet };
  localStorage.setItem(LAST, JSON.stringify({ code, charId: sheet().id }));
  connect();
  stayAwake();
}
export function leave(forGood = true) {
  clearTimeout(timer);
  leaveVoice();
  voiceLink(null);
  awake?.release().catch(() => {});
  awake = null;
  if (forGood && link) { const l = link, { code, role } = net; (role === 'host' ? l.shut(code) : l.leave(code)).catch(() => {}).finally(() => l.close()); if (role === 'guest') localStorage.removeItem(LAST); } else link?.close();
  link = null; wanted = null; parts = {}; sent = {}; state = { places: [], guests: [], wishes: [], parts: [], voices: [], signals: [] };
  voiceNews(state);
  Object.assign(net, { role: null, status: 'off', code: '', guests: [], seat: '', error: '' });
}
export const removeGuest = (id) => link?.remove(net.code, id).catch(() => {});
export async function ask(intent) {
  if (!link) return 'You are not connected right now. Trying again…';
  if (!net.hostOnline && intent.do !== 'sheet') return 'The dungeon master stepped away. You can go on when they are back.';
  try { await link.wish(net.code, JSON.stringify(intent)); return ''; } catch (error) { return friendly(error); }
}
