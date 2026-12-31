// The world map: making one, painting it, putting dungeons on it, and leading
// the party from place to place. Players see the same page without the tools.
import { store } from './store.js';
import { icon } from './icons.js';
import { PLACES } from './places.js';
import * as A from './atlas.js';
import { power } from './world.js';
import { makeTown, blankTown, resident } from './town.js';
import { atlasPicture, landPicture, sitePicture } from './atlasart.js';
import { makeAtlasView } from './atlasview.js';

const STYLES = { ink: 'Ink map', painted: 'Painted', anime: 'Anime', pixel: 'Pixel' };
const MASTER = [['map', 'Map', 'g.map'], ['build', 'Build', 'g.build'], ['party', 'Everyone', 't.party'], ['story', 'Story', 't.rumor'], ['log', 'Dice', 'k.roll']];
const PLAYER = [['map', 'Map', 'g.map'], ['places', 'Places', 'g.place'], ['party', 'Party', 't.party']];
const MAX = 12;

export function worldMaps({ $, esc, dialog, bin, gone, table, sketches, openSketch }) {
  const a = { tab: 'build', part: 'dungeons', town: undefined, making: false, plans: [], full: false, sel: null, brush: '', wide: 1, placing: null, note: '', style: 'ink', size: 'medium', kind: '', ideas: [], among: null, past: [] };
  const { game, meet } = table;
  let data = null, dataKey = '', saveTimer = 0, noteTimer = 0, before = null, art = 0;
  const view = makeAtlasView({ tap, started() { before = shot(); }, dab, lifted() { if (before && before !== shot()) { a.past = [...a.past, before].slice(-40); changed(); } before = null; } });
  const btn = (act, text, cls = '', extra = '') => `<button${cls ? ` class="${cls}"` : ''} data-do="map:${act}"${extra}>${text}</button>`;

  // ---------- Saved maps ----------

  const key = () => `${store.key}.world`;
  function all() {
    if (dataKey === key() && data) return data;
    dataKey = key();
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(dataKey)); } catch { /* start with none */ }
    data = { open: raw?.open || null, list: (Array.isArray(raw?.list) ? raw.list : []).map(A.clean).filter(Boolean).slice(0, MAX + 1) };
    return data;
  }
  function saveNow() { clearTimeout(saveTimer); saveTimer = 0; try { localStorage.setItem(key(), JSON.stringify(all())); } catch (error) { console.error('Could not save the map', error); store.saveFailed = true; } }
  addEventListener('pagehide', () => { if (saveTimer) saveNow(); });
  const mine = () => all().list.find((m) => m.id === all().open) || null;
  const guest = () => table.playing();
  // In a game the app runs nobody is the dungeon master, so the map has no tools.
  const auto = () => !guest() && !!game()?.auto.rooms && !!(mine() && A.findGame(mine(), game().id));
  const simple = () => guest() || auto();
  const world = () => (guest() ? game()?.atlas || null : mine());
  // The place on the world map whose streets are open, or nothing while the world is.
  function home() { const m = world(); if (a.town === undefined && m) a.town = m.inTown; return A.townOf(m, a.town); }
  // Towns share the look of their world.
  const map = () => { const m = world(), h = m && home(); return h ? Object.assign(h.town, { style: m.style, names: m.names }) : m; };
  const site = (id = a.sel) => map()?.sites.find((s) => s.id === id) || null;
  const own = (m) => { const ids = new Set(A.everywhere(m).map((x) => x.s.game)); return table.dungeons().filter((d) => ids.has(d.id)).map((d) => d.id); };

  // Runs after every change: saves, and shows the players their version.
  function changed() {
    const m = mine();
    if (!m) return;
    m.updatedAt = Date.now();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 300);
    share();
    paint();
  }
  function share() {
    const w = game(), m = mine();
    if (guest() || !w || !m) return;
    const next = m.shared ? A.forTable(m, w.id) : null, shop = marketNow(w, m);
    if (JSON.stringify([next, shop]) !== JSON.stringify([w.atlas, w.market || null])) { w.atlas = next; w.market = shop; table.touched(); }
  }
  // The market the party can walk to right now. New goods come in every night.
  function marketNow(w, m) {
    const inside = A.findGame(m, w.id), at = A.marketOf(m);
    if (!at || (inside && !A.SELLS[inside.s.k] && A.isAt(m, inside.s, inside.home))) return null;
    return { seed: `${at.site.id}-${at.day}-${w.nights || 0}`, name: at.name, size: at.size, level: power(w).tier, sells: at.sells };
  }
  // The world around a dungeon that the app runs. It is made the first time the
  // party comes out, and used again by every later game of that kind.
  function journey() {
    const w = game(), { list } = all();
    if (guest() || !w?.auto.rooms) return;
    let m = list.find((x) => A.findGame(x, w.id));
    if (!m) {
      m = list.find((x) => x.auto);
      if (!m) { const kinds = ['continent', 'island', 'coast', 'inland']; m = Object.assign(A.makeAtlas({ kind: kinds[Math.floor(Math.random() * kinds.length)], style: w.style }), { auto: true }); list.unshift(m); }
      const p = m.party || { x: Math.floor(m.w / 2), y: Math.floor(m.h / 2) };
      A.freshDungeon(m, p, { place: w.place, name: w.name, game: w.id });
      view.fresh();
    }
    const found = A.findGame(m, w.id), s = found?.s;
    all().open = m.id;
    if (!s) return;
    if (w.done && !s.done) { s.done = true; view.fresh(); }
    if (!m.party || !m.auto || m.at !== w.id) { A.walkTo(m, s, found.home); m.at = w.id; }
    m.shared = true;
    if (m.auto) { const n = m.sites.length; A.stock(m); if (m.sites.length !== n) view.fresh(); }
    saveNow(); share();
  }
  // Somebody took the way out, so everyone looks at the map now.
  function outside() { journey(); const m = mine(); if (!auto()) return; a.town = m.inTown; m.shown += 1; Object.assign(a, { tab: 'places', sel: null, full: false, placing: null, brush: '' }); changed(); location.hash = '#/world'; }
  const at = (m, id) => { const x = A.findGame(m, id); return x ? [x.s, x.home] : [m.party]; };
  const shot = () => { const m = mine(); return m ? JSON.stringify({ land: m.land, river: m.river, road: m.road, sites: m.sites, party: m.party, inTown: m.inTown }) : ''; };
  // One change that can be taken back.
  function edit(fn, fresh = true) { const was = shot(), wrong = fn(map()); if (was !== shot()) a.past = [...a.past, was].slice(-40); if (fresh) view.fresh(); changed(); if (typeof wrong === 'string' && wrong) note(wrong); }
  function note(text) { a.note = text; clearTimeout(noteTimer); noteTimer = setTimeout(() => { a.note = ''; paint(); }, 3500); paint(); }

  // ---------- The map itself ----------

  const brush = () => (!simple() && a.tab === 'build' && a.part === 'land' && a.brush && !a.placing ? { what: a.brush, wide: ['road', 'river', 'wall', 'clear'].includes(a.brush) ? 1 : a.wide } : null);
  function dab(x, y) {
    const b = brush(), m = map();
    if (b && m && A.paint(m, b.what, x, y, b.wide)) if (!b.wide) view.fresh(); else view.touch(x - b.wide, y - b.wide, x + b.wide, y + b.wide);
  }
  // Fingers are wider than squares, so the closest place within one square counts.
  function near(x, y) { const m = map(); return A.siteAt(m, x, y) || m.sites.filter((s) => s.k !== 'label' && Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) <= 1).sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0] || null; }
  function tap(x, y) {
    const m = map();
    if (!m) return;
    const p = a.placing;
    if (p && !guest()) {
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) return;
      if (A.siteAt(m, x, y) && A.siteAt(m, x, y).id !== p.move) { note('Something is there already. Choose another spot.'); return; }
      if (p.move) { a.placing = null; edit(() => { Object.assign(site(p.move), { x, y }); }); return; }
      if (p.party) { a.placing = null; edit(() => { if (home()) A.walkTo(mine(), { x, y }, home()); else A.walkTo(m, { x, y }); }, false); return; }
      edit(() => { const s = A.addSite(m, p.k, x, y, { ...p.more }); if (!s) return 'The map is full.'; if (p.once) { a.placing = null; a.sel = s.id; } return ''; });
      return;
    }
    const s = near(x, y), vote = game()?.vote;
    if (s && vote?.kind === 'place' && !vote.won && meet.voter() && meet.marks().some((o) => o.id === s.id)) { table.run('vote', s.id); return; }
    a.sel = s?.id || null;
    if (s) { if (!wide()) a.full = false; showCard(); $('.game-panel').scrollTop = 0; }
    paint();
  }

  // The panel that has room for a place's card.
  const showCard = () => { if (!['build', 'places'].includes(a.tab)) a.tab = simple() ? 'places' : 'build'; };

  // ---------- Panels ----------

  const wide = () => matchMedia('(min-width: 900px)').matches;
  const pic = (kind, v) => `<canvas data-map="${kind}:${v}"></canvas>`;
  const tile = (act, kind, v, name, on, extra = '') => btn(act, `${pic(kind, v)}<strong>${esc(name)}</strong>${extra}`, 'tile', ` aria-pressed="${!!on}"`);
  const linked = (s) => (s?.game ? table.dungeons().find((d) => d.id === s.game) : null) || null;
  const kindOf = (s) => (s.k === 'dungeon' ? PLACES[s.place]?.name || 'Dungeon' : s.k === 'label' ? 'Name of a region' : A.kindsOf(map())[s.k]);
  const here = (s) => A.isAt(world(), s, home());
  const isTown = (s) => !home() && A.TOWNS.includes(s.k);
  const sellers = () => A.marketOf(world())?.site;
  // Shown wherever the party can shop: on the town itself and on the buildings that sell.
  const shops = (s) => { const at = game()?.market && sellers(); return at && (at.id === s.id || (home()?.id === at.id && A.SELLS[s.k])) ? `<div class="row wrap"><button class="primary large with-icon" data-do="game:market${home() && A.SELLS[s.k].length < 3 ? `:${A.SELLS[s.k][0]}` : ''}">${icon('g.shop')}<span>${home() ? 'See what they sell' : 'Visit the market'}</span></button></div>` : ''; };

  function card(s) {
    const back = btn('unselect', '‹ Back', 'quiet');
    const head = `<div class="self">${s.k === 'label' ? icon('g.brush') : pic('site', s.id)}<div><h2>${esc(s.name || kindOf(s))}</h2><small>${esc([kindOf(s), here(s) && 'the party is here', s.hidden && 'secret'].filter(Boolean).join(', '))}</small></div></div>`;
    if (guest()) return `${back}${head}${shops(s)}${s.town ? btn(`into:${s.id}`, 'Look at the streets', 'primary large') : ''}`;
    if (auto()) return `${back}${head}${outing(s)}`;
    if (isTown(s) && !s.town && a.plans.length) return `${btn('noplans', '‹ Back', 'quiet')}<h2>Which one looks like ${esc(s.name || 'it')}?</h2>
      <div class="plans">${a.plans.map((_, i) => btn(`plan:${i}`, pic('plan', i), 'plan', ` aria-label="Choose drawing ${i + 1}"`)).join('')}</div><div class="row wrap">${btn(`plans:${s.id}`, 'Three others', 'calm')}</div>`;
    const d = linked(s), built = isTown(s), into = s.k !== 'label' && !s.sketch && !built, crowd = d && d.heroes.length;
    const streets = !built ? '' : `<div class="row wrap">${s.town ? btn(`into:${s.id}`, 'Open the streets', 'primary large') : `${btn(`scratch:${s.id}`, 'Build it from scratch', 'primary large')}${btn(`plans:${s.id}`, 'Draw it for me', 'primary large')}`}${here(s) ? '' : btn(`goto:${s.id}`, 'Party goes here', 'calm')}</div>
      <p class="muted">${s.town ? `${s.town.sites.filter((x) => x.k !== 'label').length} buildings and places.` : 'Streets, houses, shops and what waits underneath.'}</p>${d && !s.town ? btn(`enter:${s.id}`, `Go into ${esc(d.name)}`, 'calm') : ''}`;
    return `${back}${head}${shops(s)}${streets}
      ${into ? `<div class="row wrap">${btn(`enter:${s.id}`, d?.open ? 'Go back in' : 'Go inside', 'primary large')}${here(s) ? '' : btn(`goto:${s.id}`, 'Party goes here', 'calm')}</div>
        <p class="muted">${d ? `${d.rooms} ${d.rooms === 1 ? 'room' : 'rooms'} built${crowd ? `, with ${esc(d.heroes.join(', '))}` : ''}.` : s.game ? 'That dungeon was deleted. Going inside starts a new one.' : `Going inside starts a new dungeon here: ${PLACES[s.place || A.FITS[s.k] || 'crypt'].name.toLowerCase()}.`}</p>` : ''}
      ${s.sketch ? `<div class="row wrap">${btn(`sketch:${s.sketch}`, 'Open the sketch', 'primary large')}${here(s) ? '' : btn(`goto:${s.id}`, 'Party goes here', 'calm')}</div>` : ''}
      <label>Name<input maxlength="60" value="${esc(s.name)}" data-input="map:name" data-keep="map-name-${s.id}" /></label>
      ${into && !d ? `<label>What is inside<select data-change="map:inside">${Object.entries(PLACES).map(([k, p]) => `<option value="${k}"${k === (s.place || A.FITS[s.k] || 'crypt') ? ' selected' : ''}>${p.name}</option>`).join('')}</select></label>` : ''}
      ${s.k === 'label' ? '' : `<label>Your notes<textarea rows="3" maxlength="2000" data-input="map:note" data-keep="map-note-${s.id}" placeholder="Only you see this">${esc(s.note)}</textarea></label>${home() && s.k !== 'dungeon' ? btn(`who:${s.id}`, s.note ? 'Somebody else' : 'Who is here?', 'calm') : ''}`}
      <label class="check"><input type="checkbox" data-change="map:hidden"${s.hidden ? ' checked' : ''} /><span>Keep it secret<small>Players do not see it on the map.</small></span></label>
      <div class="row wrap">${btn(`move:${s.id}`, 'Move', 'calm')}${btn(`remove:${s.id}`, 'Remove from the map', d ? 'calm' : 'danger')}${d ? `<button class="danger" data-do="game:delete:${d.id}">Delete this dungeon</button>` : ''}</div>`;
  }

  // What the party can do at a place when the app runs the game.
  function outing(s) {
    const d = linked(s);
    if (s.k === 'label') return '';
    if (s.town) return `<div class="row wrap">${btn(`into:${s.id}`, 'Open the streets', 'primary large')}${btn(`market:${s.id}`, 'Go to the market', 'calm')}${btn(`stay:${s.id}`, 'Stay the night', 'calm')}</div>`;
    if (A.SAFE.includes(s.k)) {
      return `<p>${s.k === 'inn' ? 'Warm beds, and somebody who sells potions.' : 'Warm beds, and a market with weapons, armor, potions and magic.'}</p><div class="row wrap">${btn(`market:${s.id}`, `${icon('g.shop')}<span>${s.k === 'inn' ? 'Buy and sell' : 'Go to the market'}</span>`, 'primary large with-icon')}${btn(`stay:${s.id}`, 'Stay the night', 'calm')}</div>`;
    }
    return `${s.done ? '<p>You cleared this one.</p>' : '<p>Enemies here are as strong as you are when you go in.</p>'}<div class="row wrap">${btn(`enter:${s.id}`, d ? 'Go back in' : 'Go inside', s.done ? 'calm' : 'primary large')}</div>`;
  }

  const undo = () => btn('undo', 'Undo', 'calm', a.past.length ? '' : ' disabled');
  function landPanel() {
    const on = (k) => a.brush === k, town = !!home(), ways = town ? [['road', 'Street'], ['river', 'Stream'], ['wall', 'Wall'], ['clear', 'Erase streets, streams and walls']] : [['road', 'Road'], ['river', 'River'], ['clear', 'Erase roads and rivers']];
    return `<div class="row wrap"><p class="grow">${a.brush ? 'Drag on the map to paint. Two fingers move it.' : `Pick ${town ? 'a street or some ground' : 'a biome'}, then drag on the map.`}</p>${a.brush ? btn('brush:', 'Stop painting', 'calm') : ''}${undo()}</div>
      <div class="tiles">${town ? '' : grounds(on)}${ways.map(([k, n]) => btn(`brush:${k}`, `${pic('way', k)}<strong>${n}</strong>`, 'tile', ` aria-pressed="${on(k)}"`)).join('')}${town ? grounds(on) : ''}</div>
      <h3>Size of the brush</h3><div class="switch" role="group" aria-label="Size of the brush">${[[1, 'Small'], [2, 'Medium'], [3, 'Large'], [5, 'Huge'], [0, 'Fill']].map(([n, name]) => btn(`wide:${n}`, name, '', ` aria-pressed="${a.wide === n}"`)).join('')}</div>`;
  }
  const grounds = (on) => Object.entries(A.groundOf(map())).map(([k, [name]]) => tile(`brush:${k}`, 'land', k, name, on(k))).join('');
  // New dungeons first, then other places to explore, then towns.
  const rank = (s) => (s.done ? 3 : s.k === 'dungeon' ? 0 : A.SAFE.includes(s.k) ? 2 : 1);
  const byUse = (s, t) => { const p = map().party; return (t.name ? 1 : 0) - (s.name ? 1 : 0) || rank(s) - rank(t) || (p ? Math.hypot(s.x - p.x, s.y - p.y) - Math.hypot(t.x - p.x, t.y - p.y) : 0); };
  const places = (list) => `<div class="tiles">${list.map((k) => tile(`put:${k}`, 'kind', k, A.kindsOf(map())[k], a.placing?.k === k)).join('')}</div>`;
  function placesPanel() {
    const m = map();
    if (simple()) return `<h2>${auto() ? 'Where to next?' : esc(m.name)}</h2><ul class="options">${m.sites.filter((s) => s.k !== 'label' && (s.name || !home())).sort(byUse).map((s) => `<li>${btn(`see:${s.id}`, `${pic('site', s.id)}<span>${esc(s.name || kindOf(s))}</span>${here(s) ? '<b>Here</b>' : s.done ? '<b>Cleared</b>' : ''}`, 'option')}</li>`).join('')}</ul>`;
    return `<div class="row wrap"><p class="grow">Pick something, then tap the map. Tap anything already there to open it.</p>${undo()}</div>
      ${home() ? places(Object.keys(A.SPOTS)) : `<h3>Cities and towns</h3>${places(A.TOWNS)}<h3>Other places</h3>${places(Object.keys(A.KINDS).filter((k) => !A.TOWNS.includes(k)))}`}`;
  }
  function dungeonsPanel() {
    const on = (k, id) => A.everywhere(mine()).find((x) => x.s[k] === id)?.s, games = table.dungeons(), drawn = sketches();
    const one = (k, id, place, name, small) => { const s = on(k, id), v = `${k}:${id}`; return btn(s ? `see:${s.id}` : `bring:${v}`, `${pic('place', place)}<strong>${esc(name)}</strong><small>${s ? 'On the map' : small}</small>`, `tile${s ? ' spent' : ''}`, ` aria-pressed="${a.placing?.more?.[k] === id}"`); };
    return `<div class="row wrap"><p class="grow">${games.length || drawn.length ? 'Pick a dungeon, then tap where it belongs.' : 'Pick a kind of dungeon, then tap where it belongs. You build the inside when the party gets there.'}</p>${undo()}</div>
      ${games.length || drawn.length ? `<h3>Dungeons you made</h3><div class="tiles">${games.map((d) => one('game', d.id, d.place, d.name, `${d.rooms} ${d.rooms === 1 ? 'room' : 'rooms'}`)).join('')}${drawn.map((d) => one('sketch', d.id, d.place, d.name, 'Paper sketch')).join('')}</div><h3>A new dungeon</h3>` : ''}
      <div class="tiles">${Object.entries(PLACES).map(([k, p]) => tile(`fresh:${k}`, 'place', k, p.name, a.placing?.more?.place === k && !a.placing.more.game && !a.placing.more.sketch)).join('')}</div>`;
  }
  // The closest places are the likely choices, dungeons before anything else.
  function likely() {
    const m = map(), p = m.party || { x: m.w / 2, y: m.h / 2 };
    return m.sites.filter((s) => s.k !== 'label' && s.name && !s.hidden && !here(s) && !s.done).sort((s, t) => (t.k === 'dungeon') - (s.k === 'dungeon') || Math.hypot(s.x - p.x, s.y - p.y) - Math.hypot(t.x - p.x, t.y - p.y)).slice(0, 3).map((s) => s.id);
  }
  function partyPanel() {
    const w = game(), m = map(), block = meet.active() ? meet.block() : '';
    const list = w ? w.units.filter((u) => u.kind === 'hero' && !u.out) : [];
    const people = list.length ? `<ul class="crew">${list.map((u) => `<li style="--hue:${u.hue}">${icon(u.pic)}<span>${esc(u.name)}<small>${u.hp} of ${u.max} health</small></span></li>`).join('')}</ul>` : '';
    if (guest()) return `${block}${people}${meet.begin()}`;
    const picked = a.among ||= likely();
    const where = !w || w.vote && !w.vote.won || w.mode === 'fight' ? '' : `<h3>Where to next?</h3>
      ${m.sites.some((s) => s.k !== 'label' && !s.hidden) ? `<div class="chips" role="group" aria-label="Places to vote on">${m.sites.filter((s) => s.k !== 'label' && !s.hidden && (s.name || !home())).sort((s, t) => picked.includes(t.id) - picked.includes(s.id)).map((s) => btn(`among:${s.id}`, esc(s.name || kindOf(s)), 'chip', ` aria-pressed="${picked.includes(s.id)}"`)).join('')}</div>
      <div class="row wrap">${btn('ask', `${icon('g.vote')}<span>Let the party vote</span>`, 'primary with-icon', picked.length > 1 && list.length ? '' : ' disabled')}</div><p class="muted">${list.length ? 'Choose at least two places. You can always just tap a place and send the party there.' : 'Nobody is playing yet. Go inside a dungeon to add players.'}</p>` : '<p class="muted">Put some places on the map first.</p>'}`;
    return `${block}${people || (w ? '' : '<p>Nobody is playing yet. Go inside a dungeon to add players or invite them.</p>')}${where}
      ${auto() ? meet.begin() : `${w ? `<h3>What players see</h3><label class="check"><input type="checkbox" data-change="map:shared"${mine().shared ? ' checked' : ''} /><span>Players can open this map<small>Never your notes or anything secret.</small></span></label>${btn('present', 'Show it to them now', 'calm')}` : ''}
      ${m.party ? '' : btn('placeparty', home() ? 'Put the party in this town' : 'Put the party on the map', 'calm')}${meet.begin()}`}`;
  }

  // ---------- Putting it on screen ----------

  const tabs = () => (simple() ? PLAYER : MASTER.filter(([k]) => k !== 'log' || game()));
  const buildPanel = () => `<div class="switch" role="group" aria-label="What to build">${(home() ? [['places', 'Buildings'], ['land', 'Streets'], ['dungeons', 'Dungeons']] : [['land', 'Biomes'], ['places', 'Places'], ['dungeons', 'Dungeons']]).map(([k, n]) => btn(`part:${k}`, n, '', ` aria-pressed="${a.part === k}"`)).join('')}</div>${{ dungeons: dungeonsPanel, places: placesPanel, land: landPanel }[a.part]()}`;
  function header() {
    const h = home(), m = world(), w = game();
    return `${h ? btn('up', '‹', 'quiet back', ' aria-label="Back to the world map"') : `<a class="quiet button back" href="${guest() ? '#/play' : auto() ? '#/' : '#/dm/world'}" aria-label="Leave the map">‹</a>`}<p class="where"><b>${esc(h ? h.name || kindOfTown(h) : m.name)}</b><small>${h ? `${kindOfTown(h)} in ${esc(m.name)}` : 'World map'}</small></p>
      ${table.line()}${simple() ? `<a class="button ${w?.done ? 'calm' : 'primary'}" href="#/play">Back inside</a>${guest() ? '' : btn('settings', icon('g.paint'), 'calm', ' aria-label="Look and options"')}` : `${w ? `<a class="button calm to-table" href="#/play">${icon('t.door')}<span>${esc(w.name)}</span></a>` : ''}${btn('settings', icon('g.paint'), 'calm', ' aria-label="Look and options"')}`}`;
  }
  const kindOfTown = (h) => A.KINDS[h.k];
  // The three stages of a world, always one tap apart.
  function stages() {
    if (simple()) { const m = world(), t = home() || A.townOf(m, m.inTown); return t ? stageBar('', [[home() ? 'up' : '', 'g.globe', 'Map'], [home() ? '' : `into:${t.id}`, 'g.place', 'Town']]) : ''; }
    const t = home() || (isTownSite(site()) ? site() : null) || A.townOf(mine(), mine().inTown) || mine().sites.find((s) => s.town);
    return stageBar('', [[home() ? 'up' : '', 'g.globe', 'Map'], [home() ? '' : t ? `${t.town ? 'into' : 'see'}:${t.id}` : 'notown', 'g.place', 'Town'], ['down', 't.dungeon', 'Dungeon']]);
  }
  const isTownSite = (s) => !!s && A.TOWNS.includes(s.k) && !home();
  const stageBar = (_, list) => list.map(([act, p, name]) => btn(act || 'stay-here', `${icon(p)}<span>${name}</span>`, '', act ? '' : ' aria-current="step"')).join('');
  function hint() {
    if (a.note) return `<p>${esc(a.note)}</p>`;
    if (a.placing) return `<p>${a.placing.move ? 'Tap the new spot.' : a.placing.party ? 'Tap where the party is.' : `Tap the map to add: <b>${esc(a.placing.name)}</b>`}</p>${btn('stopplacing', a.placing.once ? 'Cancel' : 'Done', a.placing.once ? 'calm' : 'primary')}`;
    const said = meet.line();
    if (said) return said;
    if (simple() && !a.sel && game()?.market) return `<p>The party is in <b>${esc(game().market.name)}</b>.</p><button class="primary with-icon" data-do="game:market">${icon('g.shop')}<span>Market</span></button>`;
    if (guest()) return '';
    if (auto()) return a.sel ? '' : '<p>Tap a dungeon to explore it, or a town to rest.</p>';
    if (a.sel || a.brush) return '';
    const n = map().sites.length;
    if (home()) return n < 4 ? '<p>Paint a few streets, then add buildings.</p>' : '';
    return !n ? '<p>Paint your land, then add cities and towns.</p>' : own(mine()).length || mine().sites.some((s) => s.town) ? '' : '<p>Tap a town to build its streets, or any other place to go inside.</p>';
  }
  function paint() {
    const root = $('.world-page'), m = map();
    if (!root || !m) return;
    if (!tabs().some(([k]) => k === a.tab) || (wide() && a.tab === 'map')) a.tab = simple() ? 'places' : 'build';
    root.className = `game world-page ${a.tab === 'map' ? 'only-map' : a.full ? 'only-panel' : 'split'}`;
    const s = site();
    table.set('.game-bar', header());
    table.set('.stages', stages());
    const line = hint();
    table.set('.hint', line);
    $('.hint').hidden = !line;
    table.set('.game-panel', s && ['build', 'places'].includes(a.tab) ? card(s) : { map: () => '', build: buildPanel, places: placesPanel, party: partyPanel, ...table.panels }[a.tab]());
    table.set('.game-tabs', tabs().map(([k, n, p]) => btn(`tab:${k}`, `${icon(k === 'party' && meet.active() ? 'g.vote' : p)}<span>${k === 'party' && meet.active() ? 'Vote' : n}</span>`, k === 'party' && meet.active() ? 'alert' : '', k === a.tab ? ' aria-current="page"' : '')).join('')
      + (a.tab === 'map' ? '' : btn('full', a.full ? 'Half' : 'Full', 'full', ` aria-label="${a.full ? 'Show the map too' : 'Hide the map'}"`)));
    pictures(root);
    const w = game();
    view.show(m, { sel: ['build', 'places'].includes(a.tab) ? s?.id : null, brush: brush(), party: home() && world().inTown !== a.town ? null : m.party, marks: w?.vote?.kind === 'place' ? meet.marks().filter((o) => m.sites.some((x) => x.id === o.id)) : [], heroes: w ? w.units.filter((u) => u.kind === 'hero' && !u.out) : [] });
  }
  // Little pictures on the buttons. Each one is only drawn when it is new.
  function pictures(root) { for (const c of root.querySelectorAll('canvas[data-map]')) if (!c.done) { c.done = true; draw(c); } }
  function draw(c) {
    const [kind, v] = c.dataset.map.split(':'), style = kind === 'style' ? v : map() && $('.world-page') ? map().style : a.style;
    let p = null;
    if (kind === 'kind') p = v === 'label' ? null : sitePicture({ k: v }, style);
    if (kind === 'place') p = sitePicture({ k: 'dungeon', place: v }, style);
    if (kind === 'site') { const s = site(v); if (s) p = sitePicture(s, style); }
    if (kind === 'land') p = landPicture(v, style, !!($('.world-page') && home()));
    if (kind === 'plan') { const t = a.plans[+v]; if (t) p = atlasPicture({ ...t, style, names: false }); }
    if (kind === 'way') p = wayPicture(v, style);
    if (kind === 'style') p = atlasPicture({ ...SAMPLE, style: v });
    if (kind === 'idea') { const m = a.ideas[+v]; if (m) p = atlasPicture({ ...m, style: a.style, names: false }); }
    if (!p) { if (kind === 'kind') { c.width = 96; c.height = 72; const k = c.getContext('2d'); k.font = '600 34px "Grenze Gotisch", serif'; k.textAlign = 'center'; k.fillStyle = '#ffe9ad'; k.fillText('Name', 48, 48); } return; }
    const [x, y, w, h] = ['kind', 'place', 'site'].includes(kind) ? trim(p) : [0, 0, p.width, p.height];
    c.width = w; c.height = h;
    if (style === 'pixel') c.style.imageRendering = 'pixelated';
    c.getContext('2d').drawImage(p, -x, -y);
  }
  // Cuts the empty edge off a picture, so it fills its button.
  function trim(p) {
    const { data } = p.getContext('2d').getImageData(0, 0, p.width, p.height);
    let [x0, y0, x1, y1] = [p.width, p.height, 0, 0];
    for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) if (data[(y * p.width + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return x1 < x0 ? [0, 0, p.width, p.height] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
  }
  const wayPicture = (v, style) => atlasPicture({ w: 4, h: 3, land: ['....', '....', '....'], river: v === 'river' ? ['1000', '1111', '0001'] : ['0000', '0000', '0000'], road: v === 'road' ? ['0001', '1111', '1000'] : ['0000', '0000', '0000'], sites: [], style, names: false, ...($('.world-page') && home() ? { town: true, wall: v === 'wall' ? ['0000', '1111', '0000'] : ['0000', '0000', '0000'] } : {}) });
  const SAMPLE = { w: 9, h: 6, land: ['ffmmmhf..', 'f.hmmh...', '~~.hh.a..', '~~~~..a..', '~~~~~....', '~~~~~~~..'], river: ['000000000', '000000100', '000000100', '000001100', '000011000', '000000000'], road: ['000000000', '000000000', '000000000', '000000000', '000001111', '000000000'], sites: [{ id: 'a', k: 'castle', x: 7, y: 1, name: '' }, { id: 'b', k: 'port', x: 5, y: 4, name: '' }], names: false };

  function page(topbar) {
    if (guest() && !game()) return table.page(topbar);
    if (table.moved()) return table.page(topbar);
    if (!guest()) { table.wake(); journey(); }
    if (!map()) return `${topbar}<main class="home"><h1>${guest() ? 'There is no world map yet' : 'No map is open'}</h1><div class="row wrap"><a class="button primary" href="${guest() ? '#/play' : '#/dm/world'}">${guest() ? 'Back to the game' : 'Make one'}</a></div></main>`;
    return `<div class="game world-page split"><div class="game-top"><header class="game-bar"></header><div class="voice"></div></div>
      <section class="stage" aria-label="World map"><div class="slot"></div><nav class="stages" aria-label="Stages of this world"></nav><div class="zoom">${btn('zoom:1.3', '+', 'calm', ' aria-label="Zoom in"')}${btn('zoom:0.77', '−', 'calm', ' aria-label="Zoom out"')}${btn('whole', icon('g.globe'), 'calm', ' aria-label="Show the whole map"')}${btn('find', icon('g.walk'), 'calm', ' aria-label="Find the party"')}</div><div class="hint" aria-live="polite"></div></section>
      <section class="game-panel" aria-label="Panel"></section><nav class="game-tabs" aria-label="World map"></nav></div>`;
  }
  function mount() {
    if (!$('.world-page')) return;
    $('.slot').replaceWith(view.canvas);
    if (meet.active()) a.tab = 'party';
    paint();
    table.voices();
  }

  // The dungeon master's World tab: carry on, or make a new one.
  function startPage() {
    const { list } = all();
    if (a.kind) return `<section class="center-stage begin"><h2 class="prompt-title">Which one feels right?</h2>
      <div class="ideas-maps">${a.ideas.map((m, i) => btn(`choose:${i}`, `${pic('idea', i)}<strong>${esc(m.name)}</strong>`, 'plan')).join('')}</div>
      <div class="row wrap">${btn('others', 'Three others', 'primary')}${btn('kinds', 'Back', 'calm')}</div></section>`;
    const onMap = new Set(list.flatMap((m) => A.everywhere(m).map((x) => x.s.game)).filter(Boolean)), loose = table.carryOn((w) => !onMap.has(w.id), 'Dungeons that are not on a map');
    return `${list.length ? `<section class="saved"><h2>Your worlds</h2><ul class="fighters">${[...list].sort((x, y) => y.updatedAt - x.updatedAt).map((m) => `<li>${btn(`open:${m.id}`, `${icon('g.globe')}<span><strong>${esc(m.name)}</strong><small>${m.sites.filter((s) => s.k !== 'label').length} places</small></span>`, 'line')}${bin(`map:delete:${m.id}`, m.name)}</li>`).join('')}</ul></section>` : ''}
      ${!a.making && (list.length || loose) ? `<div class="row wrap">${btn('create', `${icon('start')}<span>Create a world</span>`, `${list.length ? 'calm' : 'primary large'} with-icon`)}</div>${loose}` : !['scratch', 'ready'].includes(a.making) ? `<section class="center-stage begin">${list.length || loose ? btn('create', 'Back', 'quiet') : ''}<h2 class="prompt-title">Create a world</h2>
        <div class="ways">${btn('begin:scratch', `${icon('g.paint')}<strong>From scratch</strong><small>Paint the land and place every town yourself</small>`, 'tile', ' style="--hue:150"')}${btn('begin:ready', `${icon('g.globe')}<strong>Ready-made</strong><small>Pick from finished worlds and change what you like</small>`, 'tile', ' style="--hue:260"')}</div>
        <ol class="stage-list">${[['g.globe', 'Map', 'biomes, cities and towns'], ['g.place', 'Town', 'streets, shops and homes'], ['t.dungeon', 'Dungeon', 'rooms, traps and enemies']].map(([p, n, t]) => `<li>${icon(p)}<span><b>${n}</b> ${t}</span></li>`).join('')}</ol></section>` : `<section class="center-stage begin">${btn('begin:', '‹ Back', 'quiet')}<h2 class="prompt-title">What does your world look like?</h2>
        <div class="styles" role="group" aria-label="Art style">${Object.entries(STYLES).map(([k, n]) => btn(`style:${k}`, `${pic('style', k)}<strong>${n}</strong>`, 'style', ` aria-pressed="${a.style === k}"`)).join('')}</div>
        <div class="switch" role="group" aria-label="Size">${Object.entries(A.WIDTHS).map(([k, [n]]) => btn(`size:${k}`, n, '', ` aria-pressed="${a.size === k}"`)).join('')}</div>
        ${a.making === 'scratch' ? `<h3>Start with nothing but</h3><div class="tiles places">${['~', '.', 'n', 'd', 'j', 'l'].map((t) => btn(`blank:${t}`, `${pic('land', t)}<strong>${A.LAND[t][0]}</strong>`, 'tile')).join('')}</div>` : `<div class="tiles places">${Object.entries(A.WORLDS).map(([k, n]) => btn(`kind:${k}`, `${icon(WORLD_PIC[k][0])}<strong>${n}</strong>`, 'tile', ` style="--hue:${WORLD_PIC[k][1]}"`)).join('')}</div>`}
      </section>`}`;
  }
  const WORLD_PIC = { continent: ['g.land', 110], island: ['p.forest', 150], islands: ['p.ship', 210], coast: ['t.water', 230], inland: ['g.place', 70], north: ['p.ice', 215], desert: ['p.desert', 60], ash: ['t.fire', 30] };
  // Previews take a moment each, so they appear one after another.
  function decorate(el) {
    const run = (art += 1), list = [...el.querySelectorAll('canvas[data-map]')];
    const next = () => { const c = list.shift(); if (!c || run !== art || !c.isConnected) return; draw(c); setTimeout(next); };
    next();
  }
  const ideas = () => { a.ideas = [0, 1, 2].map(() => A.makeAtlas({ kind: a.kind, size: a.size, style: a.style })); };
  function keep(m) {
    const { list } = all();
    if (list.length >= MAX) { dialog('You have twelve worlds', '<p>Delete one you no longer need first. Open it, then look under its paint button.</p><div class="dialog-end"><button class="primary" data-do="close">All right</button></div>'); return; }
    m.style = a.style;
    list.unshift(m);
    a.kind = '';
    acts.open(m.id);
  }

  function settings() {
    const m = mine();
    dialog('Look and options', `<div class="styles">${Object.entries(STYLES).map(([k, n]) => btn(`restyle:${k}`, `${pic('style', k)}<strong>${n}</strong>`, 'style', ` aria-pressed="${m.style === k}"`)).join('')}</div>
      <label>Name of this world<input maxlength="60" value="${esc(m.name)}" data-input="map:title" /></label>
      <label class="check"><input type="checkbox" data-change="map:names"${m.names ? ' checked' : ''} /><span>Names on the map</span></label>
      <div class="row wrap">${btn('picture', 'Save as a picture', 'calm')}</div>
      <div class="dialog-end">${btn(`delete:${m.id}`, 'Delete this world', 'danger')}<button class="primary" data-do="close">Done</button></div>`);
    pictures($('#dialog'));
  }

  // The party walks to a place, and into the dungeon there if asked.
  function arrive(s, h = null) { if (s.town && !s.town.party) s.town.party = { x: Math.floor(s.town.w / 2), y: Math.floor(s.town.h / 2) }; A.walkTo(mine(), s, h); if (h && a.town !== h.id) a.town = h.id; else if (!h && home()) a.town = null; paint(); view.look(s.x + 0.5, s.y + 0.5); a.among = null; if (game()?.vote?.kind === 'place') table.run('novote'); }
  const acts = {
    tab(k) { Object.assign(a, { tab: k, full: a.full && k !== 'map', sel: k === 'party' ? a.sel : null, placing: null }); if (k !== 'build') a.brush = ''; $('.game-panel').scrollTop = 0; paint(); },
    part(k) { Object.assign(a, { part: k, placing: null, brush: '' }); $('.game-panel').scrollTop = 0; paint(); },
    full() { a.full = !a.full; paint(); },
    zoom(k) { view.zoom(+k); },
    whole() { view.fit(true); },
    find() { const p = map().party; if (p) view.look(p.x + 0.5, p.y + 0.5); else note('The party is not on the map yet.'); },
    unselect() { a.sel = null; a.plans = []; paint(); },
    see(id) { const x = A.findSite(world(), id), s = x?.s; if (!s) return; a.town = x.home?.id || null; a.plans = []; paint(); a.sel = id; view.look(s.x + 0.5, s.y + 0.5); if (a.full && !guest()) a.full = false; showCard(); $('.game-panel').scrollTop = 0; paint(); },
    brush(k) { Object.assign(a, { brush: a.brush === k ? '' : k, placing: null, sel: null, full: false }); paint(); },
    wide(n) { a.wide = +n; paint(); },
    undo() { const last = a.past.pop(); if (!last) return; Object.assign(mine(), JSON.parse(last)); view.fresh(); changed(); },
    put(k) { Object.assign(a, { placing: a.placing?.k === k ? null : { k, name: A.kindsOf(map())[k] }, full: false }); paint(); },
    fresh(place) { Object.assign(a, { placing: { k: 'dungeon', name: PLACES[place].name, once: true, more: { place, name: PLACES[place].name } }, full: false }); paint(); },
    bring(k, id) { const d = k === 'game' ? table.dungeons().find((x) => x.id === id) : sketches().find((x) => x.id === id); if (!d) return; Object.assign(a, { placing: { k: 'dungeon', name: d.name, once: true, more: { place: d.place, name: d.name, [k]: id } }, full: false }); paint(); },
    stopplacing() { a.placing = null; paint(); },
    move(id) { Object.assign(a, { placing: { move: id, once: true }, full: false }); paint(); },
    remove(id) { a.sel = null; edit((m) => { m.sites = m.sites.filter((s) => s.id !== id); }); },
    placeparty() { a.placing = { party: true, once: true }; a.full = false; paint(); },
    sketch: (id) => openSketch(id),
    goto(id) { const x = mine() && A.findSite(mine(), id); if (!x) return; const { s } = x; edit(() => arrive(s, x.home), false); note(`The party ${x.home ? 'walks' : 'travels'} to ${s.name || kindOf(s)}.`); if (!$('.world-page')) location.hash = '#/world'; },
    // In a game the app runs, a tap takes the party to the market and opens it.
    market(id) { const x = A.findSite(mine(), id); if (!x) return; if (!A.isAt(mine(), x.s, x.home)) { arrive(x.s, x.home); mine().at = game().id; a.sel = id; changed(); } share(); table.run('market'); },
    stay(id) { const x = A.findSite(mine(), id), { s } = x; arrive(s, x.home); mine().at = game().id; changed(); table.run('rest'); note(`Everyone sleeps well in ${s.name}.`); },
    enter(id) {
      const m = mine(), found = m && A.findSite(m, id), s = found?.s, away = auto() && s?.game !== game().id;
      if (!s) return;
      if (auto() && A.SAFE.includes(s.k)) { acts.stay(id); return; }
      // A town opens onto its streets. Only a town nobody has drawn yet may still hold a dungeon of its own.
      if (!found.home && A.TOWNS.includes(s.k) && !linked(s)) { acts.goto(id); if (s.town) acts.into(id); else { a.sel = id; showCard(); paint(); } if (!$('.world-page')) location.hash = '#/world'; return; }
      if (s.sketch) { acts.goto(id); return; }
      if (!linked(s)) s.game = table.make({ place: s.place || A.FITS[s.k] || 'crypt', name: s.name || A.SPOTS[s.k] || A.KINDS[s.k], style: m.style });
      arrive(s, found.home);
      const was = game()?.id;
      table.visit(s.game);
      // The way there takes a night, so everyone arrives rested.
      if (away) { m.at = s.game; table.run('rest'); }
      changed();
      saveNow();
      if (was === s.game || game()) location.hash = '#/play';
    },
    among(id) { const list = a.among ||= likely(); a.among = list.includes(id) ? list.filter((x) => x !== id) : [...list, id]; paint(); },
    ask() { const m = mine(); Object.assign(m, { shared: true, shown: m.shown + 1 }); changed(); table.run('votewhere', a.among); a.tab = 'party'; paint(); },
    present() { const m = mine(); Object.assign(m, { shared: true, shown: m.shown + 1 }); changed(); note('The players are looking at the map now.'); },
    settings,
    restyle(k) { mine().style = k; view.fresh(); changed(); settings(); },
    picture() { const m = map(); atlasPicture({ ...m, sites: m.sites.filter((s) => !s.hidden) }).toBlob((blob) => { const url = URL.createObjectURL(blob); Object.assign(document.createElement('a'), { href: url, download: `${m.name}.png` }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }); },
    // Up and down between the three stages.
    'stay-here'() {},
    up() { const h = home(); Object.assign(a, { town: null, sel: guest() ? null : h?.id || null, placing: null, brush: '', plans: [], among: null, part: 'places' }); paint(); },
    down() {
      const w = game(), s = site(), here = s && !isTownSite(s) && s.k !== 'label' && !s.sketch;
      if (here) { acts.enter(s.id); return; }
      if (w && A.findGame(mine(), w.id)) { location.hash = '#/play'; return; }
      Object.assign(a, { tab: 'build', part: 'dungeons', sel: null, brush: '', placing: null }); paint(); note('Pick a dungeon, put it on the map, then go inside.');
    },
    level(k) { const x = game() && A.findGame(mine(), game().id), t = x?.home || A.townOf(mine(), mine().inTown) || mine().sites.find((s) => s.town); Object.assign(a, { town: k === 'town' && t ? t.id : null, sel: null, placing: null, brush: '' }); location.hash = '#/world'; if (k === 'town' && !t) setTimeout(() => acts.notown()); },
    notown() { Object.assign(a, { tab: 'build', part: 'places', sel: null, brush: '', placing: null }); paint(); note('Put a city or town on the map first, then tap it.'); },
    into(id) { const s = world().sites.find((x) => x.id === id); if (!s?.town) return; Object.assign(a, { town: id, sel: null, placing: null, brush: '', plans: [], among: null, part: s.town.sites.length > 3 ? 'places' : 'land' }); if (!simple() && a.part === 'land') a.brush = 'road'; if (a.tab === 'map' && wide()) a.tab = 'build'; paint(); },
    scratch(id) { edit(() => { const s = site(id); s.town = blankTown(mine(), s); if (s.game) s.game = null; }); acts.into(id); },
    plans(id) { const s = site(id); a.plans = [0, 1, 2].map(() => makeTown(mine(), s)); for (const c of document.querySelectorAll('canvas[data-map^="plan"]')) c.done = false; $('.game-panel').scrollTop = 0; paint(); },
    noplans() { a.plans = []; paint(); },
    plan(i) { const t = a.plans[+i], id = a.sel; if (!t) return; edit(() => { const s = site(id); s.town = t; if (s.game) s.game = null; }); acts.into(id); },
    who(id) { edit(() => { site(id).note = resident(site(id)); }, false); },
    delete(id) {
      const m = all().list.find((x) => x.id === id), n = m ? own(m).length : 0;
      if (m) dialog(`Delete ${esc(m.name)}?`, `<p>The whole map goes, with every place on it.${n ? ` ${n === 1 ? 'One dungeon' : `${n} dungeons`} you built there can stay.` : ''} Characters are kept.</p><div class="dialog-end"><button data-do="close">Keep it</button>${n ? btn(`reallydelete:${id}`, 'Delete the map only', 'danger') : ''}${btn(`reallydelete:${id}:all`, n ? 'Delete everything' : 'Delete', 'danger')}</div>`);
    },
    reallydelete(id, more) {
      const d = all(), m = d.list.find((x) => x.id === id), open = d.open;
      $('#dialog').close();
      if (!m) return;
      const dungeons = more ? table.erase(own(m)) : null;
      if (open === id) { const w = game(); if (w?.atlas) { w.atlas = null; table.touched(); } d.open = null; }
      d.list = d.list.filter((x) => x !== m);
      saveNow();
      gone(m.name, () => { d.list.unshift(m); d.open ||= open; dungeons?.(); saveNow(); }, '#/dm/world');
    },
    // Start page
    style(k) { a.style = k; table.redraw(); },
    size(k) { a.size = k; table.redraw(); },
    kind(k) { a.kind = k; ideas(); table.redraw(); scrollTo(0, 0); },
    others() { ideas(); table.redraw(); },
    create() { a.making = a.making ? false : true; table.redraw(); },
    kinds() { a.kind = ''; table.redraw(); },
    choose(i) { keep(a.ideas[+i]); },
    blank(t = '~') { const m = A.makeAtlas({ size: a.size, style: a.style, name: 'My world' }); Object.assign(m, { land: m.land.map((r) => t.repeat(r.length)), river: m.river.map((r) => '0'.repeat(r.length)), road: m.road.map((r) => '0'.repeat(r.length)), sites: [], party: null }); keep(m); if (all().open === m.id) { Object.assign(a, { part: 'land', brush: t === '~' ? '.' : 'f', wide: 3 }); paint(); } },
    begin(k) { a.making = k || true; table.redraw(); scrollTo(0, 0); },
    open(id) { all().open = id; Object.assign(a, { tab: 'build', part: 'places', town: undefined, plans: [], making: false, sel: null, brush: '', placing: null, full: false, among: null, past: [] }); saveNow(); share(); location.hash = '#/world'; },
  };

  // Players are brought to the map when it is shown, and back when they arrive.
  let seen = null, sheet = '', met = '';
  function news(w) {
    if (!w) { paint(); return; }
    if (guest()) {
      const now = { id: w.id, shown: w.atlas?.shown || 0, vote: w.vote?.kind === 'place' && !w.vote.won ? w.vote.n : 0, out: !!w.atlas?.out, town: w.atlas?.inTown || null };
      seen ||= { ...now, out: false };
      if (location.hash === '#/play' && w.atlas && w.id === seen.id && (now.shown > seen.shown || (now.vote && now.vote !== seen.vote) || (now.out && !seen.out))) location.hash = '#/world';
      else if (location.hash === '#/world' && (w.id !== seen.id || !w.atlas || (seen.out && !now.out) || w.mode === 'fight')) location.hash = '#/play';
      // The players' map follows the party into a town and out again, and shows whatever is voted on.
      if (now.town !== seen.town || now.shown > seen.shown) { a.town = now.town; a.sel = null; }
      if (now.vote && now.vote !== seen.vote) { const x = A.findSite(w.atlas, w.vote.among?.[0]); if (x) a.town = x.home?.id || null; }
      seen = now;
      const sign = JSON.stringify(w.atlas && { ...w.atlas, party: 0, shown: 0, updatedAt: 0 });
      if (sign !== sheet) { sheet = sign; view.fresh(); }
    } else {
      // Opened from the Play page: the party stands wherever that dungeon is.
      if (w.auto.rooms) { const m = all().list.find((x) => x.sites.length && A.findGame(x, w.id)); if (m) all().open = m.id; }
      // In a game the app runs, going back inside is walking back there from the market.
      if (seen?.id !== w.id || (w.auto.rooms && location.hash === '#/play' && mine()?.party && !A.isAt(mine(), ...at(mine(), w.id)))) { const m = mine(), x = m && A.findGame(m, w.id); if (x) { A.walkTo(m, x.s, x.home); a.town = x.home?.id || null; saveNow(); } }
      seen = { id: w.id };
      share();
    }
    if (met !== meet.topic()) { met = meet.topic(); if (met && $('.world-page')) $('.game-panel').scrollTop = 0; if (met && $('.world-page')) Object.assign(a, { tab: 'party', full: false, placing: null, brush: '' }); }
    paint();
  }

  addEventListener('resize', () => paint());
  return {
    page, mount, startPage, decorate, key, news, paint, outside,
    has: () => !!map(),
    run(name, ...args) { acts[name]?.(...args); },
    input([name], el) {
      const m = mine(), s = site();
      if (name === 'title') { m.name = el.value.trim() || 'My world'; changed(); return; }
      if (!s) return;
      if (name === 'name') { s.name = el.value; view.fresh(); }
      if (name === 'note') s.note = el.value;
      m.updatedAt = Date.now();
      clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveNow(); share(); }, 400);
      const h = name === 'name' && $('.game-panel .self h2'); if (h) h.textContent = s.name || kindOf(s);
    },
    changed([name], el) {
      if (name === 'hidden') edit(() => { site().hidden = el.checked; });
      if (name === 'inside') edit(() => { Object.assign(site(), { place: el.value, game: null }); });
      if (name === 'shared') { mine().shared = el.checked; changed(); }
      if (name === 'names') { mine().names = el.checked; view.fresh(); changed(); }
    },
    test: { a, view, mine, home },
  };
}
