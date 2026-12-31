// The dungeon master's pages. app.js owns the dice, dialogs and page frame and
// hands over what these pages need.
import { store } from './store.js';
import { icon, addIcons } from './icons.js';
import pictures from './dmicons.js';
import * as D from './dice.js';
import { CONDITIONS } from './rules.js';
import { DANGER, DEFAULT_DAMAGE, KINDS, STEPS, parseAttack, typical, xpFor } from './bestiary.js';
import { RACES } from './sigil.js';
import { MOODS, STORIES } from './stories.js';
import { IDEAS } from './ideas.js';
import * as M from './dungeon.js';
import * as C from './campaign.js';

addIcons({ ...pictures, 'g.shop': 'M72 56h368l48 128a52 52 0 0 1-98 24 54 54 0 0 1-89 0 54 54 0 0 1-90 0 54 54 0 0 1-89 0 52 52 0 0 1-98-24zM72 262q34 8 58-12v110h252V250q24 20 58 12v194H72z' });

const DM_TABS = [['world', 'World', 'g.globe'], ['play', 'Quick dungeon', 't.door'], ['story', 'Story', 't.rumor'], ['fight', 'Fight', 't.fight'], ['dungeon', 'Sketches', 't.dungeon']];
export const DM_PAGES = ['play', 'story', 'fight', 'world', 'dungeon', 'enemies'];
const SCORES = { Str: 'Strength', Dex: 'Dexterity', Con: 'Constitution', Int: 'Intelligence', Wis: 'Wisdom', Cha: 'Charisma' };

export function dungeonMaster({ $, esc, signed, ui, record, check, dialog, openSheet, render, download, refresh, startPage }) {
  const dm = { query: '', kind: '', mood: '', pad: 'hurt', tool: 'look', stamp: 'door', size: 'medium', players: false, editing: false, fresh: false, ideas: [], cursor: null, start: null };
  const T = C.getTable;
  const map = () => T().maps.find((m) => m.id === T().map);
  const btn = (act, text, cls = '', extra = '') => `<button${cls ? ` class="${cls}"` : ''} data-do="dm:${act}"${extra}>${text}</button>`;
  const fold = (id, title, body, open = ui.open.has(id)) => `<details class="panel" data-fold="${id}"${open ? ' open' : ''}><summary><h2>${title}</h2></summary>${body}</details>`;

  const title = (text) => `<h2 id="sheet-title" tabindex="-1" autofocus>${esc(text)}</h2>`;
  const beast = (id) => icon(id.startsWith('own-') ? 't.own' : `e.${id}`);
  const face = (v) => icon(RACES.includes(v.sheet?.ancestry) ? `r.${v.sheet.ancestry}` : 't.person');

  // ---------- Fight ----------

  const attackText = (a, s) => `${a.name} ${a.save ? '' : signed(s.aim)}`.trim();
  const attacks = (id, s) => s.attacks.map((a, i) => btn(`attack:${id}:${i}`, `${attackText(a, s)}${a.dmg ? ` <small>${a.dmg}</small>` : ''}`, 'strike')).join('');

  // One line per fighter. Tapping it opens the numbers.
  function fighter(c) {
    const v = C.view(c);
    const now = T().turn === c.id;
    const down = v.hp === 0;
    const pct = Math.round((v.hp / v.max) * 100);
    const under = [now && !v.foe && 'Taking a turn', `Armor ${v.ac}`, ...v.conditions].filter(Boolean).join(', ');
    return `<li class="fighter${now ? ' now' : ''}${down ? ' down' : ''}" style="--hue:${v.hue}"${now ? ' id="now" aria-current="true"' : ''}>
      <button class="line" data-do="dm:card:${c.id}">${v.foe ? beast(v.stats.id) : face(v)}<span><strong>${esc(v.name)}</strong><small>${under}</small></span>
        <span class="bar life${pct <= 25 ? ' low' : pct <= 50 ? ' half' : ''}" style="--fill:${pct}%"><b>${down ? (v.foe ? 'Out' : 'Down') : v.hp}</b></span></button>
      ${now && v.foe ? `<div class="turn"><div class="row wrap">${attacks(c.id, v.stats)}</div><p class="muted">${esc(v.stats.text)}</p></div>` : ''}
    </li>`;
  }

  const levelSelect = (level) => `<label>How strong are they?<select name="level">${C.LEVELS.map((l, i) => `<option value="${i + 1}"${level === i + 1 ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  function partyCard() {
    const t = T();
    const spare = store.characters.filter((c) => !t.party.some((p) => p.charId === c.id));
    return `${title('Your players')}
      ${t.party.length ? `<div class="chips">${t.party.map((p) => btn(`card:${p.id}`, esc(C.view(p).name), 'chip')).join('')}</div>` : ''}
      ${spare.length ? `<p>Characters on this device:</p><div class="chips">${spare.map((c) => btn(`join:${c.id}`, `+ ${esc(c.name)}`, 'primary')).join('')}</div>` : ''}
      <form class="item-form" data-form="dm:member"><p>Someone on their own phone or on paper:</p>
        <label>Name<input name="name" maxlength="60" required autocomplete="off" /></label>
        <div class="pair three"><label>Armor<input name="ac" type="number" inputmode="numeric" min="1" max="40" value="10" /></label><label>Health<input name="max" type="number" inputmode="numeric" min="1" max="9999" value="20" /></label></div>
        ${levelSelect(1)}<button>Add player</button></form>`;
  }

  const partyLine = () => {
    const t = T();
    return btn('card:@party', t.party.length ? `${icon('t.party')}<span>${esc(t.party.map((p) => C.view(p).name).join(', '))}</span>` : `${icon('t.party')}<span>Add your players</span>`, 'calm party-line');
  };
  function fight() {
    const t = T();
    if (!t.foes.length) {
      return `${partyLine()}<section class="center-stage"><h2 class="prompt">How hard is this fight?</h2>
        <div class="three latest">${[['easy', 'Easy', 130, 'e.giant-rat'], ['fair', 'Fair', 80, 'e.orc'], ['hard', 'Hard', 25, 'e.dragon']].map(([k, name, hue, pic]) => `<button class="choice" style="--hue:${hue}" data-do="dm:surprise:${k}">${icon(pic)}<strong>${name}</strong></button>`).join('')}</div>
        <p class="muted">Enemies are picked to match ${C.power().guess ? 'four new players' : 'your players'}.</p>
        <a class="calm button" href="#/dm/enemies">Choose the enemies myself</a>${C.canUndo() ? btn('undo', 'Undo', 'quiet') : ''}</section>`;
    }
    const hard = C.difficulty();
    const beaten = t.foes.every((f) => f.hp === 0);
    const turn = C.anyone(t.turn);
    return `<div class="fight-bar"><p>${t.round ? `<b>${turn ? esc(C.view(turn).name) : ''}</b> <small>Round ${t.round}</small>` : `<b>${hard.name} fight</b>${C.power().guess ? ' <small>for four new players</small>' : ''}`}</p>
        <div class="row">${btn('undo', 'Undo', 'quiet', C.canUndo() ? '' : ' disabled')}${beaten ? btn('finish', 'They won', 'primary large') : t.round ? btn('turn:1', 'Next turn', 'primary large') : btn('begin', 'Start', 'primary large')}</div></div>
      <ol class="fighters">${C.order().map(fighter).join('')}</ol>
      <div class="row wrap">${t.party.length ? '' : partyLine()}<a class="calm button" href="#/dm/enemies">Add enemies</a>${t.party.length ? btn('card:@party', 'Players', 'calm') : ''}${beaten ? '' : btn('finish', 'End the fight', 'calm')}</div>`;
  }

  // ---------- Enemies ----------

  const matches = (q) => C.allEnemies().filter((e) => (!dm.kind || e.kind === dm.kind) && `${e.name} ${e.kind}`.toLowerCase().includes(q.trim().toLowerCase()));
  const count = (n) => (n === 1 ? '1 enemy' : `${n} enemies`);

  function enemies() {
    const n = T().foes.length;
    const list = matches(dm.query).sort((a, b) => a.danger - b.danger);
    return `<div class="fight-bar"><p>${n ? `<b>${count(n)}</b> <small>in the fight</small>` : '<b>Tap an enemy</b>'}</p><a class="button primary large" href="#/dm/fight">${n ? 'To the fight' : 'Back'}</a></div>
      <div class="search-line"><input type="search" data-input="dm:query" data-keep="dm-query" value="${esc(dm.query)}" placeholder="Search" aria-label="Search enemies" autocomplete="off" />
      <select data-change="dm:kind" aria-label="Kind of enemy">${['', ...(T().own.length ? ['Yours'] : []), ...KINDS.map((k) => k.name)].map((k) => `<option value="${k}"${dm.kind === k ? ' selected' : ''}>${k || 'Every kind'}</option>`).join('')}</select></div>
      ${STEPS.map(([name, lo, hi]) => { const some = list.filter((e) => e.danger >= lo && e.danger <= hi); return some.length ? `<section class="group"><h2>${name}, ${xpFor(lo)} XP</h2><ul class="tiles">${some.map((e) => `<li><button class="tile" style="--hue:${e.hue}" data-do="dm:card:${e.id}">${beast(e.id)}<strong>${esc(e.name)}</strong></button></li>`).join('')}</ul></section>` : ''; }).join('') || '<p class="muted">Nothing matches.</p>'}
      ${btn('card:@own', 'Make your own enemy', 'calm')}`;
  }

  const ownCard = () => `${title('Your own enemy')}<form class="item-form" data-form="dm:own">
      <label>Name<input name="name" maxlength="40" required autocomplete="off" /></label>
      <label>How dangerous?<select name="danger">${DANGER.slice(1).map((d, i) => `<option value="${i + 1}">${i + 1}, ${d.toLowerCase()}</option>`).join('')}</select></label>
      <label>What makes it special?<input name="text" maxlength="300" autocomplete="off" /></label>
      ${fold('dm-own-more', 'Set the numbers myself', `<div class="pair"><label>Attack name<input name="attack" maxlength="30" placeholder="Bite" autocomplete="off" /></label><label>Damage dice<input name="dmg" maxlength="12" placeholder="1d8+2" autocomplete="off" autocapitalize="off" /></label><label>Health<input name="hp" type="number" inputmode="numeric" min="1" max="9999" /></label><label>Armor<input name="ac" type="number" inputmode="numeric" min="1" max="30" /></label></div>`)}
      <button class="primary">Make it</button></form>`;

  const big = (label, value) => `<div class="stat"><span>${label}</span><b>${value}</b></div>`;
  const resist = (who, s) => `<h3>Resisting your players</h3><div class="chips">${Object.entries(s.resists).map(([k, n]) => btn(`resist:${who}:${k}`, `${SCORES[k].slice(0, 3)} ${signed(n)}`, 'chip', ` aria-label="Resist with ${SCORES[k]}"`)).join('')}</div>`;

  function enemyCard(e) {
    return `<div style="--hue:${e.hue}"><div class="sheet-head">${beast(e.id)}<div><h2 id="sheet-title" tabindex="-1" autofocus>${esc(e.name)}</h2><small>Danger ${e.danger} of 10, worth ${xpFor(e.danger)} XP</small></div></div>
      <p>${esc(e.text)}</p>
      <p class="muted">${e.hp} health, armor ${e.ac}${e.moves ? `, ${e.moves}` : ''}. ${e.attacks.map((a) => `${esc(a.name)}${a.dmg ? ` ${a.dmg}` : ''}`).join(', ')}.</p></div>
      <h3>How many?</h3><div class="pad five">${[1, 2, 3, 4, 5].map((n) => btn(`add:${e.id}:${n}`, n, 'primary')).join('')}</div>
      <div class="row wrap">${btn(`add:${e.id}:1:boss`, 'One, as a boss', 'calm')}${e.id.startsWith('own-') ? btn(`disown:${e.id}`, 'Delete', 'quiet') : ''}</div>`;
  }

  // Health first, as one tap on a number. Everything rarer is folded away.
  function fighterCard(c) {
    const v = C.view(c);
    const how = [['hurt', 'Hurt'], ['mend', 'Heal']];
    return `<div style="--hue:${v.hue}"><div class="sheet-head">${v.foe ? beast(v.stats.id) : face(v)}<div><h2 id="sheet-title" tabindex="-1" autofocus>${esc(v.name)}</h2><small>${v.hp} of ${v.max} health${v.temp ? `, ${v.temp} temporary` : ''}. Armor ${v.ac}</small></div></div></div>
      <div class="switch" role="group" aria-label="Hurt or heal">${how.map(([k, name]) => btn(`pad:${k}`, name, '', ` aria-pressed="${dm.pad === k}"`)).join('')}</div>
      <div class="pad ${dm.pad}">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 25, 30].map((n) => btn(`amount:${c.id}:${n}`, n, '', ` aria-label="${dm.pad === 'hurt' ? 'Hurt' : 'Heal'} ${n}"`)).join('')}</div>
      ${fold('dm-c', `Conditions${v.conditions.length ? ` (${v.conditions.length})` : ''}`, `<div class="chips">${Object.entries(CONDITIONS).map(([k]) => btn(`condition:${c.id}:${k}`, k, 'chip', ` aria-pressed="${v.conditions.includes(k)}"`)).join('')}</div>${v.conditions.map((k) => `<p class="muted"><b>${k}.</b> ${CONDITIONS[k].text}</p>`).join('')}`)}
      ${fold('dm-m', 'More', `${v.foe ? `<div class="row wrap" style="--hue:${v.hue}">${attacks(c.id, v.stats)}</div><p>${esc(v.stats.text)}</p>${resist(c.id, v.stats)}` : ''}
        <label>Place in the turn order<input type="number" inputmode="numeric" value="${c.init ?? ''}" placeholder="Rolled when the fight starts" data-input="dm:init:${c.id}" /></label>
        ${v.foe ? `<label>Name<input maxlength="60" value="${esc(c.name)}" data-input="dm:foename:${c.id}" /></label>${btn(`drop:${c.id}`, 'Remove from the fight', 'danger')}`
        : `${v.sheet ? `<a class="button calm" href="#/c/${v.sheet.id}/play">Open their sheet</a>` : `<form class="item-form" data-form="dm:edit:${c.id}"><label>Name<input name="name" maxlength="60" value="${esc(c.name)}" required /></label><div class="pair"><label>Armor<input name="ac" type="number" min="1" max="40" value="${c.ac}" /></label><label>Full health<input name="max" type="number" min="1" max="9999" value="${c.max}" /></label></div>${levelSelect(c.level)}<button>Save</button></form>`}${btn(`leave:${c.id}`, 'Remove player', 'danger')}`}`)}`;
  }

  // ---------- Dungeon ----------

  const TOOLS = [['look', 'Open'], ['room', 'Room'], ['hall', 'Corridor'], ['water', 'Water'], ['stamp', 'Add'], ['erase', 'Erase']];
  const TOOL_PIC = { look: 't.look', room: 't.room', hall: 'mag.stone', water: 't.water', stamp: 't.loot', erase: 't.erase' };
  const HINTS = { look: 'Tap a room to open it.', room: 'Drag from corner to corner to dig a room.', hall: 'Drag to dig.', water: 'Drag to add water.', stamp: 'Pick something, then tap the map. Tap it again to take it away.', erase: 'Drag over anything to remove it.' };
  const S = 20;
  const spot = (i) => [(i % M.SIZE) * S, Math.floor(i / M.SIZE) * S];

  // What the players have seen: explored rooms and the corridors leading off them.
  function visible(m) {
    if (!dm.players) return () => true;
    const seen = new Set();
    const open = [];
    for (const r of m.rooms.filter((x) => x.seen)) for (const i of M.box(r.y * M.SIZE + r.x, (r.y + r.h - 1) * M.SIZE + r.x + r.w - 1).cells) { seen.add(i); open.push(i); }
    while (open.length) {
      const i = open.pop();
      for (const j of [i % M.SIZE < M.SIZE - 1 ? i + 1 : -1, i % M.SIZE ? i - 1 : -1, i + M.SIZE, i - M.SIZE]) {
        if (j < 0 || j >= m.cells.length || seen.has(j) || m.cells[j] === M.ROCK || m.marks[j] === 'secret' || M.roomAt(m, j)) continue;
        seen.add(j);
        open.push(j);
      }
    }
    return (i) => seen.has(i);
  }

  function drawMap(m) {
    const see = visible(m);
    const cell = (i) => (see(i) ? m.cells[i] : M.ROCK);
    let floor = '', water = '', walls = '';
    for (let i = 0; i < m.cells.length; i++) {
      const tile = cell(i);
      if (tile === M.ROCK) continue;
      const [x, y] = spot(i);
      const sq = `M${x} ${y}h${S}v${S}h-${S}z`;
      floor += sq;
      if (tile === M.WATER) water += sq;
      if (y === 0 || cell(i - M.SIZE) === M.ROCK) walls += `M${x} ${y}h${S}`;
      if (y === (M.SIZE - 1) * S || cell(i + M.SIZE) === M.ROCK) walls += `M${x} ${y + S}h${S}`;
      if (x === 0 || cell(i - 1) === M.ROCK) walls += `M${x} ${y}v${S}`;
      if (x === (M.SIZE - 1) * S || cell(i + 1) === M.ROCK) walls += `M${x + S} ${y}v${S}`;
    }
    const marks = Object.entries(m.marks).filter(([i, k]) => see(+i) && m.cells[i] !== M.ROCK && !(dm.players && ['trap', 'enemy', 'loot', 'secret'].includes(k))).map(([i, k]) => {
      const [x, y] = spot(+i);
      if (k === 'door' || k === 'secret') {
        // A door stands across the way people walk.
        const across = m.cells[+i - 1] === M.ROCK || m.cells[+i + 1] === M.ROCK;
        return `<rect class="m-${k}" ${across ? `x="${x + 1}" y="${y + 7}" width="18" height="6"` : `x="${x + 7}" y="${y + 1}" width="6" height="18"`} rx="1"/>`;
      }
      return `<g class="m-${k}">${icon(`t.${k}`).replace('<svg class="icon"', `<svg x="${x + 1.5}" y="${y + 1.5}" width="17" height="17"`)}</g>`;
    }).join('');
    const labels = m.rooms.map((r, n) => (dm.players && !r.seen ? '' : `<text class="m-n${r.seen ? ' seen' : ''}" x="${r.x * S + 4}" y="${r.y * S + 15}">${n + 1}</text>`)).join('');
    const size = M.SIZE * S;
    return `<svg id="map" class="map tool-${dm.players || !dm.editing ? 'look' : dm.tool}" viewBox="0 0 ${size} ${size}" tabindex="0" role="application" aria-label="Dungeon map. Use the arrow keys and Enter, or the list of rooms below.">
      <defs><pattern id="grid" width="${S}" height="${S}" patternUnits="userSpaceOnUse"><path class="m-grid" d="M${S} 0V${S}H0"/></pattern></defs>
      <rect class="m-rock" width="${size}" height="${size}"/><rect width="${size}" height="${size}" fill="url(#grid)" opacity="0.35"/>
      <path class="m-floor" d="${floor}"/><path fill="url(#grid)" d="${floor}"/><path class="m-water" d="${water}"/>
      <path class="m-wall" d="${walls}"/>${marks}${labels}<g id="ghost"></g></svg>`;
  }

  const roomFoes = (r) => r.foes.map(([id, n]) => (C.enemy(id) ? `${n > 1 ? `${n} × ` : ''}${C.enemy(id).name}` : '')).filter(Boolean).join(', ');

  const maker = () => `<div class="switch" role="group" aria-label="Size">${Object.entries(M.SIZES).map(([k, [name]]) => btn(`size:${k}`, name, '', ` aria-pressed="${dm.size === k}"`)).join('')}</div>
      <div class="three latest wrap3">${Object.entries(M.THEMES).map(([k, x]) => `<button class="choice" style="--hue:${x.hue}" data-do="dm:generate:${k}">${icon(x.pic)}<strong>${x.name}</strong></button>`).join('')}</div>
      ${btn('blank', 'Draw my own', 'calm')}`;

  function dungeon() {
    const t = T();
    const m = map();
    if (!m || dm.fresh) return `<section class="center-stage"><h2 class="prompt">Where are they going?</h2>${maker()}${m ? btn('fresh', 'Back to the map', 'quiet') : ''}</section>`;
    const buttons = dm.players ? btn('players', 'Back to your view', 'primary')
      : dm.editing ? `${btn('editing', 'Done', 'primary')}${btn('undo', 'Undo', 'calm', C.canUndo() ? '' : ' disabled')}${m.rooms.some((r) => !r.text && !r.foes.length) ? btn('fillall', 'Fill empty rooms', 'calm') : ''}${btn('delmap', 'Delete map', 'quiet')}`
        : `${btn('players', 'Show the players', 'calm')}${btn('editing', 'Edit', 'calm')}${btn('fresh', 'New', 'calm')}`;
    return `<div class="map-head">${dm.editing ? `<input maxlength="60" value="${esc(m.name)}" data-input="dm:mapname" data-keep="mapname" aria-label="Name of this place" />`
      : t.maps.length > 1 && !dm.players ? `<select data-change="dm:map" aria-label="Map">${t.maps.map((x) => `<option value="${x.id}"${x === m ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : `<h2>${esc(m.name)}</h2>`}</div>
      <div class="builder"><div class="board">
        ${dm.editing ? `<div class="tools" role="group" aria-label="Tools">${TOOLS.map(([k, name]) => btn(`tool:${k}`, `${icon(TOOL_PIC[k])}<span>${name}</span>`, 'tool', ` aria-pressed="${dm.tool === k}"`)).join('')}</div>
        ${dm.tool === 'stamp' ? `<div class="chips" role="group" aria-label="What to add">${Object.entries(M.MARKS).map(([k, name]) => btn(`stamp:${k}`, name, 'chip', ` aria-pressed="${dm.stamp === k}"`)).join('')}</div>` : ''}<p class="muted">${HINTS[dm.tool]}</p>` : ''}
        ${drawMap(m)}
        <div class="row wrap">${buttons}</div></div>
      ${dm.players || dm.editing ? '' : `<ol class="rooms">${m.rooms.map((r, n) => `<li><button class="${r.seen ? 'seen' : ''}" data-do="dm:card:${r.id}"><b>${n + 1}</b><span><strong>${esc(r.name)}</strong>${roomFoes(r) || r.trap ? `<small>${esc([roomFoes(r), r.trap && 'Trap'].filter(Boolean).join('. '))}</small>` : ''}</span></button></li>`).join('')}</ol>`}</div>`;
  }

  function roomCard(r) {
    const field = (key, label, rows, max) => `<label>${label}<textarea rows="${rows}" maxlength="${max}" data-input="dm:room:${r.id}:${key}">${esc(r[key])}</textarea></label>`;
    if (dm.players) return `${title(r.name)}<p class="read">${esc(r.text)}</p>`;
    return `${title(r.name)}
      ${r.text ? `<p class="read">${esc(r.text)}</p>` : ''}
      ${r.trap ? `<p>${icon('t.trap')}<span>${esc(r.trap)}</span></p>` : ''}${r.loot ? `<p>${icon('t.loot')}<span>${esc(r.loot)}</span></p>` : ''}
      ${r.foes.length ? `<p>${icon('t.enemy')}<span>${esc(roomFoes(r))}</span></p>${btn(`ambush:${r.id}`, 'Start this fight', 'primary large')}` : r.text || r.trap || r.loot ? '' : '<p class="muted">Nothing here yet.</p>'}
      <div class="row wrap">${btn(`seen:${r.id}`, r.seen ? 'Explored ✓' : 'Mark as explored', 'calm')}${btn(`refill:${r.id}`, 'Roll something else', 'calm')}</div>
      ${fold('dm-r', 'Change this room', `<label>Name<input maxlength="60" value="${esc(r.name)}" data-input="dm:room:${r.id}:name" /></label>${field('text', 'Read this aloud', 3, 2000)}
        ${r.foes.length ? `<ul class="chips">${r.foes.map(([id, k], i) => `<li>${btn(`unfoe:${r.id}:${i}`, `${k} × ${esc(C.enemy(id)?.name || 'Gone')} ✕`, 'chip')}</li>`).join('')}</ul>` : ''}
        <label>Add an enemy<select data-change="dm:roomfoe:${r.id}"><option value="">Choose…</option>${C.allEnemies().map((e) => `<option value="${e.id}">${esc(e.name)} (${e.danger})</option>`).join('')}</select></label>
        ${field('trap', 'Trap', 2, 400)}${field('loot', 'Treasure', 2, 400)}
        <div class="row wrap">${btn(`roomtrap:${r.id}`, 'Roll a trap', 'calm')}${btn(`roomloot:${r.id}`, 'Roll treasure', 'calm')}${btn(`fillin:${r.id}`, 'Remove room', 'danger')}</div>`)}`;
  }

  // ---------- Story ----------

  const shelf = () => {
    const t = T();
    const open = t.threads.filter((x) => !x.done).length;
    return `<div class="shelf">${[['@people', 'People', 't.names', t.people.length], ['@threads', 'Loose ends', 't.rumor', open], ['@notes', 'Notes', 't.notes', 0], ['@ideas', 'Quick idea', 't.ideas', 0]].map(([id, name, pic, n]) => btn(`card:${id}`, `${icon(pic)}<span>${name}${n ? ` <b>${n}</b>` : ''}</span>`)).join('')}</div>`;
  };

  function story() {
    const s = T().story;
    if (!s) {
      const mood = MOODS.find((m) => m.id === dm.mood);
      const told = T().told;
      return `<section class="center-stage"><h2 class="prompt">What kind of story?</h2>
        <div class="three${mood ? '' : ' latest'}">${MOODS.map((m) => `<button class="choice" style="--hue:${m.hue}" data-do="dm:mood:${m.id}" aria-pressed="${m === mood}">${icon(m.pic)}<strong>${m.name}</strong>${mood ? '' : `<small>${m.text}</small>`}</button>`).join('')}</div>
        ${mood ? `<div class="three latest sprouting stories" id="stories">${mood.stories.map((x, i) => `<button class="choice" style="--hue:${mood.hue};--i:${i}" data-do="dm:card:${x.id}">${icon(x.pic)}<strong>${x.title}</strong>${told.includes(x.id) ? '<small>Told ✓</small>' : ''}</button>`).join('')}</div>` : ''}
        ${btn('ownstory', 'Write my own', 'calm')}${C.canUndo() ? btn('undo', 'Undo', 'quiet') : ''}</section>${shelf()}`;
    }
    const x = s.scenes[s.at];
    const last = s.at === s.scenes.length - 1;
    const foes = x.fight.split(' ').slice(1).map((id) => C.enemy(id)?.name).filter(Boolean);
    return `<div class="story-head"><p>${esc(s.title)}</p><div class="dots" role="group" aria-label="Scenes">${s.scenes.map((y, i) => `<button data-do="dm:scene:${i}" aria-label="Scene ${i + 1}: ${esc(y.name)}"${i === s.at ? ' aria-current="step"' : ''} class="${i < s.at ? 'past' : ''}"></button>`).join('')}</div></div>
      <article class="scene" style="--hue:${s.hue}"><h2 id="scene" tabindex="-1">${esc(x.name)}</h2>
        ${x.read ? `<p class="read">${esc(x.read)}</p>` : '<p class="muted">Tap Change to write what the players see.</p>'}
        ${x.secret ? `<details class="secret" data-fold="dm-secret"${ui.open.has('dm-secret') ? ' open' : ''}><summary>Only you know</summary><p>${esc(x.secret)}</p></details>` : ''}
        ${x.choices.length ? `<h3>${last ? 'How does it end?' : 'What do they do?'}</h3><ul class="paths">${x.choices.map(([act, then], i) => `<li class="${x.chosen === i ? 'open' : ''}"><button data-do="dm:choose:${i}" aria-expanded="${x.chosen === i}">${esc(act)}</button>${x.chosen === i ? `<p>${esc(then)}</p>` : ''}</li>`).join('')}</ul>` : ''}
        ${foes.length || x.theme ? `<div class="row wrap">${foes.length ? btn('scenefight', `${icon('t.fight')}<span>Fight: ${esc(foes.join(', '))}</span>`, 'with-icon') : ''}${x.theme ? btn('scenemap', `${icon('t.dungeon')}<span>Open the map</span>`, 'with-icon') : ''}</div>` : ''}
        <div class="scene-nav">${s.at ? btn(`scene:${s.at - 1}`, 'Back', 'quiet') : '<span></span>'}${btn('card:@scene', 'Change', 'quiet')}${last ? btn('endstory', 'Finish the story', 'primary large') : btn(`scene:${s.at + 1}`, 'Next scene', 'primary large')}</div>
      </article>${shelf()}`;
  }

  function storyCard(x) {
    const mood = MOODS.find((m) => m.stories.includes(x));
    return `<div style="--hue:${mood.hue}"><div class="sheet-head">${icon(x.pic)}<h2 id="sheet-title" tabindex="-1" autofocus>${x.title}</h2></div><p>${x.about}.</p>
      <p class="muted">Five scenes, about an evening. You read, they decide, and every scene tells you what happens next.</p></div>
      ${btn(`tell:${x.id}`, 'Tell this story', 'primary large')}`;
  }

  function sceneCard() {
    const s = T().story;
    if (!s) return '';
    const x = s.scenes[s.at];
    const area = (key, label, rows) => `<label>${label}<textarea rows="${rows}" maxlength="3000" data-input="dm:scenetext:${key}">${esc(x[key])}</textarea></label>`;
    return `${title('Change this scene')}
      <label>Name<input maxlength="80" value="${esc(x.name)}" data-input="dm:scenetext:name" /></label>
      ${area('read', 'Read this aloud', 5)}${area('secret', 'Only you know', 3)}
      ${fold('dm-ch', 'What might they do?', [0, 1, 2].map((i) => `<label>${['First', 'Second', 'Third'][i]} option<input maxlength="200" value="${esc(x.choices[i]?.[0] || '')}" data-input="dm:choice:${i}:0" /></label><label>What happens then<textarea rows="2" maxlength="1000" data-input="dm:choice:${i}:1">${esc(x.choices[i]?.[1] || '')}</textarea></label>`).join(''))}
      ${fold('dm-st', 'The whole story', `<label>Title<input maxlength="80" value="${esc(s.title)}" data-input="dm:storytitle" /></label><div class="row wrap">${btn('addscene', 'Add a scene after this', 'calm')}${s.scenes.length > 1 ? btn('cutscene', 'Remove this scene', 'calm') : ''}${btn('dropstory', 'Stop telling this story', 'danger')}</div>`)}
      ${btn('done', 'Done', 'primary')}`;
  }

  const peopleCard = () => `${title('People')}${btn('someone', 'Someone new', 'primary')}
      ${T().people.length ? `<ul class="cast">${T().people.map((p) => `<li><button data-do="dm:card:${p.id}"><strong>${esc(p.name)}</strong><small>${esc(p.text)}</small></button></li>`).join('')}</ul>` : '<p class="muted">Everyone your players meet is kept here.</p>'}`;
  const personCard = (p) => `${title(p.name)}<label>Name<input maxlength="60" value="${esc(p.name)}" data-input="dm:person:${p.id}:name" /></label>
      <label>Who they are and what they want<textarea rows="4" maxlength="1000" data-input="dm:person:${p.id}:text">${esc(p.text)}</textarea></label>
      <div class="row wrap">${btn('card:@people', 'Done', 'primary')}${btn(`forget:${p.id}`, 'Remove', 'quiet')}</div>`;
  const threadsCard = () => `${title('Loose ends')}<p class="muted">Promises, secrets and enemies who got away. Good stories start here.</p>
      <ul class="ends">${T().threads.map((x) => `<li class="${x.done ? 'done' : ''}">${btn(`tie:${x.id}`, x.done ? '✓' : '', 'tick', ` aria-pressed="${x.done}" aria-label="Done: ${esc(x.text)}"`)}<span>${esc(x.text)}</span>${x.done ? btn(`cut:${x.id}`, 'Remove', 'quiet') : btn(`grow:${x.id}`, 'Make it a story', 'quiet')}</li>`).join('')}</ul>
      <form class="pool" data-form="dm:thread"><input name="text" maxlength="400" required placeholder="The duke knows our names" aria-label="New loose end" autocomplete="off" /><button>Add</button></form>`;
  const notesCard = () => `${title('Notes')}<textarea rows="12" maxlength="50000" data-input="dm:notes" aria-label="Your notes" placeholder="What happened last time?">${esc(T().notes)}</textarea>
      ${fold('dm-save', 'Save or move this game', `<p>Your stories, fights and maps are saved on this device. Download a copy to keep it safe or take it to another device.</p><div class="row wrap">${btn('export', 'Download', 'calm')}${btn('import', 'Bring in a copy', 'calm')}${btn('wipe', 'Start over', 'danger')}</div>`)}`;
  const ideasCard = () => {
    const [x] = dm.ideas;
    return `${title('Quick idea')}${x ? `<div class="idea"><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p><div class="row wrap">${btn(`idea:${x.key}`, 'Another', 'primary')}${x.kept ? '<span class="good">Kept</span>' : btn('keep:0', x.key === 'names' ? 'Keep in People' : 'Keep in notes', 'calm')}</div></div>` : '<p>Did they ask something you did not plan for?</p>'}
      <ul class="tiles small">${Object.entries(IDEAS).map(([k, [name]], i) => `<li><button class="tile" style="--hue:${(i * 47 + 20) % 360}" data-do="dm:idea:${k}">${icon(`t.${k}`)}<strong>${name}</strong></button></li>`).join('')}</ul>`;
  };

  const HELP = () => `<ol class="how">
        <li>${icon('g.globe')}<p><b>Create a world in three stages.</b> Paint the map, build its towns, then go into a dungeon. You build each room of a dungeon as the players open doors.</p></li>
        <li>${icon('t.rumor')}<p><b>Pick a story and read the first scene aloud.</b> Then ask, “What do you do?”</p></li>
        <li>${icon('cha')}<p><b>Tap the option closest to what they say.</b> It tells you what happens. If they do something else, decide what makes sense.</p></li>
        <li>${icon('k.roll')}<p><b>“Insight 12” means one player rolls that skill</b> and needs 12 or more. For anything else, use 10 for easy, 15 for tricky and 20 for hard.</p></li>
        <li>${icon('t.fight')}<p><b>In a fight, enemies play themselves.</b> The map shows whose turn it is. To move and attack with them yourself, tap the paintbrush and turn that off.</p></li>
        <li>${icon('start')}<p><b>Defeated enemies give XP by themselves.</b> Everyone in the room gets 1 for a weak enemy, 2 for a tougher one, 3 for a dangerous one and 5 for a boss. For good ideas and stories, add more under Everyone.</p></li></ol>
      <details><summary>How a fight works</summary><ul class="facts"><li>Highest number goes first.</li><li>On a turn: move, and do one thing.</li><li>An attack hits if the roll is the target’s armor or more. A natural 20 doubles the dice. A natural 1 misses.</li><li>To resist, the target rolls. If they reach the number, they usually take half.</li><li>A player at 0 health rolls a death save each turn. Three successes and they are stable, three failures and they die.</li><li>A short rest gives back half of health and magic. A long rest gives back everything.</li></ul></details>
      <details><summary>What conditions do</summary><dl class="defs">${Object.entries(CONDITIONS).map(([k, x]) => `<div><dt>${k}</dt><dd>${x.text}</dd></div>`).join('')}</dl></details>
      <div class="dialog-end"><button class="primary" data-do="close">Got it</button></div>`;

  // ---------- Page and cards ----------

  const page = (topbar, d20icon) => `${topbar}<div class="character dm">
    <nav class="tabs" aria-label="Dungeon master pages">${DM_TABS.filter(([key]) => key === 'world' || key === (ui.tab === 'enemies' ? 'fight' : ui.tab)).map(([key, name, pic]) => `<a href="#/dm/${key}"${key === (ui.tab === 'enemies' ? 'fight' : ui.tab) ? ' aria-current="page"' : ''}>${icon(pic)}<span>${name}</span></a>`).join('')}
      <button class="dice-toggle" data-do="tray" aria-expanded="${ui.tray}">${d20icon}<span>Dice</span></button></nav>
    <main class="dm-page dm-${ui.tab}"><h1 class="unseen">${{ play: 'Play', story: 'Story', fight: 'Fight', dungeon: 'Sketch', enemies: 'Enemies' }[ui.tab]}</h1>${{ play: startPage, story, fight, enemies, dungeon }[ui.tab]()}</main></div>`;

  const CARDS = { '@people': peopleCard, '@threads': threadsCard, '@notes': notesCard, '@ideas': ideasCard, '@scene': sceneCard, '@party': partyCard, '@own': ownCard };
  function card(id) {
    if (CARDS[id]) return CARDS[id]();
    const person = T().people.find((x) => x.id === id);
    if (person) return personCard(person);
    if (STORIES.has(id)) return storyCard(STORIES.get(id));
    const c = C.anyone(id);
    if (c) return fighterCard(c);
    const r = map()?.rooms.find((x) => x.id === id);
    if (r) return roomCard(r);
    const e = C.enemy(id);
    return e ? enemyCard(e) : '';
  }

  // ---------- Actions ----------

  const roomOf = (id) => map()?.rooms.find((r) => r.id === id);
  const shut = () => { ui.sheet = null; if ($('#sheet').open) $('#sheet').close(); };
  const go = (tab) => { shut(); location.hash = `#/dm/${tab}`; };
  const targets = (n, half) => T().party.map((p) => C.view(p)).filter((v) => v.hp > 0).flatMap((v) => [
    { text: `${v.name} −${n}`, run: () => run('hurt', v.id, n) },
    ...(half && n > 1 ? [{ text: `${v.name} −${Math.floor(n / 2)} (resisted)`, run: () => run('hurt', v.id, Math.floor(n / 2)) }] : [])]).slice(0, 16);

  function rollDamage(name, a, s, crit) {
    const r = D.roll(a.dmg, { crit });
    record({ label: `${name}: ${a.name}`, ...r, crit, note: a.save ? `Targets resist with ${SCORES[a.save]}, ${s.dc} or more, to take half. Who is hit?` : `${crit ? 'Critical! ' : ''}${r.total} ${a.type}. Who is hit?`, follow: targets(r.total, !!a.save) });
  }

  // Things that only change what is on screen. They are not part of undo.
  const views = {
    card(id) { openSheet('dm', id); },
    done() { shut(); render(); },
    help() { dialog('Running the game', HELP()); },
    mood(id) { dm.mood = dm.mood === id ? '' : id; render(); if (dm.mood) $('#stories').scrollIntoView({ block: 'nearest' }); },
    pad(how) { dm.pad = how; render(); },
    size(k) { dm.size = k; render(); },
    fresh() { dm.fresh = !dm.fresh; render(); },
    editing() { Object.assign(dm, { editing: !dm.editing, tool: 'look', start: null }); render(); },
    amount(id, n) { run(dm.pad, id, n); dm.pad = 'hurt'; shut(); },
    scenemap() {
      const x = T().story.scenes[T().story.at];
      if (T().maps.some((m) => m.id === x.map)) acts.map(x.map);
      else change(() => { acts.generate(x.theme); x.map = T().map; map().name = x.name; });
      go('dungeon');
    },
    tool(k) { Object.assign(dm, { tool: k, start: null }); render(); },
    stamp(k) { dm.stamp = k; render(); },
    players() { dm.players = !dm.players; dm.start = null; render(); },
    undo() { C.undo(); ui.last = null; refresh(); render(); },
    attack(id, i) {
      const c = C.anyone(id);
      if (!c) return;
      const s = C.statsOf(c);
      const a = s.attacks[+i];
      if (a.save) {
        if (a.dmg) rollDamage(c.name, a, s, false);
        else record({ label: `${c.name}: ${a.name}`, note: `The target rolls ${SCORES[a.save]}. Below ${s.dc}, they are ${a.type}.` });
        return;
      }
      const bad = c.conditions.some((x) => CONDITIONS[x].attack) ? -1 : 0;
      const good = c.conditions.some((x) => CONDITIONS[x].attackAdv) ? 1 : 0;
      check(`${c.name}: ${a.name}`, s.aim, good + bad, {
        note: (r) => {
          if (r.natural === 1) return 'Always misses.';
          const hit = T().party.map(C.view).filter((v) => v.hp > 0 && (r.natural === 20 || r.total >= v.ac)).map((v) => v.name);
          return r.natural === 20 ? 'Always hits, and the dice are doubled.' : T().party.length ? (hit.length ? `Hits ${hit.join(', ')}.` : 'Misses everyone.') : `Hits armor ${r.total} or lower.`;
        },
        follow: (r) => (a.dmg && r.natural !== 1 ? [{ text: r.natural === 20 ? 'Roll critical damage' : 'Roll damage', run: () => rollDamage(c.name, a, s, r.natural === 20) }] : []),
      });
    },
    resist(id, key) { const c = C.anyone(id); check(`${c.name} resists with ${SCORES[key]}`, C.statsOf(c).resists[key]); },
    finish() {
      const hard = C.difficulty();
      const worth = T().foes.filter((f) => f.hp <= 0).reduce((sum, f) => sum + xpFor(C.enemy(f.ref).danger, f.boss), 0);
      if (!T().foes.some((f) => f.hp < f.max) && !T().round) { run('end', 0); return; }
      const linked = T().party.map(C.view).filter((v) => v.sheet);
      dialog('The fight is over', `<p>${hard ? `${{ Easy: 'An easy', Fair: 'A fair', Hard: 'A hard', Deadly: 'A deadly' }[hard.name]} fight. The enemies who fell are worth <b>${worth} XP</b> to everyone.` : ''} ${linked.length ? `${esc(linked.map((v) => v.name).join(', '))} will get it straight away.` : ''} ${linked.length < T().party.length || !linked.length ? 'For players on their own phones, open Everyone in your game.' : ''}</p>
        <div class="chips">${[...new Set([0, 1, 2, 3, 4, 5, worth])].sort((a, b) => a - b).map((n) => btn(`end:${n}`, n ? `${n} XP` : 'No XP', n === worth ? 'primary' : '')).join('')}</div><div class="dialog-end"><button data-do="close">Keep fighting</button></div>`);
    },
    idea(key) {
      const x = { key, ...IDEAS[key][1](C.power().tier) };
      dm.ideas = [x, ...dm.ideas].slice(0, 8);
      render();
      $('#sheet').scrollTo(0, 0);
    },
    export() { download('classless-dungeon-master.json', { classlessTable: 1, ...T() }); },
    import() { $('#file').click(); },
    wipe() { dialog('Start over?', `<p>This clears your players, the fight, every map and your notes on this device. Characters are not touched.</p><div class="dialog-end"><button data-do="close">Keep</button>${btn('reallywipe', 'Clear it all', 'danger')}</div>`); },
    delmap() { dialog('Delete this map?', `<p>${esc(map().name)} and its rooms will be gone. You can still undo it.</p><div class="dialog-end"><button data-do="close">Keep</button>${btn('reallydelmap', 'Delete', 'danger')}</div>`); },
  };

  // Things that change the game. Every one can be undone.
  const acts = {
    add(id, n, boss) { C.addFoes(id, +n, !!boss); dm.query = ''; shut(); },
    surprise(how) { for (const [id, n] of M.encounter(C.power().power * C.TARGETS[how], null)) C.addFoes(id, n); },
    begin() { C.startFight(); },
    turn(step) { C.nextTurn(+step); ui.last = null; refresh(); },
    hurt(id, n) { const c = C.anyone(id); if (c) C.hurt(c, +n); },
    mend(id, n) { const c = C.anyone(id); if (c) C.mend(c, +n); },
    condition(id, name) { C.toggleCondition(C.anyone(id), name); },
    drop(id) { C.dropFoe(id); shut(); },
    sweep() { for (const f of T().foes.filter((x) => x.hp === 0)) C.dropFoe(f.id); },
    end(xp) { C.awardXp(+xp); C.endFight(); $('#dialog').close(); ui.last = null; refresh(); if (T().story) go('story'); },
    xp(n) { C.awardXp(+n); $('#dialog').close(); },
    tell(id) { C.tell(STORIES.get(id), MOODS.find((m) => m.stories.some((x) => x.id === id))); dm.mood = ''; shut(); scrollTo(0, 0); },
    ownstory() { C.tell({ title: 'My story', people: [], scenes: [{ name: 'The beginning', read: '', secret: '', choices: [], fight: '', theme: '' }], next: '' }, { hue: 45 }); openSheet('dm', '@scene'); },
    scene(i) { T().story.at = Math.min(T().story.scenes.length - 1, Math.max(0, +i)); ui.open.delete('dm-secret'); scrollTo(0, 0); },
    choose(i) { const x = T().story.scenes[T().story.at]; x.chosen = x.chosen === +i ? null : +i; },
    scenefight() { const x = T().story.scenes[T().story.at]; for (const [e, n, boss] of C.sized(x.fight)) C.addFoes(e, n, boss); if (!T().round) C.startFight(); go('fight'); },
    addscene() { const s = T().story; s.scenes.splice(s.at + 1, 0, C.blankScene()); s.at += 1; },
    cutscene() { const s = T().story; s.scenes.splice(s.at, 1); s.at = Math.min(s.at, s.scenes.length - 1); shut(); },
    dropstory() { T().story = null; shut(); },
    endstory() {
      C.finishStory();
      const linked = T().party.map(C.view).filter((v) => v.sheet);
      dialog('The end, for now', `<p>What happened is in your notes, and there is a new loose end to follow. ${linked.length ? `How much XP do ${esc(linked.map((v) => v.name).join(', '))} get?` : 'About 5 XP each feels right. Give it in your game, under Everyone.'}</p>${linked.length ? `<div class="chips">${[0, 3, 5, 8].map((n) => btn(`xp:${n}`, n ? `${n} XP` : 'No XP', n === 5 ? 'primary' : 'calm')).join('')}</div>` : '<div class="dialog-end"><button class="primary" data-do="close">Done</button></div>'}`);
    },
    someone() { const x = IDEAS.names[1](); const p = { id: C.freshId(), name: x.title, text: x.text }; T().people.unshift(p); },
    forget(id) { T().people = T().people.filter((p) => p.id !== id); ui.sheet = ['dm', '@people']; },
    tie(id) { const x = T().threads.find((y) => y.id === id); x.done = !x.done; },
    cut(id) { T().threads = T().threads.filter((y) => y.id !== id); },
    grow(id) {
      const x = T().threads.find((y) => y.id === id);
      const villain = IDEAS.villain[1](), place = IDEAS.place[1](), twist = IDEAS.twist[1]();
      if (T().story) C.finishStory(false);
      C.tell({ title: 'What comes next', people: [], next: '', scenes: [
        { name: 'It begins again', read: x.text, secret: `${villain.title}. ${villain.text}` }, { name: 'The way there', read: IDEAS.road[1]().text, secret: '', fight: 'fair bandit wolf' },
        { name: place.title, read: place.text, secret: twist.text, theme: M.themeNames[Math.floor(Math.random() * M.themeNames.length)] }, { name: 'Face to face', read: '', secret: `${villain.title}. ${villain.text}`, fight: 'hard cultist village-witch' }] }, { hue: 45 });
      x.done = true;
      shut();
      if (ui.tab !== 'story') go('story');
    },
    join(id) { T().party.push({ id: C.freshId(), charId: id, name: store.characters.find((c) => c.id === id).name, ac: 10, max: 20, hp: 20, level: 1, init: null, conditions: [] }); },
    leave(id) { const t = T(); if (t.turn === id) C.nextTurn(); t.party = t.party.filter((p) => p.id !== id); shut(); },
    disown(id) { const t = T(); t.own = t.own.filter((o) => o.id !== id); t.foes = t.foes.filter((f) => f.ref !== id); if (!C.anyone(t.turn)) t.turn = null; if (dm.kind === 'Yours' && !t.own.length) dm.kind = ''; shut(); },
    generate(theme) { const m = M.generate({ theme, size: dm.size, ...C.power() }); T().maps.push(m); T().map = m.id; Object.assign(dm, { tool: 'look', players: false, editing: false, fresh: false }); scrollTo(0, 0); },
    blank() { const m = M.emptyMap('My dungeon'); T().maps.push(m); T().map = m.id; Object.assign(dm, { tool: 'room', players: false, editing: true, fresh: false }); scrollTo(0, 0); },
    map(id) { T().map = id; Object.assign(dm, { players: false, editing: false, fresh: false }); },
    reallydelmap() { const t = T(); t.maps = t.maps.filter((m) => m.id !== t.map); t.map = t.maps[0]?.id || null; dm.editing = false; $('#dialog').close(); },
    bringin(data) { C.replaceTable(data); },
    reallywipe() { C.replaceTable({}); dm.ideas = []; $('#dialog').close(); },
    seen(id) { const r = roomOf(id); r.seen = !r.seen; },
    refill(id) { M.fillRoom(map(), roomOf(id), C.power()); },
    fillall() { for (const r of map().rooms) if (!r.text && !r.foes.length) M.fillRoom(map(), r, C.power()); },
    unfoe(id, i) { const r = roomOf(id); r.foes.splice(+i, 1); M.markRoom(map(), r); },
    roomtrap(id) { const r = roomOf(id); const t = M.trap(C.power().tier); r.trap = `${t.name}. ${t.text}`; M.markRoom(map(), r); },
    roomloot(id) { const r = roomOf(id); r.loot = M.loot(C.power().tier); M.markRoom(map(), r); },
    fillin(id) { const r = roomOf(id); M.erase(map(), M.box(r.y * M.SIZE + r.x, (r.y + r.h - 1) * M.SIZE + r.x + r.w - 1).cells); map().rooms = map().rooms.filter((x) => x !== r); shut(); },
    ambush(id) { const r = roomOf(id); r.seen = true; for (const [e, n] of r.foes) C.addFoes(e, n); if (!T().round) C.startFight(); go('fight'); },
    keep(i) { const x = dm.ideas[+i]; x.kept = true; if (x.key === 'names') { T().people.unshift({ id: C.freshId(), name: x.title, text: x.text }); return; } T().notes = `${T().notes.trimEnd()}${T().notes.trim() ? '\n\n' : ''}${x.title}: ${x.text}`.slice(0, 50000); },
    stroke(tool, cells) {
      const m = map();
      if (tool === 'room') M.addRoom(m, M.box(cells[0], cells.at(-1)));
      else if (tool === 'hall') M.paint(m, cells, M.FLOOR);
      else if (tool === 'water') M.paint(m, cells, M.WATER);
      else if (tool === 'erase') M.erase(m, cells);
      else if (m.cells[cells[0]] !== M.ROCK) {
        const i = cells[0];
        if (m.marks[i] === dm.stamp) delete m.marks[i];
        else { if (dm.stamp === 'party') for (const k of Object.keys(m.marks)) if (m.marks[k] === 'party') delete m.marks[k]; m.marks[i] = dm.stamp; }
      }
    },
  };

  function change(fn) {
    const before = C.snapshot();
    fn();
    C.saveTable();
    C.remember(before);
    render();
  }
  function run(name, ...args) {
    if (views[name]) views[name](...args);
    else if (acts[name]) {
      change(() => acts[name](...args));
      if (name === 'turn' || name === 'begin') $('#now')?.scrollIntoView({ block: 'nearest' });
    }
  }

  const whole = (v, lo, hi, dflt) => { const n = Math.trunc(+v); return v === '' || v === null || !Number.isFinite(n) ? dflt : Math.min(hi, Math.max(lo, n)); };
  const forms = {
    thread(_, data) { change(() => T().threads.unshift({ id: C.freshId(), text: data.get('text').trim().slice(0, 400), done: false })); $('[data-form="dm:thread"] input')?.focus(); },
    member(_, data) { change(() => { if (T().party.length < 12) { const max = whole(data.get('max'), 1, 9999, 20); T().party.push({ id: C.freshId(), charId: null, name: data.get('name').trim() || 'Player', ac: whole(data.get('ac'), 1, 40, 10), max, hp: max, level: +data.get('level'), init: null, conditions: [] }); } }); $('[data-form="dm:member"] [name=name]')?.focus(); },
    edit(id, data) { const c = C.anyone(id); change(() => { const max = whole(data.get('max'), 1, 9999, c.max); Object.assign(c, { name: data.get('name').trim() || c.name, ac: whole(data.get('ac'), 1, 40, c.ac), hp: Math.min(max, c.hp === c.max ? max : c.hp), max, level: +data.get('level') }); }); },
    own(_, data) {
      const danger = +data.get('danger');
      const typed = data.get('dmg').replace(/\s/g, '').toLowerCase().replace(/^d/, '1d');
      const attack = `${data.get('attack').replace(/[^\p{L}\p{N}' -]/gu, '').trim() || 'Attack'} ${typed || DEFAULT_DAMAGE[danger]} damage`;
      try { if (!D.parse(typed || '1d6')) throw new Error('dice'); parseAttack(attack); } catch { record({ label: 'Those dice do not work', note: 'Write damage like 1d8+2.' }); return; }
      const base = typical(danger);
      const o = { id: `own-${C.freshId()}`, name: data.get('name').trim() || 'Something new', danger, hp: whole(data.get('hp'), 1, 9999, base.hp), ac: whole(data.get('ac'), 1, 30, base.ac), attacks: [attack], text: data.get('text').trim() };
      dm.kind = 'Yours';
      dm.query = '';
      change(() => T().own.push(o));
      openSheet('dm', o.id);
    },
  };

  function input([name, id, key], el) {
    if (name === 'query') { dm.query = el.value; render(); return; }
    if (name === 'init') { const c = C.anyone(id); c.init = whole(el.value, -20, 99, null); }
    if (name === 'foename') { const c = C.anyone(id); if (c) c.name = el.value.trim() || c.name; }
    if (name === 'person') { const p = T().people.find((x) => x.id === id); if (p) p[key] = key === 'name' ? el.value.trim() || 'Somebody' : el.value; }
    const s = T().story;
    if (name === 'storytitle' && s) s.title = el.value.trim() || 'My story';
    if (name === 'scenetext' && s) s.scenes[s.at][id] = id === 'name' ? el.value.trim() || 'Scene' : el.value;
    if (name === 'choice' && s) { const x = s.scenes[s.at]; while (x.choices.length <= +id) x.choices.push(['', '']); x.choices[+id][+key] = el.value; }
    if (name === 'notes') T().notes = el.value;
    if (name === 'mapname') map().name = el.value.trim() || 'Dungeon';
    if (name === 'room') { const r = roomOf(id); if (r) r[key] = key === 'name' ? el.value.trim() || 'Room' : el.value; }
    C.saveTable();
  }
  function changed([name, id], el) {
    if (name === 'kind') { dm.kind = el.value; render(); }
    if (name === 'map') run('map', el.value);
    if (name === 'roomfoe' && el.value) change(() => { const r = roomOf(id); const had = r.foes.find((f) => f[0] === el.value); if (had) had[1] = Math.min(20, had[1] + 1); else r.foes.push([el.value, 1]); M.markRoom(map(), r); });
  }

  // ---------- Drawing on the map ----------

  let drag = null;
  const cellAt = (event) => {
    const box = $('#map').getBoundingClientRect();
    const to = (v, size) => Math.min(M.SIZE - 1, Math.max(0, Math.floor((v / size) * M.SIZE)));
    return to(event.clientY - box.top, box.height) * M.SIZE + to(event.clientX - box.left, box.width);
  };
  const ghost = () => {
    const cells = drag ? (dm.tool === 'room' ? M.box(drag[0], drag.at(-1)).cells : drag) : dm.start !== null && dm.cursor !== null ? M.box(dm.start, dm.cursor).cells : [];
    const cursor = document.activeElement?.id === 'map' && dm.cursor !== null && !drag ? spot(dm.cursor) : null;
    $('#ghost').innerHTML = `<path class="m-ghost${dm.tool === 'erase' ? ' cut' : ''}" d="${cells.map((i) => { const [x, y] = spot(i); return `M${x} ${y}h${S}v${S}h-${S}z`; }).join('')}"/>${cursor ? `<rect class="m-cursor" x="${cursor[0]}" y="${cursor[1]}" width="${S}" height="${S}"/>` : ''}`;
  };
  const look = (i) => { const r = M.roomAt(map(), i); if (r && (!dm.players || r.seen)) openSheet('dm', r.id); };
  // A straight line of cells, so a fast finger does not leave gaps.
  const line = (a, b) => {
    const [x1, y1, x2, y2] = [a % M.SIZE, Math.floor(a / M.SIZE), b % M.SIZE, Math.floor(b / M.SIZE)];
    const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
    return Array.from({ length: n }, (_, k) => Math.round(y1 + ((y2 - y1) * (k + 1)) / n) * M.SIZE + Math.round(x1 + ((x2 - x1) * (k + 1)) / n));
  };
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest?.('#map') || dm.players || !dm.editing || dm.tool === 'look' || event.button) return;
    event.preventDefault();
    drag = [cellAt(event)];
    dm.cursor = null;
    ghost();
  });
  document.addEventListener('pointermove', (event) => {
    if (!drag || !$('#map')) return;
    const i = cellAt(event);
    if (i === drag.at(-1)) return;
    if (dm.tool === 'room') drag = [drag[0], i];
    else if (dm.tool !== 'stamp') for (const c of line(drag.at(-1), i)) { if (drag.includes(c)) drag.splice(drag.indexOf(c), 1); drag.push(c); }
    ghost();
  });
  document.addEventListener('pointerup', () => { if (!drag) return; const cells = drag; drag = null; if ($('#map')) run('stroke', dm.tool, cells); });
  document.addEventListener('pointercancel', () => { drag = null; if ($('#ghost')) ghost(); });
  document.addEventListener('click', (event) => { if (event.target.closest?.('#map') && (dm.players || !dm.editing || dm.tool === 'look')) look(cellAt(event)); });
  document.addEventListener('keydown', (event) => {
    if (document.activeElement?.id !== 'map') return;
    const step = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    dm.cursor ??= 0;
    if (step) {
      event.preventDefault();
      const x = Math.min(M.SIZE - 1, Math.max(0, (dm.cursor % M.SIZE) + step[0])), y = Math.min(M.SIZE - 1, Math.max(0, Math.floor(dm.cursor / M.SIZE) + step[1]));
      dm.cursor = y * M.SIZE + x;
      ghost();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (dm.players || !dm.editing || dm.tool === 'look') { look(dm.cursor); return; }
      if (dm.tool === 'room' && dm.start === null) { dm.start = dm.cursor; ghost(); return; }
      const cells = dm.tool === 'room' ? [dm.start, dm.cursor] : [dm.cursor];
      dm.start = null;
      run('stroke', dm.tool, cells);
      $('#map').focus({ preventScroll: true });
      ghost();
    }
  });

  return {
    sketches: () => T().maps.map((m) => ({ id: m.id, name: m.name, place: m.theme })),
    openSketch(id) { T().map = id; Object.assign(dm, { players: false, editing: false, fresh: false }); C.saveTable(); location.hash = '#/dm/dungeon'; },
    page, card, run, input, changed, form: (name, id, data, how) => forms[name]?.(id, data, how), key: () => `${store.key}.dm` };
}
