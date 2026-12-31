// The dungeon master's pages. app.js owns the dice, dialogs and page frame and
// hands over what these pages need.
import { store } from './store.js';
import { icon, addIcons } from './icons.js';
import pictures from './dmicons.js';
import * as D from './dice.js';
import { CONDITIONS } from './rules.js';
import { DANGER, DEFAULT_DAMAGE, KINDS, parseAttack, typical } from './bestiary.js';
import { RACES } from './sigil.js';
import { IDEAS } from './ideas.js';
import * as M from './dungeon.js';
import * as C from './campaign.js';

addIcons(pictures);

export const DM_TABS = [['fight', 'Fight', 't.fight'], ['enemies', 'Enemies', 't.enemies'], ['dungeon', 'Dungeon', 't.dungeon'], ['ideas', 'Ideas', 't.ideas'], ['notes', 'Notes', 't.notes']];
const SCORES = { Str: 'Strength', Dex: 'Dexterity', Con: 'Constitution', Int: 'Intelligence', Wis: 'Wisdom', Cha: 'Charisma' };

export function dungeonMaster({ $, esc, signed, ui, record, check, dialog, openSheet, render, download, refresh }) {
  const dm = { query: '', kind: '', place: '', tool: 'look', stamp: 'door', theme: 'crypt', size: 'medium', players: false, ideas: [], cursor: null, start: null };
  const T = C.getTable;
  const map = () => T().maps.find((m) => m.id === T().map);
  const btn = (act, text, cls = '', extra = '') => `<button${cls ? ` class="${cls}"` : ''} data-do="dm:${act}"${extra}>${text}</button>`;
  const fold = (id, title, body, open = ui.open.has(id)) => `<details class="panel" data-fold="${id}"${open ? ' open' : ''}><summary><h2>${title}</h2></summary>${body}</details>`;

  const beast = (id) => icon(id.startsWith('own-') ? 't.own' : `e.${id}`);
  const face = (v) => icon(RACES.includes(v.sheet?.ancestry) ? `r.${v.sheet.ancestry}` : 't.person');

  // ---------- Fight ----------

  const attackText = (a, s) => `${a.name} ${a.save ? '' : signed(s.aim)}`.trim();
  const attacks = (id, s) => s.attacks.map((a, i) => btn(`attack:${id}:${i}`, `${attackText(a, s)}${a.dmg ? ` <small>${a.dmg}</small>` : ''}`, 'strike')).join('');

  function fighter(c) {
    const v = C.view(c);
    const now = T().turn === c.id;
    const down = v.hp === 0;
    const pct = Math.round((v.hp / v.max) * 100);
    const health = down ? (v.foe ? 'Defeated' : 'Down') : `${v.hp}<small>/${v.max}${v.temp ? ` +${v.temp}` : ''}</small>`;
    return `<li class="fighter${now ? ' now' : ''}${down ? ' down' : ''}${v.foe ? '' : ' player'}" style="--hue:${v.hue}"${now ? ' id="now" aria-current="true"' : ''}>
      <button class="who-is" data-do="dm:card:${c.id}">${v.foe ? beast(v.stats.id) : face(v)}<span><strong>${esc(v.name)}</strong><small>${now ? 'Taking a turn' : `Armor ${v.ac}`}</small></span></button>
      <label class="init"><span>Turn</span><input type="number" inputmode="numeric" value="${c.init ?? ''}" placeholder="–" data-input="dm:init:${c.id}" data-keep="init-${c.id}" aria-label="Turn order for ${esc(v.name)}" /></label>
      <button class="bar life${pct <= 25 ? ' low' : pct <= 50 ? ' half' : ''}" data-do="dm:card:${c.id}" style="--fill:${pct}%" aria-label="${esc(v.name)}: ${v.hp} of ${v.max} health"><b>${health}</b></button>
      <span class="taps" role="group" aria-label="Change health">${[10, 5, 1].map((n) => btn(`hurt:${c.id}:${n}`, `−${n}`, 'harm', ` aria-label="${esc(v.name)} loses ${n}"`)).join('')}${btn(`mend:${c.id}:5`, '+5', '', ` aria-label="${esc(v.name)} heals 5"`)}</span>
      ${v.conditions.length ? `<span class="marks">${v.conditions.map((x) => btn(`condition:${c.id}:${x}`, `${x} ✕`, 'mark', ` aria-label="Remove ${x}"`)).join('')}</span>` : ''}
      ${now && v.foe ? `<div class="turn"><p>${esc(v.stats.text)}</p><div class="row wrap">${attacks(c.id, v.stats)}</div></div>` : ''}
    </li>`;
  }

  const matches = (q, max = 200) => C.allEnemies().filter((e) => (!dm.kind || e.kind === dm.kind || ui.tab === 'fight') && `${e.name} ${e.kind}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, max);

  function finder() {
    const q = dm.query.trim();
    const found = q ? matches(q, 8) : [];
    return `<div class="finder"><label class="find">Add an enemy<input type="search" data-input="dm:query" data-keep="dm-query" value="${esc(dm.query)}" placeholder="Goblin, wolf, dragon…" autocomplete="off" /></label>
      ${q ? `<div class="chips">${found.map((e) => `<button class="begun" style="--hue:${e.hue}" data-do="dm:add:${e.id}:1">${beast(e.id)}${esc(e.name)}</button>`).join('') || '<p class="muted">Nothing by that name. You can make your own on the Enemies page.</p>'}</div>` : ''}
      <div class="roll-fight"><label>Or roll up a fight<select data-change="dm:place">${['', ...KINDS.map((k) => k.name)].map((k) => `<option value="${k}"${dm.place === k ? ' selected' : ''}>${k || 'With anything'}</option>`).join('')}</select></label>
      <div class="row wrap">${btn('surprise:easy', 'Easy')}${btn('surprise:fair', 'Fair')}${btn('surprise:hard', 'Hard')}</div></div></div>`;
  }

  function partyPanel() {
    const t = T();
    const spare = store.characters.filter((c) => !t.party.some((p) => p.charId === c.id));
    return `${spare.length ? `<p>Tap a character from this device. Their real sheet is used, so health stays the same in both places.</p><div class="chips">${spare.map((c) => btn(`join:${c.id}`, `+ ${esc(c.name)}`)).join('')}</div>` : ''}
      <form class="item-form" data-form="dm:member"><p>${spare.length ? 'Or add' : 'Add'} someone playing on their own phone or on paper.</p>
        <div class="pair"><label>Name<input name="name" maxlength="60" required autocomplete="off" /></label><label>Armor<input name="ac" type="number" inputmode="numeric" min="1" max="40" value="10" /></label><label>Full health<input name="max" type="number" inputmode="numeric" min="1" max="9999" value="20" /></label></div>
        ${levelSelect(1)}<button class="primary">Add player</button></form>
      ${t.party.length ? `<div class="chips">${t.party.map((p) => btn(`card:${p.id}`, esc(C.view(p).name))).join('')}</div>` : ''}`;
  }
  const levelSelect = (level) => `<label>How strong are they?<select name="level">${C.LEVELS.map((l, i) => `<option value="${i + 1}"${level === i + 1 ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;

  function fight() {
    const t = T();
    const hard = C.difficulty();
    const beaten = t.foes.length > 0 && t.foes.every((f) => f.hp === 0);
    const all = C.order();
    const turn = C.anyone(t.turn);
    const bar = !t.foes.length ? '' : `<div class="fight-bar">
        <p>${t.round ? `<b>Round ${t.round}</b> ${turn ? `${esc(C.view(turn).name)}’s turn` : ''}` : `<b>${t.foes.length === 1 ? '1 enemy' : `${t.foes.length} enemies`}</b>`}${hard ? ` <span class="rate r${hard.at}">${hard.name}${C.power().guess ? ' for four new players' : ''}</span>` : ''}</p>
        <div class="row">${beaten ? btn('finish', 'Finish the fight', 'primary large') : t.round ? `${btn('turn:-1', '‹', '', ' aria-label="Previous turn"')}${btn('turn:1', 'Next turn', 'primary large')}` : btn('begin', 'Start the fight', 'primary large')}${btn('undo', 'Undo', '', C.canUndo() ? '' : ' disabled')}</div></div>`;
    return `${bar}
      ${all.length ? `<ol class="fighters">${all.map(fighter).join('')}</ol>` : ''}
      <div class="fight-side"><section class="panel"><h2>${t.foes.length ? 'More enemies' : 'What do they meet?'}</h2>${finder()}</section>
      ${fold('dm-party', t.party.length ? `Players (${t.party.length})` : 'Who is playing?', partyPanel(), ui.open.has('dm-party') || !t.party.length)}</div>
      ${t.foes.length ? `<div class="row wrap">${beaten ? '' : btn('finish', 'End the fight')}${t.foes.some((f) => f.hp === 0) && !beaten ? btn('sweep', 'Clear the defeated') : ''}</div>` : C.canUndo() ? `<div class="row wrap">${btn('undo', 'Undo')}</div>` : ''}`;
  }

  // ---------- Enemies ----------

  const enemyTile = (e) => `<li class="with-add"><button class="tile" style="--hue:${e.hue}" data-do="dm:card:${e.id}">${beast(e.id)}<strong>${esc(e.name)}</strong><small>Danger ${e.danger}</small></button><button class="quick-add" data-do="dm:add:${e.id}:1" aria-label="Add ${esc(e.name)} to the fight">+ Add</button></li>`;

  function enemies() {
    const own = T().own.length > 0;
    const list = matches(dm.query).sort((a, b) => a.danger - b.danger);
    const n = T().foes.length;
    return `<div class="finder"><label class="find">Find an enemy<input type="search" data-input="dm:query" data-keep="dm-query" value="${esc(dm.query)}" placeholder="Name or kind" autocomplete="off" /></label>
      <div class="chips" role="group" aria-label="Kind">${['', ...(own ? ['Yours'] : []), ...KINDS.map((k) => k.name)].map((k) => btn(`kind:${k}`, k || 'All', 'chip', ` aria-pressed="${dm.kind === k}"`)).join('')}</div></div>
      <p>Tap an enemy to see it, or Add to put it in the fight.${n ? ` <a href="#/dm/fight">${n === 1 ? '1 enemy' : `${n} enemies`} waiting</a>` : ''}</p>
      ${fold('dm-own', 'Make your own enemy', `<form class="item-form" data-form="dm:own">
        <label>Name<input name="name" maxlength="40" required autocomplete="off" /></label>
        <label>How dangerous? Health and armor follow from this<select name="danger">${DANGER.slice(1).map((d, i) => `<option value="${i + 1}">${i + 1}, ${d.toLowerCase()}</option>`).join('')}</select></label>
        <div class="pair"><label>Attack name<input name="attack" maxlength="30" placeholder="Bite" autocomplete="off" /></label><label>Damage dice<input name="dmg" maxlength="12" placeholder="1d8+2" autocomplete="off" autocapitalize="off" /></label></div>
        <div class="pair"><label>Health <small>optional</small><input name="hp" type="number" inputmode="numeric" min="1" max="9999" /></label><label>Armor <small>optional</small><input name="ac" type="number" inputmode="numeric" min="1" max="30" /></label></div>
        <label>What makes it special?<input name="text" maxlength="300" autocomplete="off" /></label>
        <button class="primary">Make it</button></form>`)}
      <ul class="tiles">${list.map(enemyTile).join('')}</ul>${list.length ? '' : '<p class="muted">Nothing matches.</p>'}`;
  }

  const big = (label, value) => `<div class="stat"><span>${label}</span><b>${value}</b></div>`;
  const resist = (who, s) => `<h3>Resisting your players</h3><div class="chips">${Object.entries(s.resists).map(([k, n]) => btn(`resist:${who}:${k}`, `${SCORES[k].slice(0, 3)} ${signed(n)}`, 'chip', ` aria-label="Resist with ${SCORES[k]}"`)).join('')}</div>`;
  const special = (s) => `<p>${esc(s.text)}</p>${s.moves ? `<p class="muted">It ${s.moves}.</p>` : ''}`;

  function enemyCard(e) {
    return `<div style="--hue:${e.hue}"><div class="sheet-head">${beast(e.id)}<div><h2 id="sheet-title" tabindex="-1" autofocus>${esc(e.name)}</h2><small>${e.kind}. Danger ${e.danger}, ${DANGER[e.danger].toLowerCase()}</small></div></div>
      <div class="trio">${big('Health', e.hp)}${big('Armor', e.ac)}${big('Speed', `${e.speed} ft`)}</div>${special(e)}
      <ul class="facts">${e.attacks.map((a) => `<li><b>${esc(a.name)}</b> ${a.save ? `Targets resist with ${SCORES[a.save]}, ${e.dc} or more.` : `${signed(e.aim)} to hit${a.far ? ' from far away' : ''}.`} ${a.dmg ? `${a.dmg} ${a.type}` : `Otherwise ${a.type}`}</li>`).join('')}</ul></div>
      <div class="chips">${[1, 2, 3, 5].map((n) => btn(`add:${e.id}:${n}`, `Add ${n}`, n === 1 ? 'primary' : '')).join('')}${btn(`add:${e.id}:1:boss`, 'Add as a boss')}</div>
      <p class="muted">A boss has double health and hits more often.</p>
      ${e.id.startsWith('own-') ? btn(`disown:${e.id}`, 'Delete this enemy', 'danger') : ''}`;
  }

  function fighterCard(c) {
    const v = C.view(c);
    return `<div style="--hue:${v.hue}"><div class="sheet-head">${v.foe ? beast(v.stats.id) : face(v)}<div><h2 id="sheet-title" tabindex="-1" autofocus>${esc(v.name)}</h2><small>Armor ${v.ac}. ${v.hp} of ${v.max} health${v.temp ? `, ${v.temp} temporary` : ''}</small></div></div></div>
      <form class="amount" data-form="dm:health:${c.id}"><input name="amount" type="number" inputmode="numeric" min="1" max="9999" placeholder="0" aria-label="Amount" /><button name="act" value="hurt" class="danger">Hurt</button><button name="act" value="half">Hurt half</button><button name="act" value="mend">Heal</button></form>
      ${v.foe ? `${special(v.stats)}<div class="row wrap" style="--hue:${v.hue}">${attacks(c.id, v.stats)}</div>${resist(c.id, v.stats)}` : ''}
      <h3>Conditions</h3><div class="chips">${Object.entries(CONDITIONS).map(([k, x]) => btn(`condition:${c.id}:${k}`, k, 'chip', ` aria-pressed="${v.conditions.includes(k)}" title="${x.text}"`)).join('')}</div>
      ${v.conditions.map((k) => `<p class="muted"><b>${k}.</b> ${CONDITIONS[k].text}</p>`).join('')}
      ${v.foe ? `<form class="amount" data-form="dm:rename:${c.id}"><input class="roomy" name="name" maxlength="60" value="${esc(c.name)}" aria-label="Name" /><button>Rename</button></form>${btn(`drop:${c.id}`, 'Remove from the fight', 'danger')}`
        : `${v.sheet ? `<a class="button" href="#/c/${v.sheet.id}/play">Open their sheet</a>` : `<form class="item-form" data-form="dm:edit:${c.id}"><h3>Change</h3><div class="pair"><label>Name<input name="name" maxlength="60" value="${esc(c.name)}" required /></label><label>Armor<input name="ac" type="number" min="1" max="40" value="${c.ac}" /></label><label>Full health<input name="max" type="number" min="1" max="9999" value="${c.max}" /></label></div>${levelSelect(c.level)}<button>Save</button></form>`}${btn(`leave:${c.id}`, 'Remove player', 'danger')}`}`;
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
    return `<svg id="map" class="map tool-${dm.players ? 'look' : dm.tool}" viewBox="0 0 ${size} ${size}" tabindex="0" role="application" aria-label="Dungeon map. Use the arrow keys and Enter, or the list of rooms below.">
      <defs><pattern id="grid" width="${S}" height="${S}" patternUnits="userSpaceOnUse"><path class="m-grid" d="M${S} 0V${S}H0"/></pattern></defs>
      <rect class="m-rock" width="${size}" height="${size}"/><rect width="${size}" height="${size}" fill="url(#grid)" opacity="0.35"/>
      <path class="m-floor" d="${floor}"/><path fill="url(#grid)" d="${floor}"/><path class="m-water" d="${water}"/>
      <path class="m-wall" d="${walls}"/>${marks}${labels}<g id="ghost"></g></svg>`;
  }

  const roomFoes = (r) => r.foes.map(([id, n]) => (C.enemy(id) ? `${n > 1 ? `${n} × ` : ''}${C.enemy(id).name}` : '')).filter(Boolean).join(', ');

  function dungeon() {
    const t = T();
    const m = map();
    const maker = `<div class="pair"><label>What kind of place?<select data-change="dm:theme">${Object.entries(M.THEMES).map(([k, x]) => `<option value="${k}"${dm.theme === k ? ' selected' : ''}>${x.name}</option>`).join('')}</select></label>
      <label>How big?<select data-change="dm:size">${Object.entries(M.SIZES).map(([k, [name, n]]) => `<option value="${k}"${dm.size === k ? ' selected' : ''}>${name}, about ${n} rooms</option>`).join('')}</select></label></div>
      <p class="muted">Enemies, traps and treasure are matched to ${C.power().guess ? 'four new players until you add yours on the Fight page' : 'your players'}.</p>
      <div class="row wrap">${btn('generate', 'Roll up a dungeon', 'primary large')}${btn('blank', 'Start with a blank map')}</div>`;
    if (!m) return `<section class="panel"><h2>Build a dungeon</h2>${maker}</section>`;
    return `${t.maps.length > 1 ? `<div class="chips" role="group" aria-label="Maps">${t.maps.map((x) => btn(`map:${x.id}`, esc(x.name), 'chip', ` aria-pressed="${x === m}"`)).join('')}</div>` : ''}
      <div class="builder"><div class="board">
        ${dm.players ? '' : `<div class="tools" role="group" aria-label="Tools">${TOOLS.map(([k, name]) => btn(`tool:${k}`, `${icon(TOOL_PIC[k])}<span>${name}</span>`, 'tool', ` aria-pressed="${dm.tool === k}"`)).join('')}</div>
        ${dm.tool === 'stamp' ? `<div class="chips" role="group" aria-label="What to add">${Object.entries(M.MARKS).map(([k, name]) => btn(`stamp:${k}`, name, 'chip', ` aria-pressed="${dm.stamp === k}"`)).join('')}</div>` : ''}`}
        <p class="muted">${dm.players ? 'Players see explored rooms only. Traps, enemies, treasure and secret doors stay hidden. Tap a room to open it.' : HINTS[dm.tool]}</p>
        ${drawMap(m)}
        <div class="row wrap">${btn('players', dm.players ? 'Back to your view' : 'Show the players', dm.players ? 'primary' : '')}${btn('undo', 'Undo', '', C.canUndo() ? '' : ' disabled')}</div>
      </div>
      ${dm.players ? '' : `<section class="panel"><label>Name of this place<input maxlength="60" value="${esc(m.name)}" data-input="dm:mapname" data-keep="mapname" /></label>
        ${m.rooms.length ? `<ol class="rooms">${m.rooms.map((r, n) => `<li><button class="${r.seen ? 'seen' : ''}" data-do="dm:card:${r.id}"><b>${n + 1}</b><span><strong>${esc(r.name)}</strong><small>${esc([roomFoes(r), r.trap && 'Trap', r.loot && 'Treasure', r.seen && 'Explored'].filter(Boolean).join('. ') || 'Quiet')}</small></span></button></li>`).join('')}</ol>` : '<p>Pick Room above and drag on the map to dig your first one.</p>'}
        <div class="row wrap">${m.rooms.some((r) => !r.text && !r.foes.length) ? btn('fillall', 'Fill the empty rooms for me') : ''}${btn('delmap', 'Delete this map', 'danger')}</div></section>`}</div>
      ${dm.players ? '' : fold('dm-new', 'Another dungeon', maker)}`;
  }

  function roomCard(r) {
    const n = map().rooms.indexOf(r) + 1;
    const field = (key, label, rows, max) => `<label>${label}<textarea rows="${rows}" maxlength="${max}" data-input="dm:room:${r.id}:${key}">${esc(r[key])}</textarea></label>`;
    if (dm.players) return `<h2 id="sheet-title" tabindex="-1" autofocus>${esc(r.name)}</h2><p>${esc(r.text)}</p>`;
    return `<h2 id="sheet-title" tabindex="-1" autofocus>${n}. ${esc(r.name)}</h2>
      <div class="row wrap">${btn(`seen:${r.id}`, r.seen ? 'Explored ✓' : 'Mark as explored', r.seen ? '' : 'primary')}${btn(`refill:${r.id}`, 'Roll something new')}</div>
      <label>Name<input maxlength="60" value="${esc(r.name)}" data-input="dm:room:${r.id}:name" /></label>
      ${field('text', 'Read this aloud', 3, 2000)}
      <h3>Enemies</h3>${r.foes.length ? `<ul class="chips">${r.foes.map(([id, k], i) => `<li>${btn(`unfoe:${r.id}:${i}`, `${k} × ${esc(C.enemy(id)?.name || 'Gone')} ✕`, 'chip', ' aria-label="Remove"')}</li>`).join('')}</ul>${btn(`ambush:${r.id}`, 'Start this fight', 'primary large')}` : '<p class="muted">Nobody here.</p>'}
      <label>Add an enemy<select data-change="dm:roomfoe:${r.id}"><option value="">Choose…</option>${C.allEnemies().map((e) => `<option value="${e.id}">${esc(e.name)} (${e.danger})</option>`).join('')}</select></label>
      ${field('trap', 'Trap', 2, 400)}${field('loot', 'Treasure', 2, 400)}
      <div class="row wrap">${btn(`roomtrap:${r.id}`, 'Roll a trap')}${btn(`roomloot:${r.id}`, 'Roll treasure')}${btn(`fillin:${r.id}`, 'Remove this room', 'danger')}</div>`;
  }

  // ---------- Ideas and notes ----------

  const LADDER = [['Easy', 10], ['Tricky', 15], ['Hard', 20], ['Nearly impossible', 25]];
  function ideas() {
    return `<p>Somebody asked a question you did not plan for? Tap one.</p>
      <ul class="tiles">${Object.entries(IDEAS).map(([k, [name]], i) => `<li><button class="tile" style="--hue:${(i * 47 + 20) % 360}" data-do="dm:idea:${k}">${icon(`t.${k}`)}<strong>${name}</strong></button></li>`).join('')}</ul>
      <div id="ideas" class="idea-list">${dm.ideas.map((x, i) => `<article class="panel"><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p><div class="row wrap">${btn(`idea:${x.key}`, 'Another')}${x.kept ? '<span class="good">In your notes</span>' : btn(`keep:${i}`, 'Keep in notes')}</div></article>`).join('')}</div>
      <section class="panel"><h2>What number do they need?</h2><div class="trio four">${LADDER.map(([name, n]) => big(name, n)).join('')}</div><p class="muted">The player rolls a 20-sided die and adds their bonus. If they reach the number, it works.</p></section>
      ${fold('dm-how', 'First time running a game?', `<ol class="how">
        <li>${icon('t.place')}<p><b>Describe where they are.</b> Two sentences are enough. End with “What do you do?”</p></li>
        <li>${icon('cha')}<p><b>Say yes when you can.</b> Easy things just work. Ask for a roll only if failing would be interesting.</p></li>
        <li>${icon('t.fight')}<p><b>When a fight starts,</b> add enemies on the Fight page and press Start the fight. The app rolls the turn order. Tap an enemy’s attack, then tap who it hits.</p></li>
        <li>${icon('t.dungeon')}<p><b>Nothing prepared?</b> Roll up a dungeon. Open each room as they walk in and read it aloud.</p></li>
        <li>${icon('start')}<p><b>Give XP.</b> 1 for an easy fight or a clever idea, up to 4 for a deadly one. It is what lets players learn abilities.</p></li></ol>`)}
      ${fold('dm-cond', 'What conditions do', `<dl class="defs">${Object.entries(CONDITIONS).map(([k, x]) => `<div><dt>${k}</dt><dd>${x.text}</dd></div>`).join('')}</dl>`)}
      ${fold('dm-rules', 'How a fight works', `<ul class="facts"><li>Everyone acts in order, highest number first.</li><li>On a turn: move, and do one thing.</li><li>An attack hits if the roll is the target’s armor or more. A natural 20 always hits and doubles the dice. A natural 1 always misses.</li><li>To resist, the target rolls. If they reach the number, they usually take half.</li><li>A player at 0 health is down and rolls a death save each turn. Three successes and they are stable. Three failures and they die.</li><li>A short rest gives back half of health and magic. A long rest gives back everything.</li></ul>`)}`;
  }
  function notes() {
    return `<section class="panel"><h2>Your notes</h2><textarea rows="16" maxlength="50000" data-input="dm:notes" data-keep="dm-notes" aria-label="Your notes" placeholder="Names, secrets, promises, what happened last time…">${esc(T().notes)}</textarea></section>
      <section class="panel"><h2>Your game</h2><p>Your players, fights, maps and notes are saved on this device. Download a copy to keep it safe or move it to another device.</p>
      <div class="row wrap">${btn('export', 'Download')}${btn('import', 'Bring in a copy')}${btn('wipe', 'Start over', 'danger')}</div></section>`;
  }

  // ---------- Page and cards ----------

  const page = (topbar, d20icon) => `${topbar}<div class="character dm">
    <nav class="tabs" aria-label="Dungeon master pages">${DM_TABS.map(([key, name, pic]) => `<a href="#/dm/${key}"${key === ui.tab ? ' aria-current="page"' : ''}>${icon(pic)}<span>${name}</span></a>`).join('')}
      <button class="dice-toggle" data-do="tray" aria-expanded="${ui.tray}">${d20icon}<span>Dice</span></button></nav>
    <main class="dm-page dm-${ui.tab}"><h1 class="unseen">${DM_TABS.find(([k]) => k === ui.tab)[1]}</h1>${{ fight, enemies, dungeon, ideas, notes }[ui.tab]()}</main></div>`;

  function card(id) {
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
    kind(k) { dm.kind = k; render(); },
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
      const linked = T().party.map(C.view).filter((v) => v.sheet);
      dialog('The fight is over', `<p>${hard ? `It was ${hard.name.toLowerCase()}, so about <b>${hard.xp} XP</b> each is fair.` : ''} ${linked.length ? `${esc(linked.map((v) => v.name).join(', '))} will get it straight away.` : ''} ${linked.length < T().party.length || !linked.length ? 'Players on their own devices add it on their Grow page.' : ''}</p>
        <div class="chips">${[0, 1, 2, 3, 4, 5].map((n) => btn(`end:${n}`, n ? `${n} XP` : 'No XP', n === hard?.xp ? 'primary' : '')).join('')}</div><div class="dialog-end"><button data-do="close">Keep fighting</button></div>`);
    },
    idea(key) {
      const x = { key, ...IDEAS[key][1](C.power().tier) };
      dm.ideas = [x, ...dm.ideas].slice(0, 8);
      render();
      $('#ideas').scrollIntoView({ block: 'nearest' });
    },
    export() { download('classless-dungeon-master.json', { classlessTable: 1, ...T() }); },
    import() { $('#file').click(); },
    wipe() { dialog('Start over?', `<p>This clears your players, the fight, every map and your notes on this device. Characters are not touched.</p><div class="dialog-end"><button data-do="close">Keep</button>${btn('reallywipe', 'Clear it all', 'danger')}</div>`); },
    delmap() { dialog('Delete this map?', `<p>${esc(map().name)} and its rooms will be gone. You can still undo it.</p><div class="dialog-end"><button data-do="close">Keep</button>${btn('reallydelmap', 'Delete', 'danger')}</div>`); },
  };

  // Things that change the game. Every one can be undone.
  const acts = {
    add(id, n, boss) {
      const added = C.addFoes(id, +n, !!boss);
      if (!added.length) return;
      dm.query = ui.tab === 'fight' ? '' : dm.query;
      shut();
      if (ui.tab !== 'fight') record({ label: `Added ${added.length > 1 ? `${added.length} × ` : ''}${C.enemy(id).name}`, note: `${T().foes.length === 1 ? '1 enemy' : `${T().foes.length} enemies`} waiting on the Fight page.`, follow: [{ text: 'Go to the fight', run: () => { ui.last = null; go('fight'); } }] });
    },
    surprise(how) { for (const [id, n] of M.encounter(C.power().power * C.TARGETS[how], dm.place ? [dm.place] : null)) C.addFoes(id, n); },
    begin() { C.startFight(); },
    turn(step) { C.nextTurn(+step); ui.last = null; refresh(); },
    hurt(id, n) { const c = C.anyone(id); if (c) C.hurt(c, +n); },
    mend(id, n) { const c = C.anyone(id); if (c) C.mend(c, +n); },
    condition(id, name) { C.toggleCondition(C.anyone(id), name); },
    drop(id) { C.dropFoe(id); shut(); },
    sweep() { for (const f of T().foes.filter((x) => x.hp === 0)) C.dropFoe(f.id); },
    end(xp) { C.awardXp(+xp); C.endFight(); $('#dialog').close(); ui.last = null; refresh(); },
    join(id) { T().party.push({ id: C.freshId(), charId: id, name: store.characters.find((c) => c.id === id).name, ac: 10, max: 20, hp: 20, level: 1, init: null, conditions: [] }); },
    leave(id) { const t = T(); if (t.turn === id) C.nextTurn(); t.party = t.party.filter((p) => p.id !== id); shut(); },
    disown(id) { const t = T(); t.own = t.own.filter((o) => o.id !== id); t.foes = t.foes.filter((f) => f.ref !== id); if (!C.anyone(t.turn)) t.turn = null; if (dm.kind === 'Yours' && !t.own.length) dm.kind = ''; shut(); },
    generate() { const m = M.generate({ theme: dm.theme, size: dm.size, ...C.power() }); T().maps.push(m); T().map = m.id; ui.open.delete('dm-new'); Object.assign(dm, { tool: 'look', players: false }); scrollTo(0, 0); },
    blank() { const m = M.emptyMap('My dungeon'); m.theme = dm.theme; T().maps.push(m); T().map = m.id; ui.open.delete('dm-new'); Object.assign(dm, { tool: 'room', players: false }); scrollTo(0, 0); },
    map(id) { T().map = id; dm.players = false; },
    reallydelmap() { const t = T(); t.maps = t.maps.filter((m) => m.id !== t.map); t.map = t.maps[0]?.id || null; $('#dialog').close(); },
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
    keep(i) { const x = dm.ideas[+i]; x.kept = true; T().notes = `${T().notes.trimEnd()}${T().notes.trim() ? '\n\n' : ''}${x.title}: ${x.text}`.slice(0, 50000); },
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
    health(id, data, how) { const n = whole(data.get('amount'), 0, 9999, 0); const c = C.anyone(id); if (n && c) change(() => (how === 'mend' ? C.mend(c, n) : C.hurt(c, how === 'half' ? Math.floor(n / 2) : n))); },
    rename(id, data) { const c = C.anyone(id); change(() => { c.name = data.get('name').trim() || c.name; }); },
    member(_, data) { change(() => { if (T().party.length < 12) { const max = whole(data.get('max'), 1, 9999, 20); T().party.push({ id: C.freshId(), charId: null, name: data.get('name').trim() || 'Player', ac: whole(data.get('ac'), 1, 40, 10), max, hp: max, level: +data.get('level'), init: null, conditions: [] }); } }); ui.open.add('dm-party'); render(); $('[data-form="dm:member"] [name=name]')?.focus(); },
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
    if (name === 'notes') T().notes = el.value;
    if (name === 'mapname') map().name = el.value.trim() || 'Dungeon';
    if (name === 'room') { const r = roomOf(id); if (r) r[key] = key === 'name' ? el.value.trim() || 'Room' : el.value; }
    C.saveTable();
  }
  function changed([name, id], el) {
    if (['place', 'theme', 'size'].includes(name)) dm[name] = el.value;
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
    if (!event.target.closest?.('#map') || dm.players || dm.tool === 'look' || event.button) return;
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
  document.addEventListener('click', (event) => { if (event.target.closest?.('#map') && (dm.players || dm.tool === 'look')) look(cellAt(event)); });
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
      if (dm.players || dm.tool === 'look') { look(dm.cursor); return; }
      if (dm.tool === 'room' && dm.start === null) { dm.start = dm.cursor; ghost(); return; }
      const cells = dm.tool === 'room' ? [dm.start, dm.cursor] : [dm.cursor];
      dm.start = null;
      run('stroke', dm.tool, cells);
      $('#map').focus({ preventScroll: true });
      ghost();
    }
  });

  return { page, card, run, input, changed, form: (name, id, data, how) => forms[name]?.(id, data, how), key: () => `${store.key}.dm` };
}
