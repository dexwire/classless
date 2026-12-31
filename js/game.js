// The table: the map, the turn, and a panel beside it. The dungeon master and
// the players use the same screen with different panels.
import { store, find, persist, num } from './store.js';
import { icon } from './icons.js';
import { die } from './dieshape.js';
import { ABILITIES, DISCIPLINES } from './traits.js';
import { PLACES } from './places.js';
import { CONDITIONS, derive, canUse, purse } from './rules.js';
import * as W from './world.js';
import { usable, powerOf, inPlay } from './powers.js';
import * as C from './campaign.js';
import * as N from './net.js';
import * as V from './voice.js';
import { makeBoard } from './board.js';
import { meeting } from './meet.js';
import { market, picOf, coins } from './market.js';
import { about } from './goods.js';
import { drinking } from './gear.js';
import { nameDungeon } from './atlas.js';
import { tidy } from './decide.js';
import { roomPicture, paintProp, paintToken, picture, T } from './art.js';

const { net } = N, { voice } = V;
const MAX = 24, SEATED = 'classless.at-table';
const PLAYER_TABS = [['map', 'Map', 'g.map'], ['act', 'Act', 'g.act'], ['me', 'Character', 'r.Human'], ['party', 'Party', 't.party'], ['log', 'Dice', 'k.roll']];
const MASTER_TABS = [['map', 'Map', 'g.map'], ['build', 'Build', 'g.build'], ['people', 'Everyone', 't.party'], ['story', 'Story', 't.rumor'], ['log', 'Dice', 'k.roll']];

export function gameTable({ $, esc, signed, dialog, bin, gone, dmHelp }) {
  const g = { tab: 'map', full: false, unit: null, aim: null, door: null, plans: [], opts: { place: '', size: '', shape: '', inside: 'surprise' }, placing: null, foe: '', carry: null, secrets: true, note: '', kind: 'things', page: '', read: 0, pop: 0, pad: 'hurt', plays: 'me', style: 'painted', mode: 0, done: new Set(), voter: null, duel: null, topic: '' };
  let games = null, gamesKey = '', world = null, foeTimer = 0, saveTimer = 0, noteTimer = 0, popTimer = 0, sentSheet = 0;
  const board = makeBoard(tap);
  const meet = meeting({ esc, btn: (...x) => btn(...x), now: () => ({ world, guest: guest(), g, mine: heroes().filter((u) => (guest() ? u.owner === net.seat : !u.owner)) }) });

  // Players shop for themselves. The dungeon master's device shops for everyone without a phone, or for all of them.
  const shop = market({ $, esc, dialog, btn: (...x) => btn(...x), send: (i) => send(i), now: () => ({ world, first: actor()?.kind === 'hero' ? actor().id : null, mine: heroes().filter((u) => (guest() ? u.owner === net.seat : master() || !u.owner)) }) });

  // ---------- Games saved on this device ----------

  const key = () => `${store.key}.games`;
  function all() {
    if (gamesKey === key() && games) return games;
    gamesKey = key();
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(gamesKey)); } catch { /* start with none */ }
    games = { open: raw?.open || null, list: (Array.isArray(raw?.list) ? raw.list : []).map(W.cleanWorld).filter(Boolean).slice(0, MAX) };
    return games;
  }
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 250); };
  function saveNow() { clearTimeout(saveTimer); if (g.elsewhere) return; try { localStorage.setItem(key(), JSON.stringify(all())); } catch (error) { console.error('Could not save the game', error); store.saveFailed = true; } }
  addEventListener('pagehide', () => { if (games && net.role !== 'guest') saveNow(); });
  const guest = () => net.role === 'guest';
  const mine = () => (guest() ? world : all().list.find((w) => w.id === all().open) || null);
  const master = () => !guest() && g.secrets && !mine()?.auto.rooms;

  // ---------- Who is acting ----------

  const units = () => world?.units.filter((u) => !u.out) || [];
  const heroes = () => units().filter((u) => u.kind === 'hero');
  const turn = () => (world?.mode === 'fight' ? units().find((u) => u.id === world.turn) : null);
  function actor() {
    if (guest()) return heroes().find((u) => u.owner === net.seat) || null;
    const t = turn();
    if (t) return t;
    return heroes().find((u) => u.id === g.unit) || heroes().find((u) => !u.owner) || heroes()[0] || null;
  }
  // Animals and helpers always act by themselves, and enemies do if the app plays them.
  const plays = (u) => !!u && (u.kind === 'pet' || (u.kind === 'foe' && world.auto.foes));
  const myTurn = () => { const u = actor(); return !!u && (world.mode !== 'fight' || world.turn === u.id); };
  const sheet = (u) => world.sheets[u?.charId];

  // ---------- Keeping characters and the game in step ----------

  // A character lives on its player's device. Whichever copy changed last wins.
  const PLAY = ['hp', 'mp', 'temp', 'xp', 'uses', 'conditions', 'death', 'items', 'coins', 'resting'];
  function sync() {
    if (!world) return;
    let changed = false;
    for (const u of heroes()) {
      const theirs = sheet(u), local = find(u.charId);
      if (!theirs || !local || (guest() && u.owner !== net.seat)) continue;
      if (theirs.updatedAt > local.updatedAt) {
        for (const k of PLAY) local[k] = structuredClone(theirs[k]);
        local.updatedAt = theirs.updatedAt;
        persist();
        store.onSave?.(local);
      } else if (local.updatedAt > theirs.updatedAt) {
        if (!guest()) { W.setSheet(world, local); changed = true; } else if (sentSheet !== local.updatedAt) { sentSheet = local.updatedAt; N.ask({ do: 'sheet', sheet: local }); }
      }
    }
    if (changed) { save(); N.publish(); }
    return changed;
  }
  setInterval(() => { if (world && !document.hidden && sync()) paint(); }, 1500);

  const hooks = { redraw() {}, news() {} };
  N.setHooks({
    changed() { const line = $('.net-line'); if (line) line.outerHTML = netLine(); if ($('#lobby')) $('#lobby').innerHTML = lobbyBody(); if (guest() || net.status === 'failed') { if (net.status === 'failed') world = null; hooks.redraw(); } },
    world(w) { const first = !world; world = w; if (first) g.tab = g.tab || 'map'; sync(); paint(); if (first) hooks.redraw(); },
    played() { after(); },
    removed(id) { W.removeUnit(world, id); },
    moved() { g.elsewhere = true; world = null; if ($('#dialog').open) $('#dialog').close(); hooks.redraw(); },
  });
  V.setVoiceHooks({
    changed() { set('.voice', voiceRow()); micButton(); if ($('#voice-box')) $('#voice-box').innerHTML = voiceBody(); glow(); },
    talking() { glow(); },
    held() { glow(); },
  });
  // Lights up whoever is speaking, on the map and in the row of voices.
  function glow() {
    board.talk(new Set(units().filter((u) => u.owner && voice.talking.has(u.owner)).map((u) => u.id)));
    for (const el of document.querySelectorAll('[data-voice]')) el.classList.toggle('talking', voice.talking.has(el.dataset.voice));
    $('.voice .hold')?.classList.toggle('held', voice.held);
  }

  // ---------- Doing things ----------

  function note(text) {
    g.note = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { g.note = ''; paint(); }, 3500);
    paint();
  }
  async function send(...intents) {
    let wrong = '';
    if (guest()) for (const i of intents) wrong ||= await N.ask(i);
    else { for (const i of intents) { wrong = W.act(world, null, i); if (wrong) break; } after(); }
    if (wrong) note(wrong);
    return wrong;
  }
  // Runs after anything changed on the dungeon master's device.
  function after() {
    if (guest() || !world) return;
    if (world.out) { world.out = false; save(); hooks.outside?.(); }
    tidy(world);
    sync();
    if (world.ask && master() && g.door !== world.ask.door) { chooseDoor(world.ask.door); g.tab = 'build'; }
    save();
    N.publish();
    paint();
    clearTimeout(foeTimer);
    const t = turn();
    if (plays(t)) foeTimer = setTimeout(() => { if (world && plays(turn())) { W.foeStep(world); after(); } }, board.wait() + 520);
  }
  const change = (fn) => { const wrong = fn(world); after(); if (typeof wrong === 'string' && wrong) note(wrong); };

  // Adds a dungeon without going there yet. The oldest one makes room if need be.
  function add(w) {
    const list = all().list;
    if (list.length >= MAX) { const old = [...list].sort((a, b) => a.started - b.started).find((x) => x.id !== all().open); list.splice(list.indexOf(old), 1); }
    list.unshift(w);
    return w;
  }
  // Leads the party, and everyone in the lobby, into another dungeon.
  function visit(id) {
    const to = all().list.find((w) => w.id === id), from = mine();
    if (!to || to === from) { if (to && world !== to) open(id); return; }
    if (!from || (net.role !== 'host' && (to.units.some((u) => u.kind === 'hero') || !from.units.some((u) => u.kind === 'hero')))) { open(id); return; }
    clearTimeout(foeTimer);
    W.moveParty(from, to);
    all().open = id;
    world = to;
    fresh();
    N.setWorld(world);
    after();
  }
  function start(place) {
    const w = W.newWorld({ name: g.plays === 'app' ? nameDungeon(place) : PLACES[place].name, place, style: g.style });
    if (g.plays === 'app') w.auto.rooms = true;
    add(w);
    all().open = w.id;
    open(w.id);
    if (g.plays === 'app') for (const ch of store.characters.slice(0, 4)) if (store.characters.length === 1) W.addHero(world, ch);
    g.tab = heroes().length ? 'map' : g.plays === 'app' ? 'me' : 'people';
    after();
    location.hash = '#/play';
  }
  const fresh = () => Object.assign(g, { tab: 'map', unit: null, aim: null, target: null, door: null, placing: null, carry: null, secrets: true, full: false, duel: null, voter: null });
  function open(id) {
    if (net.role) N.leave(false);
    sessionStorage.removeItem(SEATED);
    all().open = id;
    world = mine();
    fresh();
    N.setWorld(world);
    // A game that has a code was shared before, so open its lobby again.
    if (world?.code) N.host(world);
    after();
  }

  // ---------- Tapping the map ----------

  const doorAt = (x, y) => world.doors.find((d) => d.x === x && d.y === y && (!d.hidden || master()));
  const propAt = (x, y) => world.props.find((p) => p.x === x && p.y === y && W.PROPS[p.k].use && !p.used);
  const beside = (a, b) => W.far(a, b) <= 1 && (a.x === b.x || a.y === b.y);
  // The nearest square to stand on that touches something.
  function nextTo(u, o, straight) {
    const steps = world.mode === 'fight' ? u.steps : Infinity;
    return [...W.reach(world, u, steps).values()].filter((c) => !c.taken && (straight ? beside(c, o) : W.far(c, o) <= 1)).sort((a, b) => a.n - b.n)[0];
  }
  function goAnd(u, o, intent, straight) {
    if (straight ? beside(u, o) : W.far(u, o) <= 1) return send(intent);
    const c = nextTo(u, o, straight);
    if (!c) { note('You cannot get there.'); return ''; }
    return send({ do: 'move', unit: u.id, x: c.x, y: c.y }, intent);
  }

  function tap(x, y) {
    if (!world) return;
    const u = actor();
    const here = W.unitAt(world, x, y);
    if (g.placing) { place(x, y); return; }
    if (g.carry) { const id = g.carry; g.carry = null; change((w) => W.master.put(w, id, x, y)); return; }
    if (g.aim) { aimAt(x, y, here); return; }
    const d = doorAt(x, y);
    if (d && d.state !== 'open') {
      if (world.vote?.kind === 'door' && !world.vote.won && meet.voter() && meet.marks().some((o) => o.id === d.id)) { acts.vote(d.id); return; }
      if (master() && !d.to) { chooseDoor(d.id); g.tab = 'build'; paint(); return; }
      if (master() && !(world.mode === 'explore' && u)) { change((w) => W.master.openDoor(w, d)); return; }
      if (u?.kind === 'hero' && myTurn()) goAnd(u, d, { do: 'door', unit: u.id, id: d.id }, true);
      return;
    }
    if (here) {
      g.unit = here.id;
      g.target = here.kind === 'foe' && u && u !== here ? here.id : null;
      g.talk = false;
      if (master() && world.mode !== 'fight') g.tab = g.tab === 'map' ? 'map' : 'people';
      paint();
      return;
    }
    g.target = null;
    if (!u) { if (master()) note('Add a player first. Open Everyone.'); return; }
    if (!myTurn()) { note(`It is ${turn()?.name || 'somebody else'}’s turn.`); return; }
    const p = propAt(x, y);
    if (p && u.kind === 'hero') { goAnd(u, p, { do: 'use', unit: u.id, id: p.id }); return; }
    const r = world.rooms.find((q) => q.trap?.found && !q.trap.done && q.trap.x === x && q.trap.y === y);
    if (r && u.kind === 'hero') { if (W.far(u, r.trap) <= r.trap.r + 1) send({ do: 'disarm', unit: u.id, id: r.id }); else note('Walk next to the trap, then tap it again to disarm it.'); return; }
    if (!W.grid(world, !master()).cells.has(`${x},${y}`) && !d) { g.unit = null; paint(); return; }
    send({ do: 'move', unit: u.id, x, y });
  }
  const casting = () => (g.aim.scroll ? { do: 'scroll', unit: actor().id, id: g.aim.scroll } : { do: 'ability', unit: actor().id, id: g.aim.a.id });
  function aimAt(x, y, here) {
    const { aim } = g.aim, u = actor();
    if (aim.at === 'spot') { const c = casting(); g.aim = null; send({ ...c, x, y }); return; }
    if (!here || (aim.at === 'foe' && here === u)) { note(aim.at === 'foe' ? 'Tap an enemy.' : 'Tap yourself or a friend.'); return; }
    const intent = g.aim.i === undefined ? { ...casting(), target: here.id } : { do: 'attack', unit: u.id, i: g.aim.i, target: here.id };
    g.aim = null;
    g.target = null;
    send(intent);
  }
  function place(x, y) {
    const { k, v, boss } = g.placing;
    change((w) => {
      if (k === 'prop') return W.master.prop(w, v, x, y);
      if (k === 'tile') return W.master.tile(w, x, y, v);
      if (k === 'clear') { const u = W.unitAt(w, x, y); if (u?.kind === 'foe') W.removeUnit(w, u.id); else W.master.clear(w, x, y); return ''; }
      if (!W.grid(w).cells.has(`${x},${y}`)) return 'Choose a square inside a room.';
      const f = W.addFoe(w, v, { x, y }, boss);
      if (f) W.startFight(w);
      return f ? '' : 'That square is not free.';
    });
  }

  // ---------- Building ----------

  const options = () => ({ place: g.opts.place || world.place, size: g.opts.size, shape: g.opts.shape, inside: g.opts.inside });
  function chooseDoor(id) {
    g.door = id;
    const d = world.doors.find((x) => x.id === id);
    g.plans = d ? W.ideas(world, d, options()) : [];
    if (d) board.look(d.x + 0.5, d.y + 0.5);
  }
  function buildIt(i) {
    const d = world.doors.find((x) => x.id === g.door), p = g.plans[i];
    if (!d || !p) return;
    change((w) => {
      const waiting = w.ask?.door === d.id;
      const r = W.build(w, d, p);
      Object.assign(g, { door: null, plans: [], tab: waiting ? 'map' : g.tab });
      if (waiting) W.master.openDoor(w, d); else board.look(r.x + r.rows[0].length / 2, r.y + r.rows.length / 2);
    });
  }

  // ---------- Pieces of the page ----------

  const btn = (act, text, cls = '', extra = '') => `<button${cls ? ` class="${cls}"` : ''} data-do="game:${act}"${extra}>${text}</button>`;
  const face = (u) => icon(u.pic);
  const pct = (n, m) => (m ? Math.round((n / m) * 100) : 0);
  const bar = (kind, name, n, max, more = '') => `<div class="bar ${kind}" style="--fill:${pct(n, max)}%"><span>${name}</span><b>${n}<small>/${max}${more}</small></b></div>`;
  const steps = (n) => `${n} ${n === 1 ? 'step' : 'steps'}`;

  function netLine() {
    const text = net.role === 'host' ? (net.status === 'on' ? `${net.guests.filter((x) => x.online).length} online` : 'Connecting…') : guest() ? (net.status !== 'on' ? 'Connecting…' : net.hostOnline ? '' : 'Dungeon master away') : '';
    return `<span class="net-line${net.status === 'on' && net.hostOnline ? ' good' : ''}">${text}</span>`;
  }
  function header() {
    const t = turn();
    const place = `${PLACES[world.place].name}${world.floor !== 1 ? `, ${W.floorName(world.floor)}` : ''}`;
    return `<a class="quiet button back" href="${guest() ? `#/c/${actor()?.charId}/play` : mapLink()}" aria-label="${guest() ? 'Leave the table' : 'World map'}">‹</a>
      <p class="where"><b>${esc(world.name)}</b><small>${t ? `Round ${world.round}` : esc(place === world.name ? (world.auto.rooms ? 'The app runs this one' : 'Exploring') : place)}</small></p>
      ${netLine()}<span class="mic-spot">${micHtml()}</span>
      ${guest() ? '' : `${btn('invite', `${icon('g.invite')}<span>Invite</span>`, 'primary')}${btn('settings', icon('g.paint'), 'calm', ' aria-label="Look and options"')}`}`;
  }
  // ---------- Voice ----------

  const micHtml = () => (net.role && net.status !== 'failed' && !voice.on ? btn('voice', icon('g.mic'), 'calm', ` aria-label="Join the voice chat"${voice.busy || net.status !== 'on' ? ' disabled' : ''}`) : '');
  const micButton = () => { const el = $('.mic-spot'); if (el && el.innerHTML !== micHtml()) el.innerHTML = micHtml(); };
  const voiceIcon = (id) => { const u = units().find((x) => x.owner && x.owner === id); return u ? face(u) : icon('k.roll'); };
  function voiceRow() {
    if (!net.role) return '';
    const others = voice.people.filter((p) => !p.me);
    const error = voice.error ? `<p class="notice">${esc(voice.error)}</p>` : '';
    if (!voice.on) return others.length ? `<p>${esc(others.map((p) => p.name).join(', '))} ${others.length === 1 ? 'is' : 'are'} in voice chat.</p>${btn('voice', 'Join', 'primary')}${error}` : error && `${error}${btn('justlisten', 'Just listen', 'calm')}`;
    const mine = voice.listening ? '<span class="muted">Listening</span>' : voice.prefs.ptt ? `<button class="primary hold" data-hold>Hold to talk</button>` : btn('mute', `${icon(voice.muted ? 'g.micoff' : 'g.mic')}<span>${voice.muted ? 'Unmute' : 'Mute'}</span>`, voice.muted ? 'danger' : 'calm');
    const chip = (p) => `<li class="${p.state}${p.muted ? ' muted-voice' : ''}" data-voice="${p.id}" title="${esc(p.name)}">${voiceIcon(p.id)}<span>${esc(p.me ? 'You' : p.id === 'dm' ? 'DM' : p.name)}</span>${p.muted ? icon('g.micoff') : ''}</li>`;
    return `${mine}<ul>${voice.people.map(chip).join('')}</ul>${btn('voicebox', '•••', 'quiet', ' aria-label="Voice options"')}${error}`;
  }
  function voiceBody() {
    if (!voice.on) return '<p>You are not in the voice chat.</p>';
    const others = voice.people.filter((p) => !p.me);
    const said = { on: '', connecting: 'Connecting…', blocked: 'A direct line is not working. One of your networks is blocking it. Another Wi-Fi or mobile data often helps.' };
    return `${others.length ? `<ul class="voices">${others.map((p) => `<li data-voice="${p.id}">${voiceIcon(p.id)}<label>${esc(p.name)}<input type="range" min="0" max="1" step="0.05" value="${voice.prefs.volume[p.id] ?? 1}" data-input="game:volume:${p.id}" aria-label="Volume of ${esc(p.name)}" /></label>${said[p.state] ? `<small>${said[p.state]}</small>` : ''}</li>`).join('')}</ul>` : '<p class="muted">Nobody else is here yet.</p>'}
      ${voice.listening ? '' : `<label class="check"><input type="checkbox" data-change="game:ptt"${voice.prefs.ptt ? ' checked' : ''} /><span>Hold to talk<small>Others hear you only while you hold the button, or the V key.</small></span></label>`}
      <div class="row">${btn('hangup', 'Leave voice chat', 'danger')}</div>`;
  }
  addEventListener('pointerdown', (e) => { if (e.target.closest?.('[data-hold]')) { e.preventDefault(); V.hold(true); } });
  for (const kind of ['pointerup', 'pointercancel', 'blur']) addEventListener(kind, () => V.hold(false));
  addEventListener('contextmenu', (e) => { if (e.target.closest?.('[data-hold]')) e.preventDefault(); });
  const typing = (e) => e.target.closest?.('input, textarea, select, [contenteditable]');
  addEventListener('keydown', (e) => { if ((e.code === 'KeyV' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e)) || (e.target.closest?.('[data-hold]') && (e.key === ' ' || e.key === 'Enter'))) { if (voice.on && voice.prefs.ptt) { e.preventDefault(); V.hold(true); } } });
  addEventListener('keyup', (e) => { if (['KeyV', 'Space', 'Enter'].includes(e.code)) V.hold(false); });

  function strip() {
    if (world.mode !== 'fight') return '';
    const list = world.order.map((id) => units().find((u) => u.id === id)).filter(Boolean);
    const at = Math.max(0, list.findIndex((u) => u.id === world.turn));
    return [...list.slice(at), ...list.slice(0, at)].slice(0, 12).map((u, i) => `<li class="${i ? '' : 'now'}${u.hp ? '' : ' down'}" style="--hue:${u.hue}">${btn(`look:${u.id}`, `${face(u)}<i style="--fill:${pct(u.hp, u.max)}%"></i>`, '', ` aria-label="${esc(u.name)}, ${u.hp} of ${u.max} health"`)}</li>`).join('');
  }

  // The one line that says what to do next.
  function prompt() {
    const u = actor();
    if (g.note) return `<p>${esc(g.note)}</p>`;
    if (net.role && net.status === 'lost') return `<p>${guest() ? 'The connection dropped. Getting you back in…' : 'The connection dropped. Your game is safe here, and your players come back on their own.'}</p>`;
    if (guest() && !net.hostOnline) return '<p>The dungeon master stepped away. Everything is saved, and the game goes on when they are back.</p>';
    if (g.placing) return `<p>Tap the map to ${g.placing.k === 'clear' ? 'remove things' : `add: <b>${esc(g.placing.name)}</b>`}.</p>${btn('placed', 'Done', 'primary')}`;
    if (g.carry) return `<p>Tap where <b>${esc(units().find((x) => x.id === g.carry)?.name || '')}</b> should stand.</p>${btn('drop', 'Cancel', 'calm')}`;
    if (g.aim) return `<p><b>${esc(g.aim.a.name)}.</b> ${{ spot: g.aim.aim.go ? 'Tap where you want to go.' : 'Tap where it should land.', foe: 'Tap an enemy.', friend: 'Tap yourself or a friend.' }[g.aim.aim.at]}${g.aim.aim.range === 1 ? ' They must be next to you.' : ''}</p>${btn('unaim', 'Cancel', 'calm')}`;
    if (world.ask) return master() ? `<p><b>${esc(world.ask.by)}</b> opened a door. What is behind it?</p>${btn('asked', 'Choose', 'primary')}` : '<p>The dungeon master is making the next room…</p>';
    const said = meet.line();
    if (said && !(world.vote?.won && u && around(u))) return `${said}${['party', 'people'].includes(g.tab) && !g.page ? '' : btn('meet', 'Open', 'primary')}`;
    if (!heroes().length) return guest() ? '<p>Joining the party…</p>' : `<p>Nobody is here yet.</p>${btn('tab:' + (master() ? 'people' : 'me'), 'Add a player', 'primary')}`;
    const t = turn();
    if (t && !myTurn()) return `<p><b>${esc(t.name)}</b> is taking a turn.</p>`;
    if (!u) return '';
    const target = units().find((x) => x.id === g.target);
    if (target && u.kind === 'hero') return targetLine(u, target);
    if (t && u.kind !== 'hero') return plays(u) ? `<p><b>${esc(u.name)}</b> is taking a turn…</p>` : `<p><b>${esc(u.name)}.</b> ${steps(u.steps)}${u.act ? ', one attack' : ''}. Tap to move.</p>${btn('playfoe', 'Play it for me', 'calm')}${btn('end', 'End turn', 'primary')}`;
    const near = around(u);
    if (!t && world.market && !near && u.kind === 'hero') return `<p>The party is in <b>${esc(world.market.name)}</b>.</p>${btn('market', `${icon('g.shop')}<span>Market</span>`, 'primary with-icon')}`;
    if (t) {
      if (u.hp === 0) { const dead = sheet(u)?.death; return dead && dead.pass < 3 && dead.fail < 3 && u.act > 0 ? `<p><b>${esc(u.name)}</b> is dying: ${dead.pass} good, ${dead.fail} bad.</p>${btn('do:death', 'Roll a death save', 'primary')}` : `<p><b>${esc(u.name)}</b> is down.</p>${btn('end', 'End turn', 'primary')}`; }
      return `<p><b>${guest() || heroes().length === 1 ? 'Your turn' : `${esc(u.name)}’s turn`}.</b> ${steps(u.steps)}${u.act > 1 ? `, ${u.act} actions` : u.act > 0 ? ', one action' : more(u) ? ', one more attack' : ''}.</p>${u.act > 0 ? near : ''}${btn('end', 'End turn', u.act > 0 ? 'calm' : 'primary')}`;
    }
    if (u.kind === 'hero' && u.hp === 0) return `<p><b>${esc(u.name)}</b> is down.${guest() ? ' A friend or the dungeon master can heal you.' : ''}</p>${guest() ? '' : btn('rest', 'Sleep until morning', 'primary')}`;
    const xp = u.kind === 'hero' && sheet(u)?.xp;
    if (world.done && u.kind === 'hero') return `<p><b>${esc(world.name)}</b> is cleared.</p>${near.replace(/<button[^>]*>Leave for the world map<\/button>/, '')}${btn('toexit', 'Leave for the world map', 'primary')}${xp ? `<a class="button calm" href="#/c/${u.charId}/play">Spend ${xp} XP</a>` : ''}`;
    const r = u.kind === 'hero' && W.roomOf(world, u), look = r && r.inside !== 'start' && !r.tried?.includes(u.id) ? btn('do:search', 'Search the room', 'calm') : '';
    return near ? near + look : `<p>${heroes().length > 1 && !guest() ? `<b>${esc(u.name)}.</b> ` : ''}Tap the floor to walk, or a door to open it.</p>${look}${xp ? `<a class="button calm" href="#/c/${u.charId}/play">Spend ${xp} XP</a>` : ''}`;
  }
  function around(u) {
    if (u.kind !== 'hero') return '';
    const found = [];
    let heard = '';
    for (const d of world.doors) if (d.state !== 'open' && !d.hidden && beside(u, d)) {
      found.push(btn(`do:door:${d.id}`, d.state === 'locked' ? 'Force the lock' : 'Open the door', 'primary'));
      if (!d.heard) found.push(btn(`do:listen:${d.id}`, 'Listen', 'calm'));
      if (d.note) heard = `<p>Behind it: ${esc(d.note)}.</p>`;
    }
    for (const p of world.props) if (W.PROPS[p.k].use && !p.used && W.far(u, p) <= 1) found.push(btn(`do:use:${p.id}`, W.PROPS[p.k].use, 'primary'));
    for (const r of world.rooms) if (r.trap?.found && !r.trap.done && W.far(u, r.trap) <= r.trap.r + 1) found.push(btn(`do:disarm:${r.id}`, 'Disarm the trap', 'primary'));
    return found.length ? `<span class="near">${heard}${found.slice(0, 3).join('')}</span>` : '';
  }
  const health = (u) => { const p = pct(u.hp, u.max); return p === 100 ? 'unhurt' : p > 50 ? 'hurt' : p > 0 ? 'badly hurt' : 'down'; };
  // An attack that is left after the action is gone.
  const more = (u) => u.kind === 'hero' && derive(sheet(u)).attacks.some((_, i) => W.canSwing(world, u, i));
  // Ways to deal with an enemy without a weapon, with the odds of each.
  function talkLine(u, target) {
    const ways = W.talksWith(world, u, target), n = W.far(u, target);
    const list = n > 6 || W.talkedTo(world, u, target) ? [] : ways.map((k) => btn(`talk:${k}`, `${W.TALKS[k][0]} <small>${W.talkOdds(world, u, target, k).chance}%</small>`, 'primary'));
    const why = !ways.length ? `${esc(target.name)} cannot be talked to.` : W.talkedTo(world, u, target) ? 'They have heard enough from you.' : n > 6 ? 'They are too far away to hear you.' : 'If it works they leave the fight, and everyone still gets the XP. It is easier once they are hurt.';
    return `<p>${why}</p>${list.join('')}${n <= 1 && !(target.fx || []).some((f) => f.k === 'robbed') ? btn('steal', 'Steal', 'calm') : ''}${btn('notalk', 'Back', 'calm')}`;
  }
  function targetLine(u, target) {
    if (g.talk) return talkLine(u, target);
    const d = derive(sheet(u)), n = W.far(u, target);
    const can = d.attacks.map((a, i) => ({ a, i })).filter(({ a, i }) => n <= W.reachOf(world, u, a.style === 'ranged') && (world.mode !== 'fight' || W.canSwing(world, u, i)));
    const state = W.knows(world, u, target) ? `has ${W.studied(world, target).replace(/\.$/, '')}` : `is ${health(target)}`;
    if (world.mode === 'fight' && u.act < 1 && !can.length) return `<p><b>${esc(target.name)}</b> ${state}. You have used your action.</p>${btn('end', 'End turn', 'primary')}`;
    return `<p><b>${esc(target.name)}</b> ${state}${can.length ? '.' : ', and too far for your weapons.'}</p>${can.length ? can.slice(0, 3).map(({ a, i }) => btn(`hit:${i}`, esc(a.name), 'primary')).join('') : btn('closer', 'Move closer', 'primary')}${btn('tab:act', 'Abilities', 'calm')}${u.act > 0 ? btn('talk', 'Talk', 'calm') : ''}${turn() === u ? btn('end', 'End turn', 'calm') : ''}`;
  }

  // ---------- Panels ----------

  function actPanel(u) {
    if (!u) return seatPanel();
    if (u.kind === 'pet') return `<div class="self" style="--hue:${u.hue}">${face(u)}<div><h2>${esc(u.name)}</h2><small>${u.hp} of ${u.max} health. It acts by itself.</small></div></div>`;
    if (u.kind === 'foe') return foePanel(u);
    const ch = sheet(u);
    if (!ch) return '<p class="muted">Waiting for this character.</p>';
    const d = derive(ch), turnNow = myTurn() && u.hp > 0, ready = turnNow && (world.mode !== 'fight' || u.act > 0);
    const tile = (act, pic, name, small, hue, off, can = ready) => `<li><button class="tile${off ? ' spent' : ''}" style="--hue:${hue}" data-do="game:${act}"${can ? '' : ' disabled'}>${icon(pic)}<strong>${esc(name)}</strong><small>${small}</small></button></li>`;
    const weapons = d.attacks.map((a, i) => tile(`ready:${i}`, a.style === 'unarmed' ? 'wpn.unarmed' : a.style === 'ranged' ? 'wpn.ranged' : 'wpn.melee', a.name, `${a.dice} damage`, 190, false, turnNow && (world.mode !== 'fight' || W.canSwing(world, u, i))));
    const active = d.owned.filter(usable), always = d.owned.filter((a) => !usable(a) && !powerOf(a).dm), ask = d.owned.filter((a) => powerOf(a).dm);
    const powers = active.map((a) => tile(`cast:${a.id}`, a.path.id, a.name, canUse(ch, a) ? [a.mp && `${a.mp} MP`, a.dmg || (a.heal && `heals ${a.heal}`)].filter(Boolean).join(', ') || (powerOf(a).free ? 'Free' : 'Ready') : 'Rest first', a.path.hue, !canUse(ch, a), turnNow && (world.mode !== 'fight' || u.act > 0 || W.isFree(u, a))));
    const asks = ask.map((a) => tile(`cast:${a.id}`, a.path.id, a.name, 'Needs a dungeon master', a.path.hue, world.auto.rooms, turnNow));
    const drinks = ch.items.filter((i) => i.kind === 'other' && drinking(i.name)).map((i) => tile(`drink:${i.id}`, 'cra.alchemy', `${i.name.replace(/ *\(.*/, '')}${i.qty > 1 ? ` × ${i.qty}` : ''}`, esc(drinking(i.name).text), 350));
    const scrolls = ch.items.filter((i) => i.kind === 'scroll').map((i) => tile(`read:${i.id}`, ABILITIES.get(i.spell).path.id, `${i.name}${i.qty > 1 ? ` × ${i.qty}` : ''}`, 'Works once', ABILITIES.get(i.spell).path.hue));
    const moves = world.mode === 'fight' ? [tile('do:dash', 'dex.mobility', 'Run', 'Move twice as far', 130), tile('do:dodge', 'dex.reaction', 'Dodge', 'Harder to hit', 60), tile('do:hide', 'dex.stealth', 'Hide', 'Then strike first', 280)] : [];
    return `${selfHead(u, ch, d)}
      ${world.mode === 'fight' && !myTurn() ? '<p class="muted">You can act on your turn.</p>' : ''}
      <ul class="tiles">${[...weapons, ...powers, ...drinks, ...scrolls, ...moves, ...asks].join('')}</ul>
      ${always.length ? `<details${ui('always')}><summary>Always on (${always.length})</summary><ul class="always">${always.map((a) => `<li><strong>${esc(a.name)}</strong><small>${esc(inPlay(a))}</small></li>`).join('')}</ul></details>` : ''}
      ${turn() === u ? btn('end', 'End turn', 'primary') : ''}
      ${ch.xp && world.mode !== 'fight' ? `<a class="button calm" href="#/c/${ch.id}/traits">Learn something new, ${ch.xp} XP</a>` : ''}`;
  }
  const pets = () => units().filter((u) => u.kind === 'pet');
  const selfHead = (u, ch, d) => `<div class="self" style="--hue:${u.hue}">${face(u)}<div><h2>${esc(u.name)}</h2><div class="bars">${bar('hp', 'Health', u.hp, u.max, u.temp ? ` +${u.temp}` : '')}${d.maxMp ? bar('mp', 'Magic', ch.mp, d.maxMp) : ''}</div></div></div>${u.conditions.length ? `<p class="notice">${u.conditions.join(', ')}</p>` : ''}`;

  function mePanel(u) {
    const others = !guest() && store.characters.filter((c) => !world.units.some((x) => x.charId === c.id));
    const add = guest() ? '' : seatPanel(others);
    if (!u || u.kind !== 'hero') return add;
    const ch = sheet(u), d = derive(ch);
    return `${heroes().length > 1 && !guest() ? `<div class="chips">${heroes().map((x) => btn(`pick:${x.id}`, esc(x.name), 'chip', ` aria-pressed="${x === u}"`)).join('')}</div>` : ''}
      ${selfHead(u, ch, d)}
      <div class="stats"><div class="stat"><span>Armor</span><b>${d.ac}</b></div><div class="stat"><span>Steps</span><b>${u.speed}</b></div><div class="stat"><span>XP</span><b>${ch.xp}</b></div></div>
      <h3>Try something</h3><div class="chips">${DISCIPLINES.map((x) => btn(`check:score:${x.key}`, `${x.name} <b>${signed(d.mods[x.key])}</b>`, 'chip')).join('')}</div>
      <details><summary>Skills</summary><div class="chips">${d.skills.map((s) => btn(`check:skill:${s.name}`, `${s.name} <b>${signed(s.mod)}</b>`, 'chip')).join('')}</div></details>
      ${world.market ? btn('market', `${icon('g.shop')}<span>The market in ${esc(world.market.name)}</span>`, 'primary with-icon') : ''}
      <details${ui('bag')}><summary>Carried, and ${coins(purse(ch))}</summary>${ch.items.length ? `<ul class="goods">${ch.items.map((i) => `<li>${icon(picOf(i))}<span class="item-name"><strong>${esc(i.name)}${i.qty > 1 ? ` × ${i.qty}` : ''}</strong><small>${esc(about(i))}</small></span>${['weapon', 'armor', 'shield', 'charm'].includes(i.kind) ? btn(`wear:${i.id}`, i.equipped ? 'In use' : 'Use', 'chip', ` aria-pressed="${i.equipped}" aria-label="${i.equipped ? 'Stop using' : 'Use'} ${esc(i.name)}"`) : ''}</li>`).join('')}</ul>` : '<p>Nothing yet.</p>'}</details>
      <details><summary>Token color</summary><div class="chips">${W.HERO_COLORS.map((h) => btn(`color:${h}`, '', 'swatch', ` style="--hue:${h}" aria-label="Color ${h}" aria-pressed="${u.hue === h}"`)).join('')}</div></details>
      <a class="button calm" href="#/c/${ch.id}/play">Open the full sheet</a>${!guest() && !master() && world.mode === 'explore' ? btn('rest', 'Sleep until morning', 'calm') : ''}${add}`;
  }
  function seatPanel(spare = store.characters.filter((c) => !world.units.some((x) => x.charId === c.id))) {
    if (guest()) return '<p class="muted">Joining the party…</p>';
    return `<h3>${heroes().length ? 'Add another player' : 'Who is playing?'}</h3>
      ${spare.length ? `<div class="chips">${spare.map((c) => btn(`join:${c.id}`, `+ ${esc(c.name)}`, 'primary')).join('')}</div>` : `<p class="muted">${store.characters.length ? 'Every character on this device is here already.' : 'Make a character here, or let friends join from their own phones.'}</p><a class="button calm" href="#/">Make a character</a>`}
      <div class="row wrap">${btn('invite', 'Invite people with a link', 'calm')}</div>`;
  }

  function logPanel() {
    const list = world.log.filter((l) => l.text).slice(-60).reverse();
    return `<div class="dice small">${[4, 6, 8, 10, 12, 20, 100].map((n) => `<button class="pick-die" data-do="game:roll:${n}" aria-label="Roll a d${n}">${die(n)}<span>d${n}</span></button>`).join('')}</div>
      <form class="say" data-form="game:say"><input name="text" maxlength="300" placeholder="Say something, or roll 2d6+3" aria-label="Message or dice" autocomplete="off" data-keep="say" /><button>Send</button></form>
      <ol class="story-log">${list.map((l) => `<li class="t-${l.tone}">${l.roll ? `<b class="${l.roll.natural === 20 ? 'good' : l.roll.natural === 1 ? 'bad' : ''}">${l.roll.total}</b>` : '<b></b>'}<p>${l.who ? `<strong>${esc(l.who)}</strong> ` : ''}${esc(l.text)}</p></li>`).join('')}</ol>`;
  }

  const LISTS = { size: [['', 'Any size'], ...Object.entries(W.SIZES).map(([k, v]) => [k, v[0]])], shape: [['', 'Any shape'], ...Object.entries(W.SHAPES)], inside: Object.entries(W.INSIDE), place: W.placeNames.map((k) => [k, PLACES[k].name]) };
  const choice = (name, label, now) => `<label>${label}<select data-change="game:opt:${name}">${LISTS[name].map(([k, v]) => `<option value="${k}"${k === now ? ' selected' : ''}>${v}</option>`).join('')}</select></label>`;
  const crowd = (foes) => { const n = {}; for (const f of foes) { const e = C.enemy(f.ref); if (e) n[e.name] = (n[e.name] || 0) + 1; } return Object.entries(n).map(([k, v]) => (v > 1 ? `${v} × ${k}` : k)).join(', '); };
  function buildPanel() {
    const d = world.doors.find((x) => x.id === g.door && !x.to);
    const open = world.doors.filter((x) => !x.to);
    if (d) {
      return `<h2>What is behind this door?</h2>
        <div class="plans">${g.plans.map((p, i) => `<button class="plan" style="--hue:${PLACES[p.room.place].hue}" data-do="game:build:${i}"><canvas data-art="plan:${i}"></canvas><strong>${esc(p.room.name)}</strong><small>${crowd(p.foes) || W.INSIDE[p.room.inside]}</small></button>`).join('') || '<p>There is no space here for that. Try a smaller room.</p>'}</div>
        <div class="row wrap">${btn('again', 'Three others', 'calm')}${btn('rubble', 'Nothing, it is blocked', 'quiet')}${world.ask ? '' : btn('nodoor', 'Back', 'quiet')}</div>
        <details${ui('opts')}><summary>Choose exactly</summary><div class="pair two">${choice('inside', 'What is inside', g.opts.inside)}${choice('place', 'Kind of place', options().place)}${choice('size', 'Size', g.opts.size)}${choice('shape', 'Shape', g.opts.shape)}</div></details>`;
    }
    const kinds = [['things', 'Things'], ['foes', 'Enemies'], ['ground', 'Ground']];
    const pick = (k, v, name, pic, hue) => btn(`place:${k}:${v}`, `${pic}<strong>${esc(name)}</strong>`, 'tile', ` style="--hue:${hue}" aria-pressed="${g.placing?.k === k && g.placing?.v === v}"`);
    const found = C.allEnemies().filter((e) => `${e.name} ${e.kind}`.toLowerCase().includes(g.foe.toLowerCase())).sort((a, b) => a.danger - b.danger);
    const body = { things: () => Object.entries(W.PROPS).filter(([k]) => k !== 'exit').map(([k, p]) => pick('prop', k, p.name, `<canvas data-art="prop:${k}"></canvas>`, 60)).join(''),
      foes: () => found.slice(0, 40).map((e) => pick('foe', e.id, e.name, icon(e.id.startsWith('own-') ? 't.own' : `e.${e.id}`), e.hue)).join(''),
      ground: () => [['~', 'Water', 't.water', 230], [':', 'Rubble', 'mag.stone', 60], ['#', 'Floor', 't.room', 130]].map(([v, n, p, h]) => pick('tile', v, n, icon(p), h)).join('') }[g.kind]();
    return `<p>${open.length ? `Tap a door marked <b class="q">?</b> to build what is behind it.` : 'Every door leads somewhere now.'}</p>
      ${open.length ? btn('nextdoor', 'Build the next room', 'primary large') : ''}
      <h3>Put something on the map</h3>
      <div class="switch" role="group" aria-label="Kind">${kinds.map(([k, n]) => btn(`kind:${k}`, n, '', ` aria-pressed="${g.kind === k}"`)).join('')}</div>
      ${g.kind === 'foes' ? `<input type="search" data-input="game:foe" data-keep="foe" value="${esc(g.foe)}" placeholder="Search enemies" aria-label="Search enemies" />` : ''}
      <div class="tiles">${body}</div>
      ${btn('place:clear:x', 'Remove things', 'calm')}
      <a class="button calm" href="${mapLink()}">Travel on the world map</a>
      <details${ui('floor')}><summary>Leave for a new place</summary><p class="muted">The party moves on. A door there leads back here.</p><div class="tiles">${W.placeNames.map((k) => btn(`travel:${k}`, `${icon(PLACES[k].pic)}<strong>${PLACES[k].name}</strong>`, 'tile', ` style="--hue:${PLACES[k].hue}"`)).join('')}</div></details>`;
  }
  const folds = new Set();
  const ui = (id) => ` data-gfold="${id}"${folds.has(id) ? ' open' : ''}`;

  const unitLine = (u) => `<li><button class="line" style="--hue:${u.hue}" data-do="game:select:${u.id}">${face(u)}<span><strong>${esc(u.name)}</strong><small>${[u.owner && guestName(u.owner), `Armor ${u.ac}`, ...u.conditions].filter(Boolean).map(esc).join(', ')}</small></span><span class="bar life${pct(u.hp, u.max) <= 25 ? ' low' : pct(u.hp, u.max) <= 50 ? ' half' : ''}" style="--fill:${pct(u.hp, u.max)}%"><b>${u.hp || 'Down'}</b></span></button></li>`;
  const guestName = (id) => (net.guests.find((x) => x.id === id) ? (net.guests.find((x) => x.id === id).online ? 'online' : 'away') : '');
  function peoplePanel() {
    const u = units().find((x) => x.id === g.unit);
    if (u && g.page === 'unit') return unitPanel(u);
    const foes = units().filter((x) => x.kind === 'foe'), here = foes.filter((x) => W.shown(world, x)), away = foes.filter((x) => !W.shown(world, x));
    return `${meet.block()}${heroes().length ? `<ul class="fighters">${[...heroes(), ...pets()].map(unitLine).join('')}</ul>` : ''}
      ${here.length ? `<h3>Enemies here</h3><ul class="fighters">${here.map(unitLine).join('')}</ul>` : ''}
      ${here.length ? (world.mode === 'fight' ? btn('stop', 'Stop the fight', 'calm') : btn('fight', 'Start the fight', 'primary')) : ''}
      ${away.length ? `<details${ui('away')}><summary>Waiting in other rooms (${away.length})</summary><ul class="fighters">${away.map(unitLine).join('')}</ul></details>` : ''}
      ${seatPanel()}
      ${heroes().length ? `<h3>For the whole party</h3><div class="row wrap">${btn('rest', 'Sleep until morning', 'calm')}${[1, 3, 5].map((n) => btn(`xp:${n}`, `+${n} XP`, 'calm')).join('')}</div>` : ''}${meet.begin()}`;
  }
  function unitPanel(u) {
    const hero = u.kind === 'hero', s = u.kind === 'foe' ? W.foeStats(u) : null;
    return `<div class="row">${btn('everyone', '‹ Everyone', 'quiet')}${btn(`carry:${u.id}`, 'Move', 'calm')}</div>
      <div class="self" style="--hue:${u.hue}">${face(u)}<div><h2>${esc(u.name)}</h2><small>${u.hp} of ${u.max} health${u.temp ? `, ${u.temp} extra` : ''}. Armor ${u.ac}</small></div></div>
      ${s && world.turn === u.id ? attacks(u, s) : ''}
      <div class="switch" role="group" aria-label="Hurt or heal">${[['hurt', 'Hurt'], ['mend', 'Heal']].map(([k, n]) => btn(`pad:${k}`, n, '', ` aria-pressed="${g.pad === k}"`)).join('')}</div>
      <div class="pad ${g.pad}">${[1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20].map((n) => btn(`amount:${u.id}:${n}`, n, '', ` aria-label="${g.pad === 'hurt' ? 'Hurt' : 'Heal'} ${n}"`)).join('')}</div>
      ${hero ? `<div class="row wrap"><span><b>${sheet(u)?.xp || 0} XP</b> to spend</span><span class="row">${[-5, -1, 1, 3, 5].map((n) => btn(`xpfor:${u.id}:${n}`, n > 0 ? `+${n}` : `−${-n}`, 'calm', ` aria-label="${n > 0 ? 'Give' : 'Take'} ${Math.abs(n)} XP"`)).join('')}</span></div>` : ''}
      <details${ui('cond')}><summary>Conditions${u.conditions.length ? ` (${u.conditions.length})` : ''}</summary><div class="chips">${Object.keys(CONDITIONS).map((k) => btn(`cond:${u.id}:${k}`, k, 'chip', ` aria-pressed="${u.conditions.includes(k)}"`)).join('')}</div></details>
      ${s ? `<p class="muted">${esc(s.text)}</p>` : !hero ? '' : `<details${ui('acts')}><summary>Act for ${esc(u.name)}</summary>${actPanel(u)}</details>`}
      ${btn(`remove:${u.id}`, hero ? 'Remove from the game' : 'Remove', 'danger')}`;
  }
  const attacks = (u, s) => `<div class="row wrap">${s.attacks.map((a, i) => btn(`foehit:${i}`, `${esc(a.name)}${a.dmg ? ` <small>${a.dmg}</small>` : ''}`, 'danger')).join('')}</div>`;
  const foePanel = (u) => { const s = W.foeStats(u); return s ? `<div class="self" style="--hue:${u.hue}">${face(u)}<div><h2>${esc(u.name)}</h2><small>${u.hp} of ${u.max} health</small></div></div>${attacks(u, s)}` : ''; };

  function storyPanel() {
    const s = C.getTable().story;
    if (!s) return '<h2>No story yet</h2><p>Pick one of nine ready-made stories, or write your own. It will show up here while you play.</p><a class="button primary" href="#/dm/story">Choose a story</a>';
    const x = s.scenes[s.at], on = world?.scene?.text === x.read && x.read;
    return `<small>${esc(s.title)}, scene ${s.at + 1} of ${s.scenes.length}</small><h2>${esc(x.name)}</h2>
      <p class="read">${esc(x.read || 'Nothing to read aloud here.')}</p>
      ${x.read && world ? btn(on ? 'hidescene' : 'showscene', on ? 'Hide it from the players' : 'Show it to the players', on ? 'calm' : 'primary') : ''}
      ${x.secret ? `<details${ui('secret')}><summary>Only you know</summary><p>${esc(x.secret)}</p></details>` : ''}
      ${x.choices.map(([a, b]) => `<details><summary>${esc(a)}</summary><p>${esc(b)}</p></details>`).join('')}
      ${x.fight && heroes().length ? btn('storyfight', 'Bring in the enemies', 'calm') : ''}
      <div class="row">${btn('scene:-1', 'Back', 'quiet', s.at ? '' : ' disabled')}${btn('scene:1', 'Next scene', 'calm', s.at < s.scenes.length - 1 ? '' : ' disabled')}</div>
      <a class="muted" href="#/dm/story">Open the story page</a>`;
  }

  // Players see their friends here, and everything the party decides together.
  function partyPanel() {
    return `${meet.block()}${heroes().length ? `<ul class="crew">${heroes().map((x) => `<li style="--hue:${x.hue}">${face(x)}<span>${esc(x.name)}<small>${x.hp ? `${x.hp} of ${x.max} health` : 'Down'}</small></span></li>`).join('')}</ul>` : '<p>Nobody is here yet.</p>'}
      ${world.atlas || !guest() ? `<a class="button calm" href="${mapLink()}">World map</a>` : ''}${meet.begin()}`;
  }
  const mapLink = () => (guest() || world?.auto.rooms || hooks.hasMap?.() ? '#/world' : '#/dm/world');

  const tabs = () => (master() ? MASTER_TABS : PLAYER_TABS);
  function panel() {
    const u = actor();
    return { map: () => '', act: () => actPanel(u), me: () => mePanel(u), log: logPanel, party: partyPanel, build: buildPanel, people: peoplePanel, story: storyPanel }[g.tab]();
  }

  // ---------- Putting it on screen ----------

  function put(el, html) {
    const was = document.activeElement, inside = el.contains(was);
    const keep = inside && was.dataset.keep, act = inside && was.dataset.do;
    const typed = Object.fromEntries([...el.querySelectorAll('input[data-keep]')].map((i) => [i.dataset.keep, i.value]));
    const range = keep ? [was.selectionStart, was.selectionEnd] : null;
    el.innerHTML = html;
    el.was = html;
    for (const i of el.querySelectorAll('input[data-keep]')) if (typed[i.dataset.keep]) i.value = typed[i.dataset.keep];
    const again = keep ? el.querySelector(`[data-keep="${keep}"]`) : act ? [...el.querySelectorAll('[data-do]')].find((x) => x.dataset.do === act) : null;
    again?.focus({ preventScroll: true });
    if (range) try { again.setSelectionRange(...range); } catch { /* search boxes may refuse */ }
    for (const c of el.querySelectorAll('canvas[data-art]')) art(c);
  }
  const set = (sel, html) => { const el = $(sel); if (el && el.was !== html) put(el, html); };
  const wide = () => matchMedia('(min-width: 900px)').matches;

  function art(c) {
    const [kind, v] = c.dataset.art.split(':');
    const style = world?.style || g.style;
    let pic = null;
    if (kind === 'plan') { const p = g.plans[+v]; if (p) pic = roomPicture(p.room, p.props, style, 0.45); }
    if (kind === 'prop') pic = picture(T + 8, T + 8, style, (k) => { k.translate(36, 38); paintProp(k, { k: v, id: v }, style); }, style === 'pixel' ? 1 : 0.9);
    if (kind === 'style') pic = picture(T * 3, T * 2, v, (k) => stylePicture(k, v), 1);
    if (!pic) return;
    c.width = pic.width; c.height = pic.height;
    if (style === 'pixel' || v === 'pixel') c.style.imageRendering = 'pixelated';
    c.getContext('2d').drawImage(pic, 0, 0);
  }
  // A corner of a room, so each style shows what it really looks like.
  function stylePicture(k, style) {
    const room = { id: 'sample', place: 'crypt', x: 0, y: 0, rows: ['####', '####', '####'] };
    k.save(); k.translate(-T * 0.7, -T * 0.55);
    const pic = roomPicture(room, [{ id: 'a1', k: 'torch', x: 0, y: 0 }, { id: 'c', k: 'chest', x: 2, y: 0 }], style);
    k.imageSmoothingEnabled = style !== 'pixel';
    if (style === 'ink') { k.fillStyle = '#e6d3a5'; k.fillRect(0, 0, 999, 999); }
    k.drawImage(pic, 0, 0, T * 6, T * 5);
    k.translate(T * 2.5, T * 2.4); paintToken(k, { id: 's', kind: 'hero', hue: 200, pic: 'r.Foxfolk' }, style); k.restore();
  }

  function paint() {
    if (!world) { hooks.news(null); return; }
    // Something new to decide opens by itself, unless a room is being built.
    if (g.topic !== meet.topic()) { g.topic = meet.topic(); if (g.topic && $('.table-page .game-panel')) $('.game-panel').scrollTop = 0; if (g.topic && !(master() && world.ask)) Object.assign(g, { tab: master() ? 'people' : 'party', page: '', full: false, voter: null }); }
    hooks.news(world);
    shop.refresh();
    const root = $('.table-page');
    if (!root) return;
    if (!tabs().some(([k]) => k === g.tab) || (wide() && g.tab === 'map')) g.tab = tabs()[1][0];
    root.className = `game table-page ${g.tab === 'map' ? 'only-map' : g.full ? 'only-panel' : 'split'}`;
    set('.game-bar', header());
    set('.voice', voiceRow());
    set('.turns', strip());
    const line = prompt();
    set('.hint', line);
    $('.hint').hidden = !line;
    set('.game-panel', panel());
    const voting = meet.active();
    // Up to the town or the world this dungeon is in.
    set('.stages', master() && world.mode === 'explore' && hooks.hasMap?.() ? [['map', 'g.globe', 'Map'], ['town', 'g.place', 'Town']].map(([k, p, n]) => `<button data-do="map:level:${k}">${icon(p)}<span>${n}</span></button>`).join('') + `<button aria-current="step" data-do="map:stay-here">${icon('t.dungeon')}<span>Dungeon</span></button>` : '');
    $('.world-link').hidden = guest() && !world.atlas;
    set('.game-tabs', tabs().map(([k, n, p]) => [k, voting && ['party', 'people'].includes(k) ? 'Vote' : n, voting && ['party', 'people'].includes(k) ? 'g.vote' : p]).map(([k, n, p]) => btn(`tab:${k}`, `${icon(p)}<span>${n}</span>`, n === 'Vote' ? 'alert' : '', `${k === g.tab ? ' aria-current="page"' : ''}`)).join('')
      + (g.tab === 'map' ? '' : btn('full', g.full ? 'Half' : 'Full', 'full', ` aria-label="${g.full ? 'Show the map too' : 'Hide the map'}"`)));
    const sc = world.scene;
    set('.scene-card', sc && !master() && g.read !== sc.text ? `<h2>${esc(sc.name)}</h2><p>${esc(sc.text)}</p>${btn('heard', 'Close', 'primary')}` : '');
    pop();
    const u = actor(), moving = u && myTurn() && u.hp > 0 && !g.placing && !g.aim && world.mode === 'fight' && u.steps > 0 && !plays(u);
    const aim = g.aim?.aim, near = aim && aim.at !== 'spot' ? units().filter((x) => W.far(u, x) <= aim.range && (aim.at === 'foe' ? x.kind === 'foe' && x.hp > 0 : x.kind === 'hero') && W.sees(world, u, x)) : [];
    board.show(world, { master: master(), unit: g.unit || u?.id, targets: aim ? near.map((x) => x.id) : g.target ? [g.target] : [], ways: moving ? [...W.reach(world, u, u.steps).values()].filter((c) => c.n && !c.taken) : null, pick: null, marks: world.vote?.kind === 'door' ? meet.marks() : [] });
  }
  // The newest roll, shown over the map with its real dice.
  function pop() {
    const l = world.log.findLast((x) => x.roll || x.tone === 'scene' || x.tone === 'talk');
    if (!l || l.n <= g.pop) return;
    if (g.pop) {
      const r = l.roll, el = $('.roll-pop');
      el.innerHTML = r ? `<b class="total${r.natural === 20 ? ' crit' : r.natural === 1 ? ' fumble' : ''}">${r.total}</b><div><strong>${esc(l.who)}</strong><small>${esc(r.label)}</small>${r.dice.length <= 8 ? `<div class="rolled">${r.dice.map((x) => die(x.sides, x.value, x.dropped ? 'dropped' : '')).join('')}</div>` : ''}</div>` : `<div><strong>${esc(l.who || '')}</strong><p>${esc(l.text)}</p></div>`;
      el.classList.toggle('long', !r);
      el.hidden = false;
      clearTimeout(popTimer);
      popTimer = setTimeout(() => { el.hidden = true; }, r ? 3200 : 6500);
    }
    g.pop = l.n;
  }

  const waiting = () => `<main class="home"><h1>${net.status === 'failed' ? 'That did not work' : 'Joining the game'}</h1><p class="lead">${esc(net.error || (net.status === 'on' ? 'Waiting for the dungeon master to open the game…' : 'One moment…'))}</p><div class="row wrap"><a class="button primary" href="#/join/">Enter a code</a><a class="button calm" href="#/">Your characters</a></div></main>`;
  // After a reload: opens the last game, and its lobby if it has one.
  function wake() { if (!guest() && world !== mine()) { world = mine(); N.setWorld(world); if (world?.code && !net.role) setTimeout(() => { if (world?.code && !net.role) N.host(world); }); } }
  function page(topbar) {
    if (g.elsewhere) return `${topbar}<main class="home"><h1>This game moved to another tab</h1><p class="lead">It can only run in one place at a time.</p><div class="row">${btn('here', 'Run it here instead', 'primary')}</div></main>`;
    wake();
    if (guest() && !world) return topbar + waiting();
    if (!world) return topbar + (net.status === 'failed' ? waiting() : `<main class="home"><h1>No game is open</h1><div class="row wrap"><a class="button primary" href="#/dm/world">Start one</a><a class="button calm" href="#/join/">Join with a code</a></div></main>`);
    return `<div class="game table-page split"><div class="game-top"><header class="game-bar"></header><div class="voice"></div></div>
      <section class="stage" aria-label="Map"><div class="slot"></div><ol class="turns" aria-label="Turn order"></ol><nav class="stages" aria-label="Stages of this world"></nav><div class="zoom">${btn('zoom:1.3', '+', 'calm', ' aria-label="Zoom in"')}${btn('zoom:0.77', '−', 'calm', ' aria-label="Zoom out"')}${btn('center', icon('g.walk'), 'calm', ' aria-label="Find the party"')}<a class="button calm world-link" href="${mapLink()}" aria-label="World map">${icon('g.globe')}</a></div>
        <div class="roll-pop" role="status" aria-live="polite" hidden></div><div class="scene-card"></div><div class="hint" aria-live="polite"></div></section>
      <section class="game-panel" aria-label="Panel"></section><nav class="game-tabs" aria-label="Table"></nav></div>`;
  }
  function mount() {
    if (!$('.table-page')) return;
    $('.slot').replaceWith(board.canvas);
    g.pop = world.n;
    paint();
    clearTimeout(foeTimer);
    if (!guest()) after();
  }

  // A game with a lobby that this device runs. Players are held in place while it is away.
  const running = () => (guest() ? null : all().list.find((w) => w.id === all().open && w.code) || null);
  // The start page: carry on, or begin somewhere new.
  function startPage() {
    return `${carryOn(() => true)}
      <section class="center-stage begin"><h2 class="prompt-title">Where does it begin?</h2>
        <div class="switch" role="group" aria-label="Who runs it">${[['me', 'I am the dungeon master'], ['app', 'The app runs it']].map(([k, n]) => btn(`plays:${k}`, n, '', ` aria-pressed="${g.plays === k}"`)).join('')}</div>
        <p class="muted">${g.plays === 'me' ? 'You choose what is behind every door while the players explore.' : 'Rooms and enemies play themselves, and grow with you. Clear the first dungeon to find more on the world map.'}</p>
        <div class="styles" role="group" aria-label="Art style">${Object.entries(W.STYLES).map(([k, n]) => btn(`newstyle:${k}`, `<canvas data-art="style:${k}"></canvas><strong>${n}</strong>`, 'style', ` aria-pressed="${g.style === k}"`)).join('')}</div>
        <div class="tiles places">${W.placeNames.map((k) => btn(`start:${k}`, `${icon(PLACES[k].pic)}<strong>${PLACES[k].name}</strong>`, 'tile', ` style="--hue:${PLACES[k].hue}"`)).join('')}</div>
      </section>`;
  }
  // Dungeons to go back to, and the lobby that is still open.
  // Deletes dungeons and returns the way to bring them back.
  function erase(ids) {
    const was = all(), old = [...was.list], open = was.open;
    if (ids.includes(open)) { clearTimeout(foeTimer); if (net.role === 'host') N.leave(true); was.open = null; world = null; N.setWorld(null); }
    was.list = was.list.filter((w) => !ids.includes(w.id));
    saveNow();
    return () => { const now = all(); now.list = [...now.list, ...old.filter((w) => ids.includes(w.id) && !now.list.includes(w))].slice(0, MAX); if (!now.open && ids.includes(open)) now.open = open; saveNow(); };
  }
  function carryOn(fits, title = 'Carry on') {
    const list = all().list.filter(fits);
    const now = running();
    return `${now ? `<section class="panel still-open"><h2>${esc(now.name)} is still open</h2><p>Your players are waiting right where you left them.</p>${btn(`continue:${now.id}`, 'Back to the game', 'primary large')}</section>` : ''}${list.length ? `<section class="saved"><h2>${title}</h2><ul class="fighters">${list.map((w) => `<li><button class="line" style="--hue:${PLACES[w.place].hue}" data-do="game:continue:${w.id}">${icon(PLACES[w.place].pic)}<span><strong>${esc(w.name)}</strong><small>${esc([w.units.filter((u) => u.kind === 'hero').map((u) => u.name).join(', ') || 'Nobody yet', `${w.rooms.length} ${w.rooms.length === 1 ? 'room' : 'rooms'}`].join('. '))}</small></span></button>${bin(`game:delete:${w.id}`, w.name)}</li>`).join('')}</ul></section>` : ''}`;
  }
  const decorate = (el) => { for (const c of el.querySelectorAll('canvas[data-art]')) art(c); };

  // ---------- Invites ----------

  function lobbyBody() {
    if (net.role !== 'host') return '<p>Opening the lobby…</p>';
    const link = N.inviteLink(net.code);
    return `<p>Send this link. Your friends open it, pick a character and they are in.</p>
      <p class="code" aria-label="Lobby code">${N.showCode(net.code)}</p>
      <div class="row wrap">${btn('share', navigator.share ? 'Share the link' : 'Copy the link', 'primary large')}</div>
      <p class="muted link">${esc(link)}</p>
      ${net.status === 'on' ? '' : `<p class="notice">${esc(net.error || 'Connecting…')}</p>`}
      ${net.guests.length ? `<h3>At the table</h3><ul class="guests">${net.guests.map((x) => `<li><span class="${x.online ? 'on' : ''}">${esc(x.name)}</span>${btn(`kick:${x.id}`, 'Remove', 'quiet')}</li>`).join('')}</ul>` : '<p class="muted">Nobody has joined yet.</p>'}
      <p class="muted">Keep this page open while you play. The game runs on your device.</p>`;
  }
  function joinPage(topbar, code) {
    const list = store.characters;
    return `${topbar}<main class="home join"><h1>Join a game</h1>
      <form class="panel" data-form="game:join">
        <label class="big">Lobby code<input name="code" value="${esc(code ? N.showCode(code) : '')}" maxlength="12" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC 234" /></label>
        ${list.length ? `<fieldset class="races"><legend>Who will you play?</legend><div class="race-grid">${list.map((c, i) => `<label class="race"><input type="radio" name="char" value="${c.id}"${i ? '' : ' checked'} />${icon(raceIcon(c))}<span>${esc(c.name)}</span></label>`).join('')}</div></fieldset><button class="primary large">Join</button>` : '<p>You need a character first. It takes a minute.</p><a class="button primary large" href="#/">Make a character</a>'}
      </form>${list.length ? '<a class="button calm" href="#/">Make a new character</a>' : ''}</main>`;
  }
  const raceIcon = (c) => (icon(`r.${c.ancestry}`) === icon('nothing') ? 'r.custom' : `r.${c.ancestry}`);

  function settingsBody() {
    const toggle = (k, name, text, on) => `<label class="check"><input type="checkbox" data-change="game:${k}"${on ? ' checked' : ''} /><span>${name}<small>${text}</small></span></label>`;
    return `<div class="styles">${Object.entries(W.STYLES).map(([k, n]) => btn(`style:${k}`, `<canvas data-art="style:${k}"></canvas><strong>${n}</strong>`, 'style', ` aria-pressed="${world.style === k}"`)).join('')}</div>
      ${toggle('foes', 'Enemies play themselves', 'Turn off to move and attack with them yourself.', world.auto.foes)}
      ${toggle('rooms', 'The app builds the rooms', 'Doors open into surprises, for you too.', world.auto.rooms)}
      ${toggle('votes', 'Agree before opening doors', 'With two or more players, a door opens once the party has voted for it.', world.auto.votes)}
      ${toggle('secrets', 'Hide what players cannot see', 'For playing together on this screen.', !g.secrets)}
      ${toggle('dark', 'Light and shadow', 'Torches and players light the rooms.', world.dark)}
      ${toggle('grid', 'Grid lines', '', world.grid)}
      <label>Name of this game<input maxlength="60" value="${esc(world.name)}" data-input="game:name" /></label>
      <div class="dialog-end">${btn('delete', 'Delete this game', 'danger')}<button class="primary" data-do="close">Done</button></div>`;
  }
  function settings() { dialog('Look and options', settingsBody()); decorate($('#dialog')); }

  // ---------- Buttons ----------

  const acts = {
    ...shop.acts,
    tab(k) { Object.assign(g, { tab: k, full: g.full && k !== 'map', page: '' }); if (k !== 'build') g.placing = null; $('.game-panel').scrollTop = 0; paint(); },
    full() { g.full = !g.full; paint(); },
    zoom(k) { board.zoom(+k); },
    center() { board.fit(); paint(); },
    look(id) { const u = units().find((x) => x.id === id); if (u) { board.look(u.x + 0.5, u.y + 0.5); g.unit = id; g.target = u.kind === 'foe' ? id : null; paint(); } },
    do(name, id) { send({ do: name, unit: actor().id, ...(id ? { id } : {}) }); },
    end() { g.target = null; send({ do: 'end', unit: actor().id }); },
    hit(i) { const target = g.target; send({ do: 'attack', unit: actor().id, i: +i, target }); g.target = null; },
    closer() { const u = actor(), t = units().find((x) => x.id === g.target); const c = t && W.toward(world, u, [t], world.mode === 'fight' ? u.steps : Infinity); if (c) send({ do: 'move', unit: u.id, x: c.x, y: c.y }); else note('You cannot get any closer.'); },
    // A weapon goes straight to the enemy already tapped, if there is one.
    ready(i) { const u = actor(), a = derive(sheet(u)).attacks[+i]; aimWith({ a, i: +i, aim: { at: 'foe', range: W.reachOf(world, u, a.style === 'ranged') } }); },
    talk(how) { if (!how) { g.talk = true; paint(); return; } g.talk = false; send({ do: 'talk', unit: actor().id, target: g.target, how }); },
    notalk() { g.talk = false; paint(); },
    steal() { g.talk = false; send({ do: 'steal', unit: actor().id, target: g.target }); },
    cast(id) { const a = ABILITIES.get(id), u = actor(), aim = W.aimOf(a, world, u), alone = aim.at === 'friend' && !units().some((x) => x.kind === 'hero' && x !== u); if (powerOf(a).dm || alone || !['foe', 'friend', 'spot'].includes(aim.at)) { showMap(); send({ do: 'ability', unit: u.id, id, ...(alone ? { target: u.id } : {}) }); } else aimWith({ a, aim }); },
    // A scroll is aimed like the ability it holds.
    read(id) { const u = actor(), i = sheet(u)?.items.find((x) => x.id === id), a = i && ABILITIES.get(i.spell); if (!a) return; const aim = W.aimOf(a, world, u), alone = aim.at === 'friend' && !units().some((x) => x.kind === 'hero' && x !== u); if (alone || !['foe', 'friend', 'spot'].includes(aim.at)) { showMap(); send({ do: 'scroll', unit: u.id, id, ...(alone ? { target: u.id } : {}) }); } else aimWith({ a, aim, scroll: id }); },
    wear(id) { send({ do: 'wear', unit: (actor()?.kind === 'hero' ? actor() : heroes()[0]).id, id }); },
    drink(id) { send({ do: 'drink', unit: actor().id, id }); },
    toexit() { const u = actor(), p = world.props.find((x) => x.k === 'exit'); if (p) goAnd(u, p, { do: 'use', unit: u.id, id: p.id }); },
    unaim() { g.aim = null; paint(); },
    check(kind, k) { const label = kind === 'score' ? DISCIPLINES.find((x) => x.key === k).name : k; send({ do: 'roll', unit: actor().id, label, [kind]: k, mode: g.mode }); },
    roll(n) { send({ do: 'roll', unit: actor()?.kind === 'hero' && !master() ? actor().id : null, dice: `1d${n}`, label: `d${n}` }); },
    color(h) { send({ do: 'color', unit: actor().id, hue: +h }); },
    pick(id) { g.unit = id; paint(); },
    heard() { g.read = world.scene?.text; paint(); },
    here() { N.claim(); location.reload(); },
    voice() { if (voice.prefs.ok) V.joinVoice(); else dialog('Talk to each other', `<p>Everyone in this game who joins can hear each other.</p><p>Sound goes straight between your devices, not through a server. That means the others’ devices can see your internet address, so only join with people you trust.</p><div class="dialog-end">${btn('justlisten', 'Just listen', 'calm')}${btn('speak', 'Join and talk', 'primary')}</div>`); },
    speak() { V.agree(); $('#dialog').close(); V.joinVoice(); },
    justlisten() { if ($('#dialog').open) { V.agree(); $('#dialog').close(); } V.joinVoice(true); },
    mute() { V.mute(); },
    voicebox() { dialog('Voice chat', `<div id="voice-box">${voiceBody()}</div><div class="dialog-end"><button data-do="close">Done</button></div>`); },
    hangup() { $('#dialog').close(); V.leaveVoice(); },
    // Deciding together
    meet() { Object.assign(g, { tab: master() ? 'people' : 'party', page: '', full: false }); paint(); },
    startvote() { send({ do: 'vote', kind: 'door', unit: actor()?.id }); },
    votewhere(among) { send({ do: 'vote', kind: 'place', among }); },
    voter(id) { g.voter = id; paint(); },
    vote(id) { const u = meet.voter(); if (!u) return; const more = heroes().filter((x) => !guest() && !x.owner && x !== u && !world.vote.votes[x.id])[0]; g.voter = more?.id || null; send({ do: 'choose', unit: u.id, id }); },
    count() { send({ do: 'count' }); },
    flip() { send({ do: 'flip' }); },
    settle() { send({ do: 'settle', unit: actor()?.id }); },
    novote() { send({ do: 'novote' }); },
    nohands() { send({ do: 'nohands' }); },
    metdone() { if (world.hands?.winner) g.done.add(world.hands.id); else if (world.vote?.won) g.done.add(world.vote.n); paint(); },
    skip(id) { send({ do: 'skip', id }); },
    duel(id) { const now = g.duel || heroes().map((u) => u.id); g.duel = now.includes(id) ? now.filter((x) => x !== id) : [...now, id]; paint(); },
    starthands() { send({ do: 'hands', unit: actor()?.id, who: g.duel || heroes().map((u) => u.id) }); },
    rematch() { send({ do: 'hands', unit: actor()?.id, who: world.hands.all }); },
    throw(id, hand) { send({ do: 'pick', unit: id, hand }); },
    towon() { const d = world.doors.find((x) => x.id === world.vote?.won); if (d) board.look(d.x + 0.5, d.y + 0.5); if (!wide()) { g.tab = 'map'; paint(); } },
    // Dungeon master
    asked() { chooseDoor(world.ask.door); g.tab = 'build'; paint(); },
    nextdoor() { const d = world.doors.filter((x) => !x.to).sort((a, b) => near(a) - near(b))[0]; if (d) { chooseDoor(d.id); paint(); } },
    nodoor() { g.door = null; paint(); },
    again() { chooseDoor(g.door); paint(); },
    build(i) { buildIt(+i); },
    rubble() { const d = world.doors.find((x) => x.id === g.door); g.door = null; change((w) => W.blocked(w, d)); },
    kind(k) { g.kind = k; g.placing = null; paint(); },
    place(k, v) { const same = g.placing?.k === k && g.placing?.v === v; g.placing = same ? null : { k, v, name: k === 'prop' ? W.PROPS[v].name : k === 'foe' ? C.enemy(v).name : { '~': 'Water', ':': 'Rubble', '#': 'Floor' }[v] || '' }; g.full = false; paint(); },
    placed() { g.placing = null; paint(); },
    travel(k) { Object.assign(g, { door: null, unit: null }); change((w) => W.travel(w, k)); },
    select(id) { Object.assign(g, { unit: id, page: 'unit' }); const u = units().find((x) => x.id === id); board.follow(u.x, u.y); $('.game-panel').scrollTop = 0; paint(); },
    everyone() { g.page = ''; paint(); },
    pad(k) { g.pad = k; paint(); },
    amount(id, n) { change((w) => W.master[g.pad](w, id, +n)); g.pad = 'hurt'; paint(); },
    cond(id, k) { change((w) => W.master.condition(w, id, k)); },
    carry(id) { g.carry = id; if (!wide()) g.tab = 'map'; paint(); },
    drop() { g.carry = null; paint(); },
    remove(id) { const u = units().find((x) => x.id === id); if (u?.owner) N.removeGuest(u.owner); g.page = ''; g.unit = null; change((w) => W.removeUnit(w, id)); },
    join(id) { change((w) => { W.addHero(w, find(id)); }); },
    fight() { change(W.startFight); },
    stop() { change((w) => W.master.stop(w)); },
    rest() { change((w) => W.master.rest(w)); },
    xp(n) { change((w) => W.master.xp(w, +n)); },
    xpfor(id, n) { change((w) => W.master.xp(w, +n, id)); },
    playfoe() { const id = world.turn; const go = () => { if (world.turn !== id) return; W.foeStep(world); after(); if (world.turn === id) setTimeout(go, board.wait() + 400); }; go(); },
    foehit(i) { const u = turn(), a = W.foeStats(u).attacks[+i]; aimWith({ a, i: +i, aim: { at: 'foe', range: a.save ? 6 : a.far ? W.REACH : 1 } }); },
    scene(n) { const s = C.getTable().story; s.at = num(s.at + +n, 0, s.scenes.length - 1); C.saveTable(); paint(); },
    showscene() { const s = C.getTable().story, x = s.scenes[s.at]; change((w) => { w.scene = { name: x.name, text: x.read }; W.say(w, '', `${x.name}. ${x.read}`, { tone: 'scene' }); }); },
    hidescene() { change((w) => { w.scene = null; }); },
    storyfight() { const s = C.getTable().story, u = heroes()[0]; const r = u && W.roomOf(world, u); if (!r) { note('Add a player first.'); return; } change((w) => { const far = [...W.reach(w, u).values()].filter((c) => !c.taken && W.roomOf(w, c) === r).sort((a, b) => W.far(b, u) - W.far(a, u)); let i = 0; for (const [ref, n, boss] of C.sized(s.scenes[s.at].fight)) for (let k = 0; k < n; k++) W.addFoe(w, ref, far[i++ % far.length] || u, boss); W.startFight(w); }); if (!wide()) g.tab = 'map'; paint(); },
    settings,
    style(k) { change((w) => { w.style = k; }); settings(); },
    delete(id = world?.id) {
      const w = all().list.find((x) => x.id === id);
      if (w) dialog(`Delete ${esc(w.name)}?`, `<p>Every room and everything in it goes too.${w.code && w.id === all().open ? ' Your players leave this lobby.' : ''} Characters are kept.</p><div class="dialog-end"><button data-do="close">Keep it</button>${btn(`reallydelete:${id}`, 'Delete', 'danger')}</div>`);
    },
    reallydelete(id) { const w = all().list.find((x) => x.id === id); $('#dialog').close(); if (!w) return; const inside = document.querySelector('.table-page'), back = erase([id]); gone(w.name, back, inside ? mapLink() : location.hash); },
    invite() { if (net.role !== 'host') N.host(world); save(); dialog('Invite your players', `<div id="lobby">${lobbyBody()}</div><div class="dialog-end"><button data-do="close">Done</button></div>`); },
    async share(_, el) { const url = N.inviteLink(net.code); try { if (navigator.share) await navigator.share({ title: `Join ${world.name}`, url }); else { await navigator.clipboard.writeText(url); el.textContent = 'Copied'; } } catch (error) { if (error?.name !== 'AbortError') { const r = document.createRange(); r.selectNodeContents($('.link')); getSelection().removeAllRanges(); getSelection().addRange(r); } } },
    kick(id) { const u = units().find((x) => x.owner === id); N.removeGuest(id); if (u) change((w) => W.removeUnit(w, u.id)); },
    // Start page
    plays(k) { g.plays = k; hooks.redraw(); },
    newstyle(k) { g.style = k; hooks.redraw(); },
    start,
    alone(id) { const w = W.newWorld({ name: nameDungeon('crypt'), place: 'crypt', style: g.style }); w.auto.rooms = true; add(w); open(w.id); W.addHero(world, find(id)); after(); location.hash = '#/play'; },
    continue(id) { open(id); location.hash = '#/play'; },
    help: () => dmHelp(),
  };
  const near = (d) => { const u = heroes()[0]; return u ? W.far(u, d) : 0; };
  const showMap = () => { if (!wide() && g.full) g.full = false; };
  function aimWith(x) {
    const target = units().find((u) => u.id === g.target);
    showMap();
    if (target && x.aim.at === 'foe' && W.far(actor(), target) <= x.aim.range) { g.aim = x; aimAt(target.x, target.y, target); return; }
    g.aim = x;
    paint();
  }
  const forms = {
    say(data, form) {
      const text = data.get('text').trim();
      if (!text) return;
      const u = actor()?.kind === 'hero' && !master() ? actor().id : null, dice = text.replace(/^(\/?r(oll)?) +/i, '');
      send(/^\d*d\d+([+-]\d+)*$/i.test(dice.replace(/\s/g, '')) ? { do: 'roll', unit: u, dice: dice.replace(/\s/g, ''), label: 'Roll' } : { do: 'say', unit: u, text });
      form.reset();
    },
    join(data) {
      const code = N.readCode(data.get('code')), ch = find(data.get('char'));
      if (!code) { dialog('That code does not look right', '<p>Codes are six letters and numbers, like ABC 234.</p><div class="dialog-end"><button class="primary" data-do="close">Try again</button></div>'); return; }
      if (ch) enter(code, ch);
    },
  };
  function enter(code, ch, instead = false) {
    world = null;
    sentSheet = ch.updatedAt;
    sessionStorage.setItem(SEATED, '1');
    Object.assign(g, { tab: 'map', unit: null, aim: null, target: null, placing: null, full: false, pop: 0 });
    N.join(code, ch.name, () => find(ch.id) || ch);
    if (instead) location.replace('#/play'); else if (location.hash !== '#/world') location.hash = '#/play';
    hooks.redraw();
  }
  document.addEventListener('toggle', (e) => { const id = e.target.dataset?.gfold; if (id) folds[e.target.open ? 'add' : 'delete'](id); }, true);
  addEventListener('resize', () => paint());

  return {
    // What the world map page needs from the table.
    wake, carryOn, erase, sitting: (id) => guest() && N.lastSeat()?.charId === id, panels: { story: () => storyPanel(), log: () => logPanel() },
    // Straight to wherever this character's party is. False when there is no such place.
    follow(id) {
      const jump = (to) => { location.replace(to); return true; };
      if (guest()) return jump(world?.atlas?.out ? '#/world' : '#/play');
      const seat = N.lastSeat(), here = all().list.find((w) => w.id === all().open && w.sheets[id]) || all().list.find((w) => w.sheets[id]);
      if (seat?.charId === id && !net.role) { enter(seat.code, find(id), true); return true; }
      if (!here) return false;
      if (here !== mine()) open(here.id);
      return jump('#/play');
    },
    game: () => world || (guest() ? null : mine()), meet, set, visit,
    line: () => `${netLine()}<span class="mic-spot">${micHtml()}</span>`,
    voices() { set('.voice', voiceRow()); },
    touched() { save(); N.publish(); },
    redraw() { hooks.redraw(); },
    dungeons: () => all().list.map((w) => ({ id: w.id, name: w.name, place: w.place, rooms: w.rooms.length, open: w.id === all().open, heroes: w.units.filter((u) => u.kind === 'hero').map((u) => u.name) })),
    make({ place, name, style }) { const w = W.newWorld({ name: name || PLACES[place].name, place, style }); if (world) Object.assign(w.auto, world.auto); add(w); save(); return w.id; },
    onNews(fn, hasMap, outside) { Object.assign(hooks, { news: fn, hasMap, outside }); },
    running: () => running(),
    page, mount, startPage, joinPage, decorate, key,
    onRedraw(fn) { hooks.redraw = fn; },
    // Coming back after a reload: sit down in the same seat again.
    resume() { const s = N.lastSeat(), ch = s && find(s.charId); if (ch && !net.role && (sessionStorage.getItem(SEATED) || !mine())) enter(s.code, ch); },
    seat: () => { const s = N.lastSeat(); return s && !guest() && find(s.charId) ? s : null; },
    rejoin() { const s = N.lastSeat(); enter(s.code, find(s.charId)); },
    playing: () => guest(),
    seated: () => !!net.role,
    moved: () => !!g.elsewhere,
    leave() { N.leave(true); sessionStorage.removeItem(SEATED); gamesKey = ''; world = null; location.hash = '#/'; hooks.redraw(); },
    run(name, ...args) { acts[name]?.(...args); },
    form(name, form) { forms[name]?.(new FormData(form), form); },
    input([name, id], el) { if (name === 'volume') V.setVolume(id, +el.value); if (name === 'foe') { g.foe = el.value; paint(); } if (name === 'name') { world.name = el.value.trim() || 'My game'; save(); N.publish(); paint(); } },
    changed([name, key], el) {
      if (name === 'ptt') V.setPtt(el.checked);
      if (name === 'opt') { g.opts[key] = el.value; if (g.door) { chooseDoor(g.door); paint(); } }
      if (['foes', 'rooms', 'votes'].includes(name)) change((w) => { w.auto[name] = el.checked; });
      if (name === 'dark' || name === 'grid') change((w) => { w[name] = el.checked; });
      if (name === 'secrets') { g.secrets = !el.checked; paint(); }
    },
    test: { get world() { return world; }, board, g },
  };
}
