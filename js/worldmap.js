// The world map: making one, painting it, putting dungeons on it, and leading
// the party from place to place. Players see the same page without the tools.
import { store } from './store.js';
import { icon } from './icons.js';
import { PLACES } from './places.js';
import * as A from './atlas.js';
import { POTION } from './world.js';
import { purse } from './rules.js';
import { atlasPicture, landPicture, sitePicture } from './atlasart.js';
import { makeAtlasView } from './atlasview.js';

const STYLES = { ink: 'Ink map', painted: 'Painted', anime: 'Anime', pixel: 'Pixel' };
const MASTER = [['map', 'Map', 'g.map'], ['build', 'Build', 'g.build'], ['party', 'Everyone', 't.party'], ['story', 'Story', 't.rumor'], ['log', 'Dice', 'k.roll']];
const PLAYER = [['map', 'Map', 'g.map'], ['places', 'Places', 'g.place'], ['party', 'Party', 't.party']];
const MAX = 12;

export function worldMaps({ $, esc, dialog, bin, gone, table, sketches, openSketch }) {
  const a = { tab: 'build', part: 'dungeons', making: false, full: false, sel: null, brush: '', wide: 1, placing: null, note: '', style: 'ink', size: 'medium', kind: '', ideas: [], among: null, past: [] };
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
  const auto = () => !guest() && !!game()?.auto.rooms && !!mine()?.sites.some((s) => s.game === game().id);
  const simple = () => guest() || auto();
  const map = () => (guest() ? game()?.atlas || null : mine());
  const site = (id = a.sel) => map()?.sites.find((s) => s.id === id) || null;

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
    const next = m.shared ? A.forTable(m, w.id) : null;
    if (JSON.stringify(next) !== JSON.stringify(w.atlas)) { w.atlas = next; table.touched(); }
  }
  // The world around a dungeon that the app runs. It is made the first time the
  // party comes out, and used again by every later game of that kind.
  function journey() {
    const w = game(), { list } = all();
    if (guest() || !w?.auto.rooms) return;
    let m = list.find((x) => x.sites.some((s) => s.game === w.id));
    if (!m) {
      m = list.find((x) => x.auto);
      if (!m) { const kinds = ['continent', 'island', 'coast', 'inland']; m = Object.assign(A.makeAtlas({ kind: kinds[Math.floor(Math.random() * kinds.length)], style: w.style }), { auto: true }); list.unshift(m); }
      const p = m.party || { x: Math.floor(m.w / 2), y: Math.floor(m.h / 2) };
      A.freshDungeon(m, p, { place: w.place, name: w.name, game: w.id });
      view.fresh();
    }
    const s = m.sites.find((x) => x.game === w.id);
    all().open = m.id;
    if (!s) return;
    if (w.done && !s.done) { s.done = true; view.fresh(); }
    if (!m.party || !m.auto || m.at !== w.id) { m.party = { x: s.x, y: s.y }; m.at = w.id; }
    m.shared = true;
    if (m.auto) { const n = m.sites.length; A.stock(m); if (m.sites.length !== n) view.fresh(); }
    saveNow(); share();
  }
  // Somebody took the way out, so everyone looks at the map now.
  function outside() { journey(); const m = mine(); if (!auto()) return; m.shown += 1; Object.assign(a, { tab: 'places', sel: null, full: false, placing: null, brush: '' }); changed(); location.hash = '#/world'; }
  const shot = () => { const m = mine(); return m ? JSON.stringify({ land: m.land, river: m.river, road: m.road, sites: m.sites, party: m.party }) : ''; };
  // One change that can be taken back.
  function edit(fn, fresh = true) { const was = shot(), wrong = fn(mine()); if (was !== shot()) a.past = [...a.past, was].slice(-40); if (fresh) view.fresh(); changed(); if (typeof wrong === 'string' && wrong) note(wrong); }
  function note(text) { a.note = text; clearTimeout(noteTimer); noteTimer = setTimeout(() => { a.note = ''; paint(); }, 3500); paint(); }

  // ---------- The map itself ----------

  const brush = () => (!simple() && a.tab === 'build' && a.part === 'land' && a.brush && !a.placing ? { what: a.brush, wide: ['road', 'river', 'clear'].includes(a.brush) ? 1 : a.wide } : null);
  function dab(x, y) {
    const b = brush(), m = mine();
    if (b && m && A.paint(m, b.what, x, y, b.wide)) view.touch(x - b.wide, y - b.wide, x + b.wide, y + b.wide);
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
      if (p.party) { a.placing = null; edit(() => { m.party = { x, y }; }, false); return; }
      edit(() => { const s = A.addSite(m, p.k, x, y, p.more || {}); if (!s) return 'The map is full.'; if (p.once) { a.placing = null; a.sel = s.id; } return ''; });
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
  const own = (m) => { const ids = new Set(m.sites.map((s) => s.game)); return table.dungeons().filter((d) => ids.has(d.id)).map((d) => d.id); };
  const linked = (s) => (s?.game ? table.dungeons().find((d) => d.id === s.game) : null) || null;
  const kindOf = (s) => (s.k === 'dungeon' ? PLACES[s.place]?.name || 'Dungeon' : s.k === 'label' ? 'Name of a region' : A.KINDS[s.k]);
  const here = (s) => map().party && map().party.x === s.x && map().party.y === s.y;

  function card(s) {
    const back = btn('unselect', '‹ Back', 'quiet');
    const head = `<div class="self">${s.k === 'label' ? icon('g.brush') : pic('site', s.id)}<div><h2>${esc(s.name || kindOf(s))}</h2><small>${esc([kindOf(s), here(s) && 'the party is here', s.hidden && 'secret'].filter(Boolean).join(', '))}</small></div></div>`;
    if (guest()) return `${back}${head}`;
    if (auto()) return `${back}${head}${outing(s)}`;
    const d = linked(s), into = s.k !== 'label' && !s.sketch, crowd = d && d.heroes.length;
    return `${back}${head}
      ${into ? `<div class="row wrap">${btn(`enter:${s.id}`, d?.open ? 'Go back in' : 'Go inside', 'primary large')}${here(s) ? '' : btn(`goto:${s.id}`, 'Party goes here', 'calm')}</div>
        <p class="muted">${d ? `${d.rooms} ${d.rooms === 1 ? 'room' : 'rooms'} built${crowd ? `, with ${esc(d.heroes.join(', '))}` : ''}.` : s.game ? 'That dungeon was deleted. Going inside starts a new one.' : `Going inside starts a new dungeon here: ${PLACES[s.place || A.FITS[s.k] || 'crypt'].name.toLowerCase()}.`}</p>` : ''}
      ${s.sketch ? `<div class="row wrap">${btn(`sketch:${s.sketch}`, 'Open the sketch', 'primary large')}${here(s) ? '' : btn(`goto:${s.id}`, 'Party goes here', 'calm')}</div>` : ''}
      <label>Name<input maxlength="60" value="${esc(s.name)}" data-input="map:name" data-keep="map-name-${s.id}" /></label>
      ${into && !d ? `<label>What is inside<select data-change="map:inside">${Object.entries(PLACES).map(([k, p]) => `<option value="${k}"${k === (s.place || A.FITS[s.k] || 'crypt') ? ' selected' : ''}>${p.name}</option>`).join('')}</select></label>` : ''}
      ${s.k === 'label' ? '' : `<label>Your notes<textarea rows="3" maxlength="2000" data-input="map:note" data-keep="map-note-${s.id}" placeholder="Only you see this">${esc(s.note)}</textarea></label>`}
      <label class="check"><input type="checkbox" data-change="map:hidden"${s.hidden ? ' checked' : ''} /><span>Keep it secret<small>Players do not see it on the map.</small></span></label>
      <div class="row wrap">${btn(`move:${s.id}`, 'Move', 'calm')}${btn(`remove:${s.id}`, 'Remove from the map', d ? 'calm' : 'danger')}${d ? `<button class="danger" data-do="game:delete:${d.id}">Delete this dungeon</button>` : ''}</div>`;
  }

  // What the party can do at a place when the app runs the game.
  function outing(s) {
    const d = linked(s), w = game();
    if (s.k === 'label') return '';
    if (A.SAFE.includes(s.k)) {
      const buyers = w.units.filter((u) => u.kind === 'hero' && !u.owner && w.sheets[u.charId]);
      return `<p>Friendly people, warm beds and somebody who sells potions.</p><div class="row wrap">${btn(`stay:${s.id}`, 'Stay the night', 'primary large')}</div>
        ${here(s) && buyers.length ? `<h3>Healing potions, ${POTION} silver each</h3><div class="row wrap">${buyers.map((u) => { const rich = purse(w.sheets[u.charId]); return `<button class="calm" data-do="game:potion:${u.id}"${rich < POTION ? ' disabled' : ''}>One for ${esc(u.name)}<small> (has ${Math.floor(rich)} silver)</small></button>`; }).join('')}</div>` : ''}`;
    }
    return `${s.done ? '<p>You cleared this one.</p>' : '<p>Enemies here are as strong as you are when you go in.</p>'}<div class="row wrap">${btn(`enter:${s.id}`, d ? 'Go back in' : 'Go inside', s.done ? 'calm' : 'primary large')}</div>`;
  }

  const undo = () => btn('undo', 'Undo', 'calm', a.past.length ? '' : ' disabled');
  function landPanel() {
    const on = (k) => a.brush === k;
    return `<div class="row wrap"><p class="grow">${a.brush ? 'Drag on the map to paint. Two fingers move it.' : 'Pick a kind of land, then drag on the map.'}</p>${a.brush ? btn('brush:', 'Stop painting', 'calm') : ''}${undo()}</div>
      <div class="tiles">${Object.entries(A.LAND).map(([k, [name]]) => tile(`brush:${k}`, 'land', k, name, on(k))).join('')}${[['road', 'Road'], ['river', 'River'], ['clear', 'Erase roads and rivers']].map(([k, n]) => btn(`brush:${k}`, `${pic('way', k)}<strong>${n}</strong>`, 'tile', ` aria-pressed="${on(k)}"`)).join('')}</div>
      <h3>Size of the brush</h3><div class="switch" role="group" aria-label="Size of the brush">${[[1, 'Small'], [2, 'Medium'], [3, 'Large'], [5, 'Huge']].map(([n, name]) => btn(`wide:${n}`, name, '', ` aria-pressed="${a.wide === n}"`)).join('')}</div>`;
  }
  // New dungeons first, then other places to explore, then towns.
  const rank = (s) => (s.done ? 3 : s.k === 'dungeon' ? 0 : A.SAFE.includes(s.k) ? 2 : 1);
  const byUse = (s, t) => { const p = map().party; return rank(s) - rank(t) || (p ? Math.hypot(s.x - p.x, s.y - p.y) - Math.hypot(t.x - p.x, t.y - p.y) : 0); };
  function placesPanel() {
    const m = map();
    if (simple()) return `<h2>${auto() ? 'Where to next?' : esc(m.name)}</h2><ul class="options">${m.sites.filter((s) => s.k !== 'label').sort(byUse).map((s) => `<li>${btn(`see:${s.id}`, `${pic('site', s.id)}<span>${esc(s.name || kindOf(s))}</span>${here(s) ? '<b>Here</b>' : s.done ? '<b>Cleared</b>' : ''}`, 'option')}</li>`).join('')}</ul>`;
    return `<div class="row wrap"><p class="grow">Pick something, then tap the map. Tap anything already there to open it.</p>${undo()}</div>
      <div class="tiles">${Object.entries(A.KINDS).map(([k, name]) => tile(`put:${k}`, 'kind', k, name, a.placing?.k === k)).join('')}</div>`;
  }
  function dungeonsPanel() {
    const m = map(), on = (k, id) => m.sites.find((s) => s[k] === id), games = table.dungeons(), drawn = sketches();
    const one = (k, id, place, name, small) => { const s = on(k, id), v = `${k}:${id}`; return btn(s ? `see:${s.id}` : `bring:${v}`, `${pic('place', place)}<strong>${esc(name)}</strong><small>${s ? 'On the map' : small}</small>`, `tile${s ? ' spent' : ''}`, ` aria-pressed="${a.placing?.more?.[k] === id}"`); };
    return `<div class="row wrap"><p class="grow">${games.length || drawn.length ? 'Pick a dungeon, then tap where it belongs.' : 'Pick a kind of dungeon, then tap where it belongs. You build the inside when the party gets there.'}</p>${undo()}</div>
      ${games.length || drawn.length ? `<h3>Dungeons you made</h3><div class="tiles">${games.map((d) => one('game', d.id, d.place, d.name, `${d.rooms} ${d.rooms === 1 ? 'room' : 'rooms'}`)).join('')}${drawn.map((d) => one('sketch', d.id, d.place, d.name, 'Paper sketch')).join('')}</div><h3>A new dungeon</h3>` : ''}
      <div class="tiles">${Object.entries(PLACES).map(([k, p]) => tile(`fresh:${k}`, 'place', k, p.name, a.placing?.more?.place === k && !a.placing.more.game && !a.placing.more.sketch)).join('')}</div>`;
  }
  // The closest places are the likely choices, dungeons before anything else.
  function likely() {
    const m = mine(), p = m.party || { x: m.w / 2, y: m.h / 2 };
    return m.sites.filter((s) => s.k !== 'label' && !s.hidden && !here(s) && !s.done).sort((s, t) => (t.k === 'dungeon') - (s.k === 'dungeon') || Math.hypot(s.x - p.x, s.y - p.y) - Math.hypot(t.x - p.x, t.y - p.y)).slice(0, 3).map((s) => s.id);
  }
  function partyPanel() {
    const w = game(), m = map(), block = meet.active() ? meet.block() : '';
    const list = w ? w.units.filter((u) => u.kind === 'hero' && !u.out) : [];
    const people = list.length ? `<ul class="crew">${list.map((u) => `<li style="--hue:${u.hue}">${icon(u.pic)}<span>${esc(u.name)}<small>${u.hp} of ${u.max} health</small></span></li>`).join('')}</ul>` : '';
    if (guest()) return `${block}${people}${meet.begin()}`;
    const picked = a.among ||= likely();
    const where = !w || w.vote && !w.vote.won || w.mode === 'fight' ? '' : `<h3>Where to next?</h3>
      ${m.sites.some((s) => s.k !== 'label' && !s.hidden) ? `<div class="chips" role="group" aria-label="Places to vote on">${m.sites.filter((s) => s.k !== 'label' && !s.hidden).sort((s, t) => picked.includes(t.id) - picked.includes(s.id)).map((s) => btn(`among:${s.id}`, esc(s.name || kindOf(s)), 'chip', ` aria-pressed="${picked.includes(s.id)}"`)).join('')}</div>
      <div class="row wrap">${btn('ask', `${icon('g.vote')}<span>Let the party vote</span>`, 'primary with-icon', picked.length > 1 && list.length ? '' : ' disabled')}</div><p class="muted">${list.length ? 'Choose at least two places. You can always just tap a place and send the party there.' : 'Nobody is playing yet. Go inside a dungeon to add players.'}</p>` : '<p class="muted">Put some places on the map first.</p>'}`;
    return `${block}${people || (w ? '' : '<p>Nobody is playing yet. Go inside a dungeon to add players or invite them.</p>')}${where}
      ${auto() ? meet.begin() : `${w ? `<h3>What players see</h3><label class="check"><input type="checkbox" data-change="map:shared"${m.shared ? ' checked' : ''} /><span>Players can open this map<small>Never your notes or anything secret.</small></span></label>${btn('present', 'Show it to them now', 'calm')}` : ''}
      ${m.party ? '' : btn('placeparty', 'Put the party on the map', 'calm')}${meet.begin()}`}`;
  }

  // ---------- Putting it on screen ----------

  const tabs = () => (simple() ? PLAYER : MASTER.filter(([k]) => k !== 'log' || game()));
  const buildPanel = () => `<div class="switch" role="group" aria-label="What to build">${[['dungeons', 'Dungeons'], ['places', 'Places'], ['land', 'Land']].map(([k, n]) => btn(`part:${k}`, n, '', ` aria-pressed="${a.part === k}"`)).join('')}</div>${{ dungeons: dungeonsPanel, places: placesPanel, land: landPanel }[a.part]()}`;
  function header() {
    const m = map(), w = game();
    return `<a class="quiet button back" href="${guest() ? '#/play' : auto() ? '#/' : '#/dm/world'}" aria-label="Leave the map">‹</a><p class="where"><b>${esc(m.name)}</b><small>World map</small></p>
      ${table.line()}${simple() ? `<a class="button ${w?.done ? 'calm' : 'primary'}" href="#/play">Back inside</a>${guest() ? '' : btn('settings', icon('g.paint'), 'calm', ' aria-label="Look and options"')}` : `${w ? `<a class="button calm to-table" href="#/play">${icon('t.door')}<span>${esc(w.name)}</span></a>` : ''}${btn('settings', icon('g.paint'), 'calm', ' aria-label="Look and options"')}`}`;
  }
  function hint() {
    if (a.note) return `<p>${esc(a.note)}</p>`;
    if (a.placing) return `<p>${a.placing.move ? 'Tap the new spot.' : a.placing.party ? 'Tap where the party is.' : `Tap the map to add: <b>${esc(a.placing.name)}</b>`}</p>${btn('stopplacing', a.placing.once ? 'Cancel' : 'Done', a.placing.once ? 'calm' : 'primary')}`;
    const said = meet.line();
    if (said || guest()) return said;
    if (auto()) return a.sel ? '' : '<p>Tap a dungeon to explore it, or a town to rest.</p>';
    return a.sel || a.brush || table.dungeons().some((d) => map().sites.some((s) => s.game === d.id)) ? '' : '<p>Tap any place to go inside and build it.</p>';
  }
  function paint() {
    const root = $('.world-page'), m = map();
    if (!root || !m) return;
    if (!tabs().some(([k]) => k === a.tab) || (wide() && a.tab === 'map')) a.tab = simple() ? 'places' : 'build';
    root.className = `game world-page ${a.tab === 'map' ? 'only-map' : a.full ? 'only-panel' : 'split'}`;
    const s = site();
    table.set('.game-bar', header());
    const line = hint();
    table.set('.hint', line);
    $('.hint').hidden = !line;
    table.set('.game-panel', s && ['build', 'places'].includes(a.tab) ? card(s) : { map: () => '', build: buildPanel, places: placesPanel, party: partyPanel, ...table.panels }[a.tab]());
    table.set('.game-tabs', tabs().map(([k, n, p]) => btn(`tab:${k}`, `${icon(k === 'party' && meet.active() ? 'g.vote' : p)}<span>${k === 'party' && meet.active() ? 'Vote' : n}</span>`, k === 'party' && meet.active() ? 'alert' : '', k === a.tab ? ' aria-current="page"' : '')).join('')
      + (a.tab === 'map' ? '' : btn('full', a.full ? 'Half' : 'Full', 'full', ` aria-label="${a.full ? 'Show the map too' : 'Hide the map'}"`)));
    pictures(root);
    const w = game();
    view.show(m, { sel: ['build', 'places'].includes(a.tab) ? s?.id : null, brush: brush(), party: m.party, marks: w?.vote?.kind === 'place' ? meet.marks() : [], heroes: w ? w.units.filter((u) => u.kind === 'hero' && !u.out) : [] });
  }
  // Little pictures on the buttons. Each one is only drawn when it is new.
  function pictures(root) { for (const c of root.querySelectorAll('canvas[data-map]')) if (!c.done) { c.done = true; draw(c); } }
  function draw(c) {
    const [kind, v] = c.dataset.map.split(':'), style = kind === 'style' ? v : map() && $('.world-page') ? map().style : a.style;
    let p = null;
    if (kind === 'kind') p = v === 'label' ? null : sitePicture({ k: v }, style);
    if (kind === 'place') p = sitePicture({ k: 'dungeon', place: v }, style);
    if (kind === 'site') { const s = site(v); if (s) p = sitePicture(s, style); }
    if (kind === 'land') p = landPicture(v, style);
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
  const wayPicture = (v, style) => atlasPicture({ w: 4, h: 3, land: ['....', '....', '....'], river: v === 'river' ? ['1000', '1111', '0001'] : ['0000', '0000', '0000'], road: v === 'road' ? ['0001', '1111', '1000'] : ['0000', '0000', '0000'], sites: [], style, names: false });
  const SAMPLE = { w: 9, h: 6, land: ['ffmmmhf..', 'f.hmmh...', '~~.hh.a..', '~~~~..a..', '~~~~~....', '~~~~~~~..'], river: ['000000000', '000000100', '000000100', '000001100', '000011000', '000000000'], road: ['000000000', '000000000', '000000000', '000000000', '000001111', '000000000'], sites: [{ id: 'a', k: 'castle', x: 7, y: 1, name: '' }, { id: 'b', k: 'port', x: 5, y: 4, name: '' }], names: false };

  function page(topbar) {
    if (guest() && !game()) return table.page(topbar);
    if (table.moved()) return table.page(topbar);
    if (!guest()) { table.wake(); journey(); }
    if (!map()) return `${topbar}<main class="home"><h1>${guest() ? 'There is no world map yet' : 'No map is open'}</h1><div class="row wrap"><a class="button primary" href="${guest() ? '#/play' : '#/dm/world'}">${guest() ? 'Back to the game' : 'Make one'}</a></div></main>`;
    return `<div class="game world-page split"><div class="game-top"><header class="game-bar"></header><div class="voice"></div></div>
      <section class="stage" aria-label="World map"><div class="slot"></div><div class="zoom">${btn('zoom:1.3', '+', 'calm', ' aria-label="Zoom in"')}${btn('zoom:0.77', '−', 'calm', ' aria-label="Zoom out"')}${btn('whole', icon('g.globe'), 'calm', ' aria-label="Show the whole map"')}${btn('find', icon('g.walk'), 'calm', ' aria-label="Find the party"')}</div><div class="hint" aria-live="polite"></div></section>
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
    const onMap = new Set(list.flatMap((m) => m.sites.map((s) => s.game)).filter(Boolean)), loose = table.carryOn((w) => !onMap.has(w.id), 'Dungeons that are not on a map');
    return `${list.length ? `<section class="saved"><h2>Your worlds</h2><ul class="fighters">${[...list].sort((x, y) => y.updatedAt - x.updatedAt).map((m) => `<li>${btn(`open:${m.id}`, `${icon('g.globe')}<span><strong>${esc(m.name)}</strong><small>${m.sites.filter((s) => s.k !== 'label').length} places</small></span>`, 'line')}${bin(`map:delete:${m.id}`, m.name)}</li>`).join('')}</ul></section>` : ''}
      ${!a.making && (list.length || loose) ? `<div class="row wrap">${btn('create', `${icon('start')}<span>Create a world</span>`, `${list.length ? 'calm' : 'primary large'} with-icon`)}</div>${loose}` : `<section class="center-stage begin">${loose ? btn('create', 'Back', 'quiet') : ''}<h2 class="prompt-title">What does your world look like?</h2>
        <div class="styles" role="group" aria-label="Art style">${Object.entries(STYLES).map(([k, n]) => btn(`style:${k}`, `${pic('style', k)}<strong>${n}</strong>`, 'style', ` aria-pressed="${a.style === k}"`)).join('')}</div>
        <div class="switch" role="group" aria-label="Size">${Object.entries(A.WIDTHS).map(([k, [n]]) => btn(`size:${k}`, n, '', ` aria-pressed="${a.size === k}"`)).join('')}</div>
        <div class="tiles places">${Object.entries(A.WORLDS).map(([k, n]) => btn(`kind:${k}`, `${icon(WORLD_PIC[k][0])}<strong>${n}</strong>`, 'tile', ` style="--hue:${WORLD_PIC[k][1]}"`)).join('')}</div>
        <div class="row wrap">${btn('blank', 'Start with an empty sea', 'calm')}</div>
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
  function arrive(s) { mine().party = { x: s.x, y: s.y }; view.look(s.x + 0.5, s.y + 0.5); a.among = null; if (game()?.vote?.kind === 'place') table.run('novote'); }
  const acts = {
    tab(k) { Object.assign(a, { tab: k, full: a.full && k !== 'map', sel: k === 'party' ? a.sel : null, placing: null }); if (k !== 'build') a.brush = ''; $('.game-panel').scrollTop = 0; paint(); },
    part(k) { Object.assign(a, { part: k, placing: null, brush: '' }); $('.game-panel').scrollTop = 0; paint(); },
    full() { a.full = !a.full; paint(); },
    zoom(k) { view.zoom(+k); },
    whole() { view.fit(true); },
    find() { const p = map().party; if (p) view.look(p.x + 0.5, p.y + 0.5); else note('The party is not on the map yet.'); },
    unselect() { a.sel = null; paint(); },
    see(id) { const s = site(id); if (!s) return; a.sel = id; view.look(s.x + 0.5, s.y + 0.5); if (a.full && !guest()) a.full = false; showCard(); $('.game-panel').scrollTop = 0; paint(); },
    brush(k) { Object.assign(a, { brush: a.brush === k ? '' : k, placing: null, sel: null, full: false }); paint(); },
    wide(n) { a.wide = +n; paint(); },
    undo() { const last = a.past.pop(); if (!last) return; Object.assign(mine(), JSON.parse(last)); view.fresh(); changed(); },
    put(k) { Object.assign(a, { placing: a.placing?.k === k ? null : { k, name: A.KINDS[k] }, full: false }); paint(); },
    fresh(place) { Object.assign(a, { placing: { k: 'dungeon', name: PLACES[place].name, once: true, more: { place, name: PLACES[place].name } }, full: false }); paint(); },
    bring(k, id) { const d = k === 'game' ? table.dungeons().find((x) => x.id === id) : sketches().find((x) => x.id === id); if (!d) return; Object.assign(a, { placing: { k: 'dungeon', name: d.name, once: true, more: { place: d.place, name: d.name, [k]: id } }, full: false }); paint(); },
    stopplacing() { a.placing = null; paint(); },
    move(id) { Object.assign(a, { placing: { move: id, once: true }, full: false }); paint(); },
    remove(id) { a.sel = null; edit((m) => { m.sites = m.sites.filter((s) => s.id !== id); }); },
    placeparty() { a.placing = { party: true, once: true }; a.full = false; paint(); },
    sketch: (id) => openSketch(id),
    goto(id) { const s = site(id) || mine()?.sites.find((x) => x.id === id); if (!s) return; edit(() => arrive(s), false); note(`The party travels to ${s.name || kindOf(s)}.`); if (!$('.world-page')) location.hash = '#/world'; },
    stay(id) { const s = site(id); arrive(s); mine().at = game().id; changed(); table.run('rest'); note(`Everyone sleeps well in ${s.name}.`); },
    enter(id) {
      const m = mine(), s = m?.sites.find((x) => x.id === id), away = auto() && s?.game !== game().id;
      if (!s) return;
      if (auto() && A.SAFE.includes(s.k)) { acts.stay(id); return; }
      if (s.sketch) { acts.goto(id); return; }
      if (!linked(s)) s.game = table.make({ place: s.place || A.FITS[s.k] || 'crypt', name: s.name || kindOf(s), style: m.style });
      arrive(s);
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
    picture() { const m = mine(); atlasPicture({ ...m, sites: m.sites.filter((s) => !s.hidden) }).toBlob((blob) => { const url = URL.createObjectURL(blob); Object.assign(document.createElement('a'), { href: url, download: `${m.name}.png` }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }); },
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
    create() { a.making = !a.making; table.redraw(); },
    kinds() { a.kind = ''; table.redraw(); },
    choose(i) { keep(a.ideas[+i]); },
    blank() { const m = A.makeAtlas({ size: a.size, style: a.style, name: 'My world' }); Object.assign(m, { land: m.land.map((r) => '~'.repeat(r.length)), river: m.river.map((r) => '0'.repeat(r.length)), road: m.road.map((r) => '0'.repeat(r.length)), sites: [], party: null }); keep(m); if (all().open === m.id) Object.assign(a, { part: 'land', brush: '.', wide: 3 }); },
    open(id) { all().open = id; Object.assign(a, { tab: 'build', part: 'dungeons', making: false, sel: null, brush: '', placing: null, full: false, among: null, past: [] }); saveNow(); share(); location.hash = '#/world'; },
  };

  // Players are brought to the map when it is shown, and back when they arrive.
  let seen = null, sheet = '', met = '';
  function news(w) {
    if (!w) { paint(); return; }
    if (guest()) {
      const now = { id: w.id, shown: w.atlas?.shown || 0, vote: w.vote?.kind === 'place' && !w.vote.won ? w.vote.n : 0, out: !!w.atlas?.out };
      seen ||= { ...now, out: false };
      if (location.hash === '#/play' && w.atlas && w.id === seen.id && (now.shown > seen.shown || (now.vote && now.vote !== seen.vote) || (now.out && !seen.out))) location.hash = '#/world';
      else if (location.hash === '#/world' && (w.id !== seen.id || !w.atlas || (seen.out && !now.out) || w.mode === 'fight')) location.hash = '#/play';
      seen = now;
      const sign = JSON.stringify(w.atlas && { ...w.atlas, party: 0, shown: 0, updatedAt: 0 });
      if (sign !== sheet) { sheet = sign; view.fresh(); }
    } else {
      // Opened from the Play page: the party stands wherever that dungeon is.
      if (w.auto.rooms) { const m = all().list.find((x) => x.sites.some((s) => s.game === w.id)); if (m) all().open = m.id; }
      if (seen?.id !== w.id) { const m = mine(), s = m?.sites.find((x) => x.game === w.id); if (s) { m.party = { x: s.x, y: s.y }; saveNow(); } }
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
    test: { a, view, mine },
  };
}
