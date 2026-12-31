import { DISCIPLINES, ABILITIES, MASTERY_NEEDS } from './traits.js';
import { ROOT, NODES, trailTo } from './tree.js';
import * as R from './rules.js';
import * as D from './dice.js';
import { die } from './dieshape.js';
import { sigil, RACES } from './sigil.js';
import { icon } from './icons.js';
import { store, find, add, remove, restore, reread, touch, clean, cleanItem, newId } from './store.js';
import { dungeonMaster, DM_PAGES } from './dm.js';
import { gameTable } from './game.js';
import { worldMaps } from './worldmap.js';
import { net, readCode } from './net.js';
import { cloud, start as startCloud, signIn, signOut } from './cloud.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const TABS = [['play', 'Abilities', 'k.hurt'], ['sheet', 'Character', 'r.Human'], ['map', 'Map', 'g.map']];
// Parts of those pages that have an address of their own.
const PARTS = { traits: 'play', rolls: 'sheet', gear: 'sheet', story: 'sheet' };
const START_XP = 3;
const IDEAS = ['heal', 'fire', 'shield', 'hide', 'summon', 'beast', 'smite', 'song', 'trap', 'poison'];
const COMMON_ITEMS = [
  ['Dagger', { kind: 'weapon', die: 'd4' }], ['Club', { kind: 'weapon', die: 'd4' }], ['Shortsword', { kind: 'weapon', die: 'd6' }], ['Spear', { kind: 'weapon', die: 'd6' }],
  ['Longsword', { kind: 'weapon', die: 'd8' }], ['Halberd', { kind: 'weapon', die: 'd10' }], ['Greataxe', { kind: 'weapon', die: 'd12' }],
  ['Sling', { kind: 'weapon', die: 'd4', style: 'ranged' }], ['Shortbow', { kind: 'weapon', die: 'd6', style: 'ranged' }], ['Longbow', { kind: 'weapon', die: 'd8', style: 'ranged' }], ['Heavy crossbow', { kind: 'weapon', die: 'd10', style: 'ranged' }],
  ['Leather armor', { kind: 'armor', armor: 'light' }], ['Chain shirt', { kind: 'armor', armor: 'medium' }], ['Plate armor', { kind: 'armor', armor: 'heavy' }], ['Shield', { kind: 'shield' }],
  ['Rope, 50 ft', {}], ['Torch', { qty: 5 }], ['Rations', { qty: 5 }], ['Bedroll', {}], ['Healing potion (2d4+2)', {}],
];

const ui = { page: 'home', id: null, tab: 'play', trail: null, pick: null, query: '', open: new Set(), creating: false, sheet: null, group: '', tray: false, pool: '', mode: 0, last: null, itemKind: 'weapon' };
let log = [];
try { log = JSON.parse(localStorage.getItem('classless.log')) || []; } catch { /* a damaged log is not worth keeping */ }

const current = () => find(ui.id);

// ---------- Rolling ----------

function record({ label, total, detail, dice = [], natural, crit, note, keep = false, follow = [] }) {
  const who = ui.page === 'character' ? current()?.name || '' : '';
  ui.last = { label, total, detail, dice, natural, crit, note, keep, follow, who };
  if (total !== undefined) {
    log = [{ who, label, total, detail, natural, crit: !!crit }, ...log].slice(0, 40);
    try { localStorage.setItem('classless.log', JSON.stringify(log)); } catch { /* the log is only a convenience */ }
  }
  renderTray();
  renderResult();
  // Rolls stay until dismissed. Short notices get out of the way by themselves.
  const notice = ui.last;
  if (total === undefined && !ui.sheet && (keep || ui.page === 'dm')) setTimeout(() => { if (ui.last === notice) { ui.last = null; renderResult(); } }, follow.length ? 15000 : 6000);
}

// The dice tray's advantage switch applies to the next d20 only.
function check(label, mod, mode = 0, extra = {}) {
  const asked = ui.mode;
  ui.mode = 0;
  const r = D.d20(mod, Math.sign(mode + asked));
  record({ label, ...r, note: extra.note?.(r), follow: extra.follow?.(r) });
  return r;
}

const enough = (r) => (r.total >= 20 ? 'Enough for something hard (20).' : r.total >= 15 ? 'Enough for something tricky (15).' : r.total >= 10 ? 'Enough for something easy (10).' : 'Not enough for something easy (10).');
const task = { note: (r) => `${enough(r)} Your dungeon master has the last word.` };
const toHit = (r) => (r.natural === 20 ? 'Always hits, and the damage dice are doubled.' : r.natural === 1 ? 'Always misses.' : `Hits any enemy whose armor is ${r.total} or lower.`);

function rollDamage(label, dice, type, crit, bonus = 0) {
  const r = D.roll(dice, { crit, bonus });
  record({ label, ...r, crit, note: `${crit ? 'Critical! ' : ''}${r.total} ${type || 'damage'}` });
}

function rollHeal(ch, label, dice) {
  const r = D.roll(dice);
  record({ label, ...r, note: `Heals ${r.total}`, follow: [{ text: `Heal ${ch.name}`, run: () => { R.heal(ch, r.total); touch(ch); ui.last.follow = []; renderResult(); render(); } }] });
}

function attack(ch, i) {
  const a = R.derive(ch).attacks[i];
  if (!a) return;
  check(a.name, a.hit, a.mode, {
    note: toHit,
    follow: (r) => [{ text: r.natural === 20 ? 'Roll critical damage' : 'Roll damage', run: () => rollDamage(`${a.name} damage`, a.dice, 'damage', r.natural === 20, a.mod) }],
  });
}

function rollAbility(ch, a) {
  const d = R.derive(ch);
  const type = a.dmgType === 'bonus' ? 'to add' : a.dmgType === 'blocked' ? 'damage blocked' : `${a.dmgType} damage`;
  const dc = a.save ? `The target rolls ${SCORE_NAMES[a.save]} and needs ${R.abilityDC(d, a)} or more to resist` : '';
  if (a.atk) {
    check(a.name, d.attackMods[a.atk] + d.prof, d.attackMode, {
      note: toHit,
      follow: (r) => (a.dmg ? [{ text: r.natural === 20 ? 'Roll critical damage' : 'Roll damage', run: () => rollDamage(`${a.name} damage`, a.dmg, type, r.natural === 20) }] : []),
    });
  } else if (a.heal) rollHeal(ch, a.name, a.heal);
  else if (a.dmg) {
    const r = D.roll(a.dmg);
    record({ label: a.name, ...r, note: [`${r.total} ${type}`, dc].filter(Boolean).join('. ') });
  } else record({ label: a.name, note: dc || a.text });
}

const SCORE_NAMES = { Str: 'Strength', Dex: 'Dexterity', Con: 'Constitution', Int: 'Intelligence', Wis: 'Wisdom', Cha: 'Charisma' };
const rollable = (a) => a.atk || a.dmg || a.heal || a.save;
const isAction = (a) => rollable(a) || a.mp || a.uses;
const abilityCost = (ch, a) => [a.mp && `${a.mp} MP`, a.uses && `${R.usesLeft(ch, a)} of ${a.uses.max} left`].filter(Boolean).join(', ');
// The dice to pick up for a roll, drawn as the real thing.
const handful = (dice) => {
  const all = D.parse(dice).flatMap((t) => (t.sides ? Array.from({ length: t.count }, () => t.sides) : []));
  return `<div class="handful">${all.map((n) => die(n)).join('')}<b>${dice}</b></div>`;
};
const average = (dice) => D.parse(dice).reduce((sum, t) => sum + (t.sides ? (t.count * (t.sides + 1)) / 2 : t.flat), 0);
const facts = (a) => [
  a.mp && `Costs ${a.mp} MP each time`, a.uses && `${a.uses.max === 1 ? 'Once' : a.uses.max === 2 ? 'Twice' : `${a.uses.max} times`} per ${a.uses.per === 'day' ? 'long rest' : 'rest'}`,
  a.atk && 'Roll to hit', a.save && `Target can resist with ${SCORE_NAMES[a.save]}`,
  a.dmg && `Roll ${a.dmg}, about ${Math.round(average(a.dmg))} ${a.dmgType === 'bonus' ? 'extra' : a.dmgType === 'blocked' ? 'blocked' : `${a.dmgType} damage`}`,
  a.heal && `Heals ${a.heal}, about ${Math.round(average(a.heal))}`,
  a.bonus.ac && `Armor +${a.bonus.ac}`, a.bonus.hp && `Health +${a.bonus.hp}`, a.bonus.speed && `Speed +${a.bonus.speed} ft`, a.bonus.init && `Turn order +${a.bonus.init}`,
  a.unarmed && `Bare hands deal ${a.unarmed}`, ...a.adv.map((s) => `${s}: roll twice, keep the best`), ...a.expert.map((s) => `${s}: double skill bonus`),
].filter(Boolean);

// What a trait is for, at a glance.
const KINDS = { hurt: 'Hurts enemies', heal: 'Heals', guard: 'Protects', control: 'Controls enemies', use: 'Something you do', always: 'Always on' };
function kind(a) {
  if (a.heal) return 'heal';
  if (a.temp || a.bonus.ac || a.bonus.hp || a.train.length || a.dmgType === 'blocked' || /half damage|reduce (all |the )?damage|cannot be targeted|absorbs|misses?|soaks/i.test(a.text)) return 'guard';
  if ((a.dmg && a.dmgType !== 'bonus') || a.melee || a.ranged || a.unarmed) return 'hurt';
  if (a.save) return 'control';
  return isAction(a) ? 'use' : 'always';
}

// ---------- Pages ----------

const STATUS = {
  off: ['Saved', ''], 'signed-out': ['Sign in', 'call'], connecting: ['Connecting…', ''], synced: ['Saved online', 'good'],
  offline: ['Offline, saved here', 'warn'], expired: ['Sign in again', 'call'], error: ['Not saved online', 'warn'],
};

// The homepage has two sides: your characters, and the worlds you run.
const atHome = () => ui.page === 'home' || (ui.page === 'dm' && ui.tab === 'world');
const status = () => { const [label, tone] = store.saveFailed ? ['Not saved', 'warn'] : STATUS[cloud.status]; return [`<button class="status ${tone}" data-do="account">${label}</button>`, tone]; };

// Every other page only has the way back, unless something could not be saved.
function topbar() {
  const [button, tone] = status();
  return `<header class="topbar">${atHome() ? '<a class="wordmark" href="#/">Classless</a>' : `<a class="button quiet to-home" href="${ui.page === 'dm' ? '#/dm/world' : '#/'}">‹ Home</a>${tone === 'warn' ? button : ''}`}</header>`;
}
function footer() {
  const side = (to, pic, name, on) => `<a href="${to}"${on ? ' aria-current="page"' : ''}>${icon(pic)}<span>${name}</span></a>`;
  return `<footer class="foot"><nav class="sides" aria-label="Who are you?">${side('#/', 'r.Human', 'Player', ui.page !== 'dm')}${side('#/dm/world', 't.dm', 'Dungeon master', ui.page === 'dm')}</nav>
    <span class="foot-end"><button class="help" data-do="help">Help</button>${status()[0]}</span></footer>`;
}

// The sigil on the welcome page: a build that has wandered widely.
const HERO = ROOT.paths.flatMap((p, i) => p.abilities.slice(0, [14, 3, 8, 14, 1, 11, 5][i % 7]).map((a) => a.id));

// A small button on everything in a list that can be deleted.
const bin = (act, name) => `<button class="bin" data-do="${act}" aria-label="Delete ${esc(name)}">${icon('g.trash')}</button>`;

function home() {
  const list = [...store.characters].sort((a, b) => b.updatedAt - a.updatedAt);
  const cards = list.map((ch) => {
    const d = R.derive(ch);
    const top = DISCIPLINES.filter((x) => d.counts[x.key]).sort((a, b) => d.counts[b.key] - d.counts[a.key]).slice(0, 3);
    return `<li><a class="person" href="#/c/${ch.id}/play" style="--hue:${top[0]?.hue ?? 130}">
      ${sigil(ch)}
      <span class="person-text">
        <strong class="person-name">${esc(ch.name)}</strong>
        <span>${esc([ch.ancestry, ch.origin].filter(Boolean).join(', '))}</span>
        <span class="tags">${top.map((x) => `<span class="tag" style="--hue:${x.hue}">${icon(x.key)}${x.name}</span>`).join('') || '<span class="muted">Has not learned anything yet</span>'}</span>
        ${ch.xp ? `<span><b>${ch.xp} XP</b> to spend</span>` : ''}
      </span></a>${bin(`delete:${ch.id}`, ch.name)}</li>`;
  }).join('');
  if (list.length && !ui.creating) {
    return `${topbar()}<main class="home"><h1>Your characters</h1>
      <div class="row wrap">${game.running() ? `<button class="primary" data-do="game:continue:${game.running().id}">Back to running ${esc(game.running().name)}</button>` : ''}${game.playing() ? '<a class="button primary" href="#/play">Back to the game</a>' : game.seat() ? '<button class="primary" data-do="game:rejoin">Back to your last game</button><a class="button calm" href="#/join/">Join another</a>' : '<a class="button primary" href="#/join/">Join a game</a>'}</div><ul class="people">${cards}
      <li><button class="person add" data-do="create">${icon('start')}<strong>New character</strong></button></li></ul>
      <button class="quiet" data-do="import">Import a character file</button></main>`;
  }
  const race = (r) => `<label class="race${r === 'custom' ? ' custom' : ''}"><input type="radio" name="race" value="${r}"${r === 'Human' ? ' checked' : ''} />${icon(`r.${r}`)}<span>${r === 'custom' ? 'Type your own' : r}</span></label>`;
  return `${topbar()}<main class="home making">
    <h1 class="hidden-title">New character</h1>
    <div class="hero">${sigil({ owned: HERO, ancestry: 'Elf' })}</div>
    ${game.running() ? `<button class="primary" data-do="game:continue:${game.running().id}">Back to running ${esc(game.running().name)}</button>` : ''}${list.length ? '<button class="quiet" data-do="create">Back to your characters</button>' : ''}
    <form class="panel new" data-form="create">
      <label class="big">What is your character called?<input name="name" maxlength="60" required autocomplete="off" /></label>
      <fieldset class="races"><legend>What race are they?</legend><div class="race-grid">${RACES.slice(0, 15).map(race).join('')}</div>
        <details class="more-races"><summary>${RACES.length - 15} more races</summary><div class="race-grid">${RACES.slice(15).map(race).join('')}</div></details>
        <div class="race-grid">${race('custom')}</div>
        <label class="own-race">Name your race<input name="ownRace" maxlength="60" placeholder="Mushroom folk, half-dragon, moth person…" autocomplete="off" /></label>
        <p class="muted">Race is about looks and story. Any race can learn anything.</p></fieldset>
      <label class="big">What did they do before this? <small>You can skip this</small><input name="origin" maxlength="80" placeholder="Fisher, runaway, sailor…" autocomplete="off" /></label>
      <button class="primary large">Create character</button>
    </form>
    ${list.length ? '' : '<button class="quiet" data-do="import">Import a character file</button>'}
  </main>`;
}

function character(ch) {
  const d = R.derive(ch);
  const lead = DISCIPLINES.filter((x) => d.counts[x.key]).sort((a, b) => d.counts[b.key] - d.counts[a.key])[0];
  const pct = (n, max) => (max ? Math.round((n / max) * 100) : 0);
  return `${topbar()}<div class="character">
    <header class="who" style="--hue:${lead?.hue ?? 130}">
      ${sigil(ch, ui.tab === 'play' && ui.trail?.length ? NODES.get(ui.trail.at(-1)).paths : null)}
      <div class="who-text">
        <h1>${esc(ch.name)}</h1>
        <p>${esc([ch.ancestry, ch.origin].filter(Boolean).join(', '))}</p>
        <div class="bars">
          <button class="bar hp" data-do="health" aria-label="Health ${ch.hp} of ${d.maxHp}. Change health or rest" style="--fill:${pct(ch.hp, d.maxHp)}%"><span>Health</span><b>${ch.hp}<small>/${d.maxHp}${ch.temp ? ` +${ch.temp}` : ''}</small></b></button>
          <button class="bar mp" data-do="health" aria-label="Magic ${ch.mp} of ${d.maxMp}. Change magic or rest" style="--fill:${pct(ch.mp, d.maxMp)}%"><span>Magic</span><b>${ch.mp}<small>/${d.maxMp}</small></b></button>
          <button class="bar xp${ch.xp ? ' some' : ''}" data-do="xp"><span>XP</span><b>${ch.xp}</b></button>
        </div>
      </div>
    </header>
    <nav class="tabs" aria-label="Character pages">
      ${TABS.map(([key, name, pic]) => `<a href="#/c/${ch.id}/${key}"${key === ui.tab ? ' aria-current="page"' : ''}>${icon(pic)}<span>${name}</span></a>`).join('')}
      <button class="dice-toggle" data-do="tray" aria-expanded="${ui.tray}">${d20icon}<span>Dice</span></button>
    </nav>
    ${ch.resting ? `<div class="resting"><p><b>Resting.</b> You can trade abilities back for XP until you set off.</p><button data-do="wake">Set off</button></div>` : ''}
    <main class="tab-${ui.tab}">${{ play: abilities, sheet, map: whereabouts }[ui.tab](ch, d)}</main>
  </div>`;
}

const d20icon = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 1.8 21 7v10l-9 5.2L3 17V7zM12 6.6 7.2 15h9.6zM12 1.8v4.8M3 7l9-.4L21 7M3 7l4.2 8L3 17M21 7l-4.2 8 4.2 2M7.2 15l4.8 7.2 4.8-7.2"/></svg>';

const modeMark = (m) => (m ? `<i class="${m > 0 ? 'adv' : 'dis'}">${m > 0 ? 'best of 2' : 'worst of 2'}</i>` : '');

// Everything a character can do, as tiles that open a card. Weapons sit beside
// learned abilities because at the table they are the same thing: an option.
const GROUPS = [['fight', 'Fight', ['hurt', 'control']], ['help', 'Heal and protect', ['heal', 'guard']], ['do', 'Everything else', ['use']], ['always', 'Always on', []]];
const groupOf = (a) => (isAction(a) ? GROUPS.find((g) => g[2].includes(kind(a)))?.[0] || 'do' : 'always');

// What you can do, and right below it, what you could learn next.
const abilities = (ch, d) => `<div class="tab-play">${play(ch, d)}</div><section class="tab-traits" id="traits" aria-label="Learn something new"><h2 class="part-title">Learn something new</h2>${traits(ch, d)}</section>`;
const sheet = (ch, d) => `<div class="chips jump" role="group" aria-label="Jump to">${[['rolls', 'Rolls', 'k.roll'], ['gear', 'Gear', 'cra'], ['story', 'Story', 'int']].map(([k, n, p]) => `<button class="chip with-icon" data-do="part:${k}">${icon(p)}${n}</button>`).join('')}</div>
  <section class="tab-rolls" id="rolls" aria-label="Rolls">${rolls(ch, d)}</section><h2 class="part-title" id="gear">Gear</h2><section class="tab-gear" aria-label="Gear">${gear(ch, d)}</section><h2 class="part-title" id="story">Story</h2><section class="tab-story" aria-label="Story">${story(ch, d)}</section>`;
// Only seen when there is no game to go back to.
const whereabouts = (ch) => `<section class="center-stage"><h2 class="prompt">${esc(ch.name)} is not in a game yet</h2><p class="muted">Once you are playing, this button takes you straight to the dungeon or the world map, wherever your party is.</p>
  <div class="row wrap"><a class="button primary large" href="#/join/">Join a friend’s game</a><button class="calm" data-do="game:alone:${ch.id}">Explore a dungeon on your own</button></div></section>`;

function play(ch, d) {
  const tiles = Object.fromEntries(GROUPS.map(([key]) => [key, []]));
  d.attacks.forEach((a, i) => tiles.fight.push(`<li><button class="tile" style="--hue:190" data-do="open:attack:${i}">${icon(a.style === 'unarmed' ? 'wpn.unarmed' : a.style === 'ranged' ? 'wpn.ranged' : 'wpn.melee')}<strong>${esc(a.name)}</strong><small>${a.dice} damage</small></button></li>`));
  for (const a of d.owned) {
    const g = groupOf(a);
    const ready = g === 'always' || R.canUse(ch, a);
    const note = g === 'always' ? '' : ready ? abilityCost(ch, a) || 'Any time' : ch.mp < (a.mp || 0) ? `Needs ${a.mp} MP` : 'Rest to reuse';
    tiles[g].push(`<li><button class="tile${ready ? '' : ' spent'}" style="--hue:${a.path.hue}" data-do="open:ability:${a.id}">${icon(a.path.id)}<strong>${a.name}</strong>${note ? `<small>${note}</small>` : ''}</button></li>`);
  }
  const shown = GROUPS.filter(([key]) => tiles[key].length);
  const filter = d.owned.length > 9 && shown.length > 1;
  const only = filter && shown.some(([key]) => key === ui.group) ? ui.group : '';
  const more = `<li><button class="tile more" data-do="part:traits">${icon('start')}<strong>${d.owned.length ? 'Learn more' : 'Learn your first ability'}</strong><small>${ch.xp} XP to spend</small></button></li>`;
  return `${ch.hp === 0 ? `<section class="panel">${dying(ch)}</section>` : ''}
  ${filter ? `<div class="chips" role="group" aria-label="Show">${[['', 'All'], ...shown].map(([key, name]) => `<button class="chip" data-do="group:${key}" aria-pressed="${only === key}">${name}</button>`).join('')}</div>` : ''}
  ${shown.filter(([key]) => !only || key === only).map(([key, name], i) => `<section class="group"><h2>${name}</h2><ul class="tiles">${tiles[key].join('')}${!i && !only ? more : ''}</ul></section>`).join('')}`;
}

function dying(ch) {
  const pips = (n, tone) => [0, 1, 2].map((i) => `<span class="pip ${i < n ? tone : ''}"></span>`).join('');
  return `<div class="death">
      <p>${ch.death.fail >= 3 ? `<b>${esc(ch.name)} has died.</b> Healing will bring them back if your table allows it.` : ch.death.pass >= 3 ? '<b>Stable.</b> Unconscious, but no longer dying.' : '<b>Dying.</b> Roll a death save each turn. 10 or more is a success.'}</p>
      <p class="pips" aria-label="${plural(ch.death.pass, 'success').replace('sss', 'sses')}, ${plural(ch.death.fail, 'failure')}"><span>Successes</span>${pips(ch.death.pass, 'good')}<span>Failures</span>${pips(ch.death.fail, 'bad')}</p>
      ${ch.death.fail < 3 && ch.death.pass < 3 ? '<button class="primary" data-do="death">Roll death save</button>' : ''}
    </div>`;
}

function healthCard(ch, d) {
  return `<h2 id="sheet-title" tabindex="-1" autofocus>Health and rest</h2>
    <p>${ch.hp} of ${d.maxHp} health${ch.temp ? `, and ${ch.temp} temporary` : ''}. ${ch.mp} of ${d.maxMp} MP.</p>
    <form class="amount" data-form="hp">
      <input name="amount" type="number" inputmode="numeric" min="1" max="999" value="1" aria-label="Amount" />
      <button name="act" value="damage">Damage</button><button name="act" value="heal">Heal</button><button name="act" value="temp">Temp HP</button>
    </form>
    ${ch.hp === 0 ? dying(ch) : ''}
    <div class="row"><span>Magic points (MP)</span><span class="stepper"><button data-do="mp:-1" aria-label="Spend 1 MP"${ch.mp <= 0 ? ' disabled' : ''}>−</button><b>${ch.mp}</b><button data-do="mp:1" aria-label="Recover 1 MP"${ch.mp >= d.maxMp ? ' disabled' : ''}>+</button></span></div>
    <div class="row wrap"><button data-do="rest:short">Short rest</button><button data-do="rest:long">Long rest</button></div>
    <p class="muted">A short rest restores half your HP and MP. A long rest restores everything.</p>`;
}

function attackCard(ch, d, i) {
  const a = d.attacks[i];
  if (!a) return '';
  return `<div class="sheet-head" style="--hue:190">${icon(a.style === 'unarmed' ? 'wpn.unarmed' : a.style === 'ranged' ? 'wpn.ranged' : 'wpn.melee')}<div><h2 id="sheet-title" tabindex="-1" autofocus>${esc(a.name)}</h2><small>Attack</small></div></div>
    <p>Roll to see if you hit. If you do, roll the damage.</p>
    <ul class="facts" style="--hue:190"><li>${signed(a.hit)} to hit ${modeMark(a.mode)}</li><li>${a.dice}${a.mod ? ` ${signed(a.mod)}` : ''} damage</li>${a.untrained ? '<li>You are not trained with this weapon yet</li>' : ''}</ul>
    ${handful(a.dice)}
    <button class="primary large" data-do="attack:${i}">Attack</button>`;
}

function abilityCard(ch, d, a) {
  if (!ch.owned.includes(a.id)) return '';
  const left = a.uses ? R.usesLeft(ch, a) : 0;
  const can = R.canUse(ch, a);
  const stock = [a.mp && `<span>Costs <b>${a.mp} MP</b>. You have ${ch.mp}.</span>`,
    a.uses && `<span class="uses">${Array.from({ length: a.uses.max }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('')} ${left ? `${left} of ${a.uses.max} left` : `Comes back after a ${a.uses.per === 'day' ? 'long ' : ''}rest`}</span>`].filter(Boolean).join('');
  return `<div style="--hue:${a.path.hue}">
    <div class="sheet-head">${icon(a.path.id)}<div><h2 id="sheet-title" tabindex="-1" autofocus>${a.name}</h2><small>${a.path.name}. ${KINDS[isAction(a) ? kind(a) : 'always']}</small></div></div>
    <p>${a.text}</p>
    <ul class="facts">${facts(a).filter((f) => !/^Costs|per (long )?rest$/.test(f)).map((f) => `<li>${f}</li>`).join('')}</ul>
    ${a.dmg || a.heal ? handful(a.dmg || a.heal) : ''}
    ${stock ? `<div class="stock">${stock}</div>` : ''}</div>
    ${isAction(a) ? `<div class="row wrap"><button class="primary large" data-do="use:${a.id}"${can ? '' : ' disabled'}>${can ? 'Use it' : ch.mp < (a.mp || 0) ? 'Not enough MP' : 'Used up'}</button>
      ${rollable(a) && (a.mp || a.uses) ? `<button class="quiet" data-do="reroll:${a.id}">Roll again for free</button>` : ''}</div>
      ${rollable(a) && (a.mp || a.uses) ? '<p class="muted">Roll again for free when it lasts more than one turn.</p>' : ''}` : '<p class="muted">You never need to turn this on.</p>'}`;
}

// The card that slides up over the page. It redraws with the page, and dice
// rolled while it is open land inside it.
function renderSheet() {
  const box = $('#sheet');
  const ch = ui.page === 'character' ? current() : null;
  const [type, id] = ui.sheet || [];
  const d = ch && ui.sheet ? R.derive(ch) : null;
  const body = type === 'dm' && ui.page === 'dm' ? dm.card(id) : !d ? '' : type === 'health' ? healthCard(ch, d) : type === 'attack' ? attackCard(ch, d, +id) : abilityCard(ch, d, ABILITIES.get(id));
  if (!body) { ui.sheet = null; if (box.open) box.close(); return; }
  const focus = box.contains(document.activeElement) ? document.activeElement : null;
  const act = focus?.dataset.do;
  const by = focus?.name && focus.value ? `[name="${focus.name}"][value="${focus.value}"]` : null;
  box.innerHTML = `<button class="quiet close" data-do="shut" aria-label="Close">✕</button>${body}<div class="sheet-result" role="status" aria-live="polite"></div>`;
  if (!box.open) box.showModal();
  else ((act && [...box.querySelectorAll('[data-do]')].find((e) => e.dataset.do === act && !e.disabled)) || (by && box.querySelector(`button${by}`)) || $('#sheet-title')).focus({ preventScroll: true });
}

function openSheet(...sheet) {
  ui.last = null;
  renderResult();
  ui.sheet = sheet;
  renderSheet();
}

function rolls(ch, d) {
  const stat = (label, value, hint, act) => (act ? `<button class="stat" data-do="${act}"><span>${label}</span><b>${value}</b><small>${hint}</small></button>` : `<div class="stat"><span>${label}</span><b>${value}</b><small>${hint}</small></div>`);
  const fold = (id, title, body) => `<details class="panel ${id}" data-fold="${id}"${ui.open.has(id) ? ' open' : ''}><summary><h2>${title}</h2></summary>${body}</details>`;
  return `
  <section class="stats" aria-label="Combat numbers">
    ${stat('Armor', d.ac, 'What enemies must roll to hit you')}${stat('Speed', `${d.speed} ft`, 'How far you move each turn')}${stat('Turn order', signed(d.init), 'Tap when a fight starts', 'init')}${stat('Skill bonus', signed(d.prof), 'Already added where you are trained')}${stat('Notice', d.passive, 'What you spot without rolling')}
  </section>
  ${d.untrained.length ? `<p class="notice">You are not trained with your ${d.untrained.join(' or ')}, so you roll twice and keep the worst on attacks, Strength and Dexterity.</p>` : ''}
  <section class="panel scores">
    <h2>What do you want to try?</h2><p>Say what you do, then tap the closest match to roll for it.</p>
    <div class="score-grid">${DISCIPLINES.map((x) => `<button class="score" style="--hue:${x.hue}" data-do="score:${x.key}">${icon(x.key)}<span>${x.name}</span><b>${signed(d.mods[x.key])}</b></button>`).join('')}</div>
    <p class="muted">The number is added to your roll. It goes up by 1 for every two abilities you learn there.</p>
  </section>
  <div class="col">
  ${fold('saves', 'Resisting danger', `<p>When something happens to you, like a trap, a spell or poison, your dungeon master tells you which of these to roll.</p>
    <div class="chips">${d.saves.map((s) => `<button class="chip${s.trained ? ' trained' : ''}" data-do="save:${s.key}">${s.name} <b>${signed(s.mod)}</b>${modeMark(s.mode)}</button>`).join('')}</div>
    <p class="muted">Learn 4 abilities under one of these and you get better at resisting with it.</p>
  `)}
  ${fold('conditions', 'Conditions', `<p>Tap one when your dungeon master says it affects you. Your rolls change to match.</p>
    <div class="chips">${Object.keys(R.CONDITIONS).map((c) => `<button class="chip" aria-pressed="${ch.conditions.includes(c)}" data-do="condition:${c}">${c}</button>`).join('')}</div>
    ${ch.conditions.length ? `<ul class="passives">${ch.conditions.map((c) => `<li><strong>${c}</strong> ${R.CONDITIONS[c].text}</li>`).join('')}</ul>` : ''}
  `)}
  ${fold('skills', 'Skills', `<p>More exact than the big nine. Use one when it fits what you are doing.</p>
    <ul class="skill-list">${d.skills.map((s) => `<li><button class="${s.trained ? 'trained' : ''}" data-do="skill:${s.name}"><span>${s.name} ${modeMark(s.mode)}${s.expert ? '<i class="adv">double bonus</i>' : ''}</span><b>${signed(s.mod)}</b></button></li>`).join('')}</ul>
    <p class="muted">Most paths train a skill with their first ability. Trained skills are bold.</p>
  `)}
  </div>`;
}

const xpForm = () => `<form class="amount" data-form="xp">
  <input name="amount" type="number" inputmode="numeric" min="1" max="999" value="1" aria-label="XP amount" />
  <button name="act" value="add">Add XP</button><button name="act" value="take">Remove XP</button>
</form>`;

const matches = (a, words) => {
  const hay = `${a.name} ${a.text} ${a.path.name} ${a.path.branches.map((b) => b.label).join(' ')} ${a.path.disc.name} ${a.dmgType || ''} ${a.heal ? 'heal' : ''}`.toLowerCase();
  return words.every((w) => hay.includes(w));
};

function traits(ch, d) {
  const goal = ABILITIES.get(ch.goal);
  const steps = goal ? R.route(ch, goal) : [];
  const need = steps.reduce((sum, a) => sum + a.cost, 0);
  const started = [...new Set(d.owned.map((a) => a.path))];
  return `
  ${goal ? `<section class="panel goal" style="--hue:${goal.path.hue}"><h2>Your goal: ${goal.name}</h2>
    <ol class="steps">${steps.map((a, i) => `<li class="${i ? '' : 'next'}">${a.name}<small>${a.cost} XP</small></li>`).join('')}</ol>
    <p>${ch.xp >= need ? 'You can afford every step now.' : `${need - ch.xp} more XP to get there.`}</p>
    <div class="row wrap"><button class="primary" data-do="learn:${steps[0].id}"${ch.xp < steps[0].cost ? ' disabled' : ''}>Learn ${steps[0].name}</button><button class="quiet" data-do="show:${goal.id}">Show me</button><button class="quiet" data-do="cleargoal">Clear goal</button></div></section>` : ''}
  <section class="grow" aria-label="Choose an ability">${ui.query.trim() ? results(ch) : tree(ch)}</section>
  <section class="aside">
    <div class="panel"><h2>Add XP</h2><p>Your dungeon master hands out XP as you play. Add it here.</p>${xpForm()}
      ${d.nextRank ? `<p class="muted">Spend ${d.nextRank[0] - d.spent} more XP and your skill bonus rises to +${d.nextRank[1]}.</p>` : ''}</div>
    <div class="panel"><label class="search">Know what you want?<input type="search" data-input="query" data-keep="query" value="${esc(ui.query)}" placeholder="Search, like “heal”" autocomplete="off" /></label>
      <div class="chips ideas">${IDEAS.map((w) => `<button class="chip" data-do="idea:${w}" aria-pressed="${ui.query === w}">${w}</button>`).join('')}</div></div>
    ${started.length ? `<div class="panel"><h2>Keep growing</h2><div class="chips">${started.map((p) => `<button class="chip begun" style="--hue:${p.hue}" data-do="go:${p.id}">${icon(p.id)}${p.name} <small>${p.abilities.filter((a) => ch.owned.includes(a.id)).length}/${p.abilities.length}</small></button>`).join('')}</div></div>` : ''}
  </section>`;
}

function results(ch) {
  const words = ui.query.toLowerCase().trim().split(/\s+/);
  // Abilities that are about the word come before ones that only mention it.
  const rank = (a) => (words.some((w) => a.name.toLowerCase().includes(w) || kind(a) === w || a.dmgType === w) ? 0 : 1) + a.step / 10;
  const hits = [...ABILITIES.values()].filter((a) => matches(a, words)).sort((a, b) => rank(a) - rank(b));
  const back = '<button class="quiet" data-do="clearquery">Back to the tree</button>';
  if (!hits.length) return `<h2>Nothing matches “${esc(ui.query)}”</h2><p>Try one simple word, such as “fire” or “hide”.</p>${back}`;
  return `<div class="row"><h2>${plural(hits.length, 'ability').replace('abilitys', 'abilities')}</h2>${back}</div>
    <ul class="hits">${hits.map((a) => `<li><button style="--hue:${a.path.hue}" data-do="show:${a.id}">${icon(`k.${kind(a)}`)}<span><strong>${a.name}</strong><small>${a.path.disc.name}, ${a.path.name}${ch.owned.includes(a.id) ? ' (learned)' : ''}</small><span>${a.text}</span></span></button></li>`).join('')}</ul>`;
}

// Curves from one choice down to the three it opens. from and chosen are 0 to 2.
function limbs(from, hues, chosen = -1) {
  const x = [50, 150, 250];
  const start = x[from];
  const order = [0, 1, 2].sort((a, b) => (a === chosen) - (b === chosen));
  return `<svg class="limbs" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">${order.map((i) => `<path class="${i === chosen ? 'on' : ''}" style="--hue:${hues[i]}" d="M${start} 0C${start} 24 ${x[i]} 14 ${x[i]} 40"/>`).join('')}</svg>`;
}

// New choices spring out once, not on every redraw.
let shape = '';
const sprouting = (now) => { const grew = now !== shape; shape = now; return grew ? ' sprouting' : ''; };

const PROMPTS = { start: 'When there is trouble, what do you rely on?', body: 'What is your body good at?', wits: 'What is your mind good at?', power: 'What do you use?' };

// One button opens three choices, and each of those opens three more, until a
// choice is a path of abilities.
function tree(ch) {
  const begun = ui.trail !== null;
  const learned = (n) => n.paths.reduce((sum, p) => sum + p.abilities.filter((a) => ch.owned.includes(a.id)).length, 0);
  let html = `<button class="seed" data-do="seed" aria-expanded="${begun}">${icon('start')}<span><strong>${ch.owned.length ? 'Grow' : 'Learn something'}</strong><small>${ch.xp ? `${ch.xp} XP to spend` : 'Look around for free'}</small></span></button>`;
  if (!begun) return `${html}<p class="muted center">Tap to begin. Every choice opens three more, and you can always go back.</p>`;
  let node = ROOT;
  let from = 1;
  for (let depth = 0; node.children; depth++) {
    const chosen = node.children.findIndex((c) => c.id === ui.trail[depth]);
    const latest = chosen < 0;
    const parent = node;
    html += `${limbs(from, node.children.map((c) => c.hue), chosen)}
      ${latest ? `<h2 class="prompt" id="newest">${PROMPTS[parent.id] || `${parent.name}: which one?`}</h2>` : ''}
      <div class="three${latest ? ` latest${sprouting(parent.id)}` : ''}" role="group" aria-label="${parent.name}">${node.children.map((c, i) => {
        const n = learned(c);
        return `<button class="choice" style="--hue:${c.hue};--i:${i}" data-do="choose:${depth}:${c.id}" aria-pressed="${i === chosen}">${icon(c.id)}<strong>${c.name}</strong>${latest ? `<small>${c.hint}</small>` : ''}${n ? `<b class="count" aria-label="${n} learned">${n}</b>` : ''}</button>`;
      }).join('')}</div>`;
    if (latest) return html;
    from = chosen;
    node = node.children[chosen];
  }
  return html + pathTree(ch, node.path, from);
}

function pathTree(ch, p, from) {
  const has = (a) => ch.owned.includes(a.id);
  const root = p.abilities[0];
  const mastery = p.abilities.at(-1);
  const picked = p.abilities.find((a) => a.id === ui.pick) || p.abilities.find((a) => R.canLearn(ch, a) && a.cost <= ch.xp) || p.abilities.find((a) => R.canLearn(ch, a)) || root;
  const hue = p.hue;
  const firsts = p.branches.map((b) => p.abilities[b.first]);
  const open = p.branches.findIndex((b) => [b.first, ...b.rest].includes(picked.step));
  const svg = (paths, cls = '') => `<svg class="limbs${cls}" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>`;
  const curve = (x, to, on, back = false) => `<path class="${on ? 'on' : ''}" style="--hue:${hue}" d="${back ? `M${to} 0C${to} 24 ${x} 14 ${x} 40` : `M${x} 0C${x} 24 ${to} 14 ${to} 40`}"/>`;
  const spots = [50, 150, 250];
  // Draws unlearned limbs first, so learned ones sit on top where they meet.
  const fan = (x, list, back) => svg(list.map((a, i) => [has(a), curve(x, spots[i], has(a), back)]).sort((a, b) => a[0] - b[0]).map((l) => l[1]).join(''));
  const node = (a, i = 1, extra = '') => {
    const state = has(a) ? 'owned' : R.canLearn(ch, a) ? 'ready' : 'locked';
    const word = state === 'owned' ? 'Learned' : `${a.cost} XP`;
    return `<button class="node ${state}${ch.goal === a.id ? ' is-goal' : ''}" style="--i:${i}" id="n-${a.id}" data-do="pick:${a.id}" aria-pressed="${a === picked}">${icon(state === 'locked' ? 'k.lock' : `k.${kind(a)}`)}<strong>${a.name}</strong><small>${word}</small>${extra}</button>`;
  };
  const pips = (b) => `<span class="pips3" aria-label="${b.rest.filter((n) => has(p.abilities[n])).length} of 3 further abilities learned">${b.rest.map((n) => `<i class="${has(p.abilities[n]) ? 'on' : ''}"></i>`).join('')}</span>`;
  const rest = open < 0 ? null : p.branches[open].rest.map((n) => p.abilities[n]);
  const count = R.known(ch, p);
  const state = has(mastery) ? 'owned' : R.canLearn(ch, mastery) ? 'ready' : 'locked';
  return `${svg(`<path class="on" style="--hue:${hue}" d="M${spots[from]} 0C${spots[from]} 24 150 14 150 40"/>`)}<div class="path" style="--hue:${hue}">
    <div class="one" id="newest">${node(root)}</div>
    ${fan(150, firsts)}
    <div class="three labels">${p.branches.map((b, i) => `<span${i === open ? ' class="open"' : ''}>${b.label}</span>`).join('')}</div>
    <div class="three">${firsts.map((a, i) => node(a, i, pips(p.branches[i]))).join('')}</div>
    ${rest ? `${fan(spots[open], rest)}<div class="three twigs${sprouting(`${p.id}${open}`)}">${rest.map((a, i) => node(a, i)).join('')}</div>` : '<p class="center muted hint">Tap one of the three to see what it opens.</p>'}
    ${detail(ch, picked)}
    <button class="mastery ${state}${ch.goal === mastery.id ? ' is-goal' : ''}" id="n-${mastery.id}" data-do="pick:${mastery.id}" aria-pressed="${mastery === picked}">${icon('k.mastery')}<span><strong>${mastery.name}</strong><small>${state === 'owned' ? `You have mastered ${p.name}` : state === 'ready' ? `Mastery of ${p.name}, ${mastery.cost} XP` : `Mastery of ${p.name}. Opens at ${MASTERY_NEEDS} abilities, you have ${count}`}</small></span></button>
  </div>`;
}

function detail(ch, a) {
  const owned = ch.owned.includes(a.id);
  const ready = R.canLearn(ch, a);
  let action;
  if (owned) action = ch.resting && R.canRefund(ch, a) ? `<button data-do="refund:${a.id}">Trade back for ${a.cost} XP</button>` : `<button class="learn" data-do="open:ability:${a.id}">Open this ability</button>`;
  else if (ready && ch.xp >= a.cost) action = `<button class="learn" data-do="learn:${a.id}">Learn for ${a.cost} XP</button>`;
  else {
    const steps = R.route(ch, a);
    const total = steps.reduce((sum, x) => sum + x.cost, 0);
    const why = a.mastery && !ready ? `Learn any ${MASTERY_NEEDS - R.known(ch, a.path)} more abilities in ${a.path.name} first. About ${total} XP in all.` : ready ? `You need ${a.cost - ch.xp} more XP.` : `Learn ${steps.slice(0, -1).map((x) => x.name).join(' and ')} first. ${total} XP for everything.`;
    const lack = R.lacks(ch, a);
    action = `<p>${lack ? `Only useful with ${lack}. Learn one first, such as ${steps[steps.indexOf(steps.find((x) => R.lacks(ch, x))) - 1].name}.` : why}</p>${lack ? `<button class="primary" data-do="spells">Show me spells</button>` : ''}${ch.goal === a.id ? '<p class="learned">This is your goal.</p>' : `<button data-do="goal:${a.id}">Make this my goal</button>`}`;
  }
  const first = a.step === 0 && a.path.skill ? [`Trains ${a.path.skill}`] : [];
  return `<article class="detail" aria-live="polite">
    <div class="detail-head">${icon(`k.${kind(a)}`)}<div><h3>${a.name}</h3><small>${KINDS[kind(a)]}</small></div></div>
    <p>${a.text}</p>
    <ul class="facts">${[...facts(a), ...first].map((f) => `<li>${f}</li>`).join('')}</ul>
    <div class="row wrap">${action}</div></article>`;
}

function gear(ch) {
  const describe = (i) => [
    i.kind === 'weapon' && `1${i.die} ${i.style}`, i.kind === 'armor' && R.ARMOR[i.armor].label, i.kind === 'shield' && '+2 AC',
    i.bonus && `${signed(i.bonus)} bonus`,
  ].filter(Boolean).join(', ');
  const kind = ui.itemKind;
  const option = (v, t, on) => `<option value="${v}"${on ? ' selected' : ''}>${t}</option>`;
  return `
  <section class="panel">
    <h2>Carried</h2>
    ${ch.items.length ? `<ul class="items">${ch.items.map((i) => `<li>
      <span class="item-name"><strong>${esc(i.name)}</strong><small>${describe(i)}</small></span>
      ${i.kind !== 'other' ? `<button class="chip" data-do="equip:${i.id}" aria-pressed="${i.equipped}">${i.equipped ? 'In use' : 'Use'}</button>` : ''}
      <span class="stepper"><button data-do="qty:${i.id}:-1" aria-label="One fewer ${esc(i.name)}"${i.qty <= 1 ? ' disabled' : ''}>−</button><b>${i.qty}</b><button data-do="qty:${i.id}:1" aria-label="One more ${esc(i.name)}">+</button></span>
      <button class="quiet" data-do="drop:${i.id}" aria-label="Remove ${esc(i.name)}">Remove</button></li>`).join('')}</ul>` : '<p>Empty pockets.</p>'}
    ${ui.adding ? '' : `<div class="row"><button class="primary with-icon" data-do="addgear">${icon('cra')}Add gear</button></div>`}
  </section>
  ${ui.adding ? `<section class="panel" id="add-gear">
    <div class="row"><h2>Add gear</h2><button class="quiet" data-do="addgear">Close</button></div>
    <label>Common items<select data-change="common"><option value="">Choose one to add it</option>${COMMON_ITEMS.map(([name], n) => option(n, name)).join('')}</select></label>
    <form data-form="item" class="item-form">
      <h3>Or make your own</h3>
      <label>Name<input name="name" maxlength="60" required autocomplete="off" data-keep="item-name" /></label>
      <div class="pair">
        <label>Type<select name="kind" data-change="kind">${[['weapon', 'Weapon'], ['armor', 'Armor'], ['shield', 'Shield'], ['other', 'Something else']].map(([v, t]) => option(v, t, v === kind)).join('')}</select></label>
        ${kind === 'weapon' ? `<label>Reach<select name="style">${option('melee', 'Melee')}${option('ranged', 'Ranged')}</select></label><label>Damage<select name="die">${R.DICE.map((x) => option(x, `1${x}`)).join('')}</select></label>` : ''}
        ${kind === 'armor' ? `<label>Weight<select name="armor">${Object.entries(R.ARMOR).map(([k, v]) => option(k, v.label)).join('')}</select></label>` : ''}
        ${kind === 'other' ? '<label>How many<input name="qty" type="number" inputmode="numeric" min="1" max="9999" value="1" /></label>' : '<label>Magic bonus<input name="bonus" type="number" min="0" max="5" value="0" /></label>'}
      </div>
      <button class="primary">Add</button>
    </form>
  </section>` : ''}
  <section class="panel">
    <h2>Coins</h2>
    <div class="pair three">${['gold', 'silver', 'copper'].map((c) => `<label>${c[0].toUpperCase()}${c.slice(1)}<input type="number" inputmode="numeric" min="0" max="9999999" value="${ch.coins[c]}" data-input="coin:${c}" data-keep="coin-${c}" /></label>`).join('')}</div>
  </section>`;
}

function story(ch) {
  const field = (key, label, max, area) => `<label>${label}${area ? `<textarea rows="${area}" maxlength="${max}" data-input="field:${key}" data-keep="${key}">${esc(ch[key])}</textarea>` : `<input maxlength="${max}" value="${esc(ch[key])}" data-input="field:${key}" data-keep="${key}" />`}</label>`;
  return `
  <section class="panel">
    <h2>Who they are</h2>
    ${field('name', 'Name', 60)}
    <div class="pair">${field('ancestry', 'Race', 60)}${field('origin', 'Before this', 80)}</div>
    ${field('looks', 'Looks and manner', 2000, 4)}
  </section>
  <section class="panel">
    <h2>Notes</h2>
    ${field('notes', 'People, places, promises and debts', 20000, 12)}
  </section>
  <section class="panel">
    <h2>This character</h2>
    <div class="row wrap"><button data-do="copy">Make a copy</button><button data-do="export">Download as a file</button><button class="danger" data-do="delete">Delete</button></div>
  </section>`;
}

// ---------- Dice tray and result ----------

function renderTray() {
  const tray = $('#tray');
  tray.classList.toggle('open', ui.tray);
  tray.inert = !ui.tray && !matchMedia('(min-width: 1100px)').matches;
  const keep = document.activeElement?.id === 'pool' ? document.activeElement.selectionStart : null;
  const slot = tray.querySelector('.tray-result');
  tray.innerHTML = `
    <div class="tray-head"><h2>Dice</h2><button class="quiet close" data-do="tray">Close</button></div>
    <div class="dice">${[4, 6, 8, 10, 12, 20, 100].map((n) => `<button class="pick-die" data-do="pool:d${n}" aria-label="Add a d${n}">${die(n)}<span>d${n}</span></button>`).join('')}<button data-do="poolclear"${ui.pool ? '' : ' disabled'}>Clear</button></div>
    <form data-form="pool" class="pool"><input id="pool" name="pool" data-input="pool" value="${esc(ui.pool)}" placeholder="2d6+3" aria-label="Dice to roll" autocomplete="off" autocapitalize="off" spellcheck="false" /><button class="primary">Roll</button></form>
    <div class="tray-result sheet-result" role="status" aria-live="polite"></div>
    <fieldset class="modes"><legend>Next 20-sided roll</legend>${[[-1, 'Worst of 2'], [0, 'Normal'], [1, 'Best of 2']].map(([v, t]) => `<button type="button" data-do="mode:${v}" aria-pressed="${ui.mode === v}">${t}</button>`).join('')}</fieldset>
    <h3>Recent rolls</h3>
    ${log.length ? `<ol class="log">${log.map((l) => `<li><b class="${l.natural === 20 ? 'good' : l.natural === 1 ? 'bad' : ''}">${l.total}</b><span><strong>${esc(l.label)}</strong><small>${esc(l.detail)}${l.who ? `<br>${esc(l.who)}` : ''}</small></span></li>`).join('')}</ol>` : '<p class="muted">Tap a die, or any number on your sheet.</p>'}`;
  if (slot) tray.querySelector('.tray-result').replaceWith(slot);
  if (keep !== null) { $('#pool').focus(); $('#pool').setSelectionRange(keep, keep); }
}

function renderResult() {
  const toast = $('#result');
  // On a phone the open dice tray covers the page, so its rolls land inside it.
  const inside = ui.sheet ? $('#sheet .sheet-result') : ui.tray && !matchMedia('(min-width: 1100px)').matches ? $('#tray .tray-result') : null;
  const box = inside || toast;
  const r = ui.last;
  toast.hidden = !r || !!inside;
  toast.classList.toggle('keep', !!r?.keep);
  if (inside) toast.innerHTML = '';
  if (!r) { box.innerHTML = ''; return; }
  const face = r.natural === 20 ? ' crit' : r.natural === 1 ? ' fumble' : '';
  box.innerHTML = `
    ${r.total !== undefined ? `<b class="total${face}">${r.total}</b>` : ''}
    <div class="result-text"><strong>${esc(r.label)}</strong>
      ${r.dice.length && r.dice.length <= 24 ? `<div class="rolled">${r.dice.map((x) => die(x.sides, x.value, x.dropped ? 'dropped' : face.trim())).join('')}</div>` : ''}
      ${r.natural === 20 ? '<p>Natural 20!</p>' : r.natural === 1 ? '<p>Natural 1.</p>' : ''}
      ${r.note ? `<p>${esc(r.note)}</p>` : ''}${r.detail ? `<small>${esc(r.detail)}</small>` : ''}
      ${r.follow?.length ? `<div class="row wrap">${r.follow.map((f, i) => `<button data-do="follow:${i}">${esc(f.text)}</button>`).join('')}</div>` : ''}
    </div>
    ${inside ? '' : '<button class="quiet close" data-do="dismiss" aria-label="Dismiss">✕</button>'}`;
  if (inside && r) box.scrollIntoView({ block: 'nearest' });
}

function dialog(title, body) {
  const box = $('#dialog');
  box.innerHTML = `<h2 id="dialog-title" tabindex="-1" autofocus>${title}</h2>${body}`;
  if (!box.open) box.showModal();
}

const HELP = `<ol class="how">
  <li>${icon('cha')}<p><b>One of you is the dungeon master.</b> They tell the story and play everyone you meet. The rest of you play one character each.</p></li>
  <li>${icon('start')}<p><b>Say what you want to do.</b> “I climb the wall.” “I ask the guard about the key.” If it is easy, it just happens.</p></li>
  <li>${icon('k.roll')}<p><b>If it could go wrong, roll.</b> On the Character page, tap the closest match. The app rolls a 20-sided die and adds your bonus. You need about 10 for something easy, 15 for tricky and 20 for hard.</p></li>
  <li>${icon('wpn')}<p><b>In a fight, take turns.</b> Move, then do one thing: tap it on the Abilities page. To hit, your roll must reach the enemy’s armor. Then roll damage.</p></li>
  <li>${icon('con')}<p><b>At 0 health you fall.</b> Friends can heal you. Resting brings your health and magic back. Tap your health bar to change it or rest.</p></li>
  <li>${icon('mag')}<p><b>Spend XP to grow.</b> The dungeon master hands it out as you play. Below your abilities, buy any new one you like.</p></li>
</ol><div class="dialog-end"><button class="primary" data-do="close">Got it</button></div>`;

function accountDialog() {
  const close = '<button data-do="close">Close</button>';
  const files = `<h3>Backup</h3><p class="muted">Download every character as one file, or bring some in.</p><div class="row wrap"><button data-do="exportall"${store.characters.length ? '' : ' disabled'}>Download all</button><button data-do="import">Import</button></div>`;
  const error = cloud.error ? `<p class="notice">${esc(cloud.error)}</p>` : '';
  const failed = store.saveFailed ? '<p class="notice">This browser refused to save. Private windows and full storage can cause this. Download your characters before you close the page.</p>' : '';
  const body = {
    off: '<p>Your characters are saved in this browser, on this device. Signing in to save online is not switched on yet.</p>',
    'signed-out': '<p>Sign in to keep your characters online and open them on any device. Characters on this device move into your account.</p><button class="primary" data-do="signin">Sign in with SpacetimeDB</button>',
    expired: '<p>You have been signed out for safety. Your characters are still on this device and will catch up once you sign in.</p><button class="primary" data-do="signin">Sign in again</button>',
  }[cloud.status] || `<p>Signed in as <b>${esc(cloud.name || 'your account')}</b>. ${{ synced: 'Everything is saved online.', connecting: 'Connecting…', offline: 'You are offline. Changes are saved here and will go online when you reconnect.', error: 'The last save did not go online. It is safe on this device.' }[cloud.status]}</p><button data-do="signout">Sign out</button>`;
  dialog('Your saves', `${failed}${error}${body}${files}<p class="muted">Icons from <a href="https://game-icons.net">game-icons.net</a>, CC BY 3.0.</p><div class="dialog-end">${close}</div>`);
}

// ---------- Rendering ----------

function render() {
  const app = $('#app');
  const focused = document.activeElement;
  const keep = focused?.dataset?.keep;
  const act = focused?.dataset?.do;
  const range = keep && typeof focused.selectionStart === 'number' ? [focused.selectionStart, focused.selectionEnd] : null;
  const ch = ui.page === 'character' ? current() : null;
  if (ui.page === 'character' && !ch) { location.hash = '#/'; return; }
  if (['play', 'world', 'join'].includes(ui.page)) {
    document.title = `${ui.page === 'world' ? 'World map' : 'The table'} · Classless`;
    document.body.className = ui.page === 'join' ? 'on-home' : 'on-table';
    app.innerHTML = ui.page === 'play' ? game.page(topbar()) : ui.page === 'world' ? maps.page(topbar()) : game.joinPage(topbar(), ui.code);
    game.mount();
    maps.mount();
    return;
  }
  const master = ui.page === 'dm';
  document.title = ch ? `${ch.name} · Classless` : master ? 'Dungeon master · Classless' : 'Classless';
  document.body.className = atHome() ? 'on-home with-foot' : 'on-character';
  app.innerHTML = (ch ? character(ch) : !master ? home() : atHome() ? `${topbar()}<main class="home dm-page dm-world"><h1 class="unseen">World</h1>${maps.startPage()}</main>` : dm.page(topbar(), d20icon)) + (atHome() ? footer() : '');
  if (master && ui.tab === 'play') game.decorate(app);
  if (master && ui.tab === 'world') maps.decorate(app);
  // Rebuilding the page drops focus, so put it back for keyboard users.
  const again = keep ? app.querySelector(`[data-keep="${keep}"]`) : act ? [...app.querySelectorAll('[data-do]')].find((e) => e.dataset.do === act) : null;
  again?.focus({ preventScroll: true });
  if (again && range) { try { again.setSelectionRange(...range); } catch { /* number fields have no selection */ } }
  if (ui.sheet || $('#sheet').open) { renderSheet(); renderResult(); }
}

function go() {
  const m = location.hash.match(/^#\/c\/([\w-]+)\/(\w+)$/);
  const before = `${ui.page}${ui.id}${ui.tab}`;
  if (m && m[1] !== ui.id) Object.assign(ui, { trail: null, pick: null, query: '' });
  if (m && m[2] === 'map' && find(m[1]) && game.follow(m[1])) return;
  if (m && find(m[1])) Object.assign(ui, { page: 'character', id: m[1], tab: PARTS[m[2]] || (TABS.some(([k]) => k === m[2]) ? m[2] : 'play') });
  else if (location.hash.startsWith('#/dm')) { const tab = location.hash.slice(5); Object.assign(ui, { page: 'dm', id: null, tab: DM_PAGES.includes(tab) ? tab : 'world' }); }
  else if (location.hash === '#/play') Object.assign(ui, { page: 'play', id: null, tab: '' });
  else if (location.hash === '#/world') Object.assign(ui, { page: 'world', id: null, tab: '' });
  else if (location.hash.startsWith('#/join')) Object.assign(ui, { page: 'join', id: null, tab: '', code: readCode(location.hash.slice(6)) });
  else Object.assign(ui, { page: 'home', id: null });
  if (ui.page === 'join') ui.invite = ui.code;
  else if (ui.page !== 'home') ui.invite = '';
  if (before !== `${ui.page}${ui.id}${ui.tab}`) { Object.assign(ui, { creating: false, adding: false, last: null, sheet: null, group: '' }); renderResult(); scrollTo(0, 0); }
  render();
  if (m && PARTS[m[2]]) document.getElementById(m[2])?.scrollIntoView();
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const reveal = (id, block) => document.getElementById(id)?.scrollIntoView({ block, behavior: calm() ? 'auto' : 'smooth' });

function showNode(a) {
  Object.assign(ui, { query: '', trail: trailTo(a.path.id), pick: a.id });
  render();
  reveal(a.mastery ? `n-${a.path.abilities[0].id}` : `n-${a.id}`, 'center');
}

// ---------- Actions ----------

function download(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const fileName = (s) => `${s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'character'}.json`;

// Actions that change the open character. The page saves and redraws after each.
const change = {
  learn(ch, id) {
    const a = ABILITIES.get(id);
    if (!R.learn(ch, a)) return;
    ui.pick = a.id;
    // Move on to what this ability just opened.
    const next = a.path.abilities.find((b) => b.needs === a && R.canLearn(ch, b));
    if (next && a.step) ui.pick = next.id;
    record({ label: `Learned ${a.name}`, note: `It is with your other abilities now. ${ch.xp} XP left.`, follow: [{ text: 'See it', run: () => openSheet('ability', a.id) }, { text: 'Undo', run: () => { if (R.refund(ch, a)) { touch(ch); ui.last = null; renderResult(); render(); } } }] });
  },
  refund(ch, id) {
    const a = ABILITIES.get(id);
    if (ch.resting && R.refund(ch, a)) record({ label: `Traded back ${a.name}`, note: `${ch.xp} XP to spend` });
  },
  goal(ch, id) { ch.goal = id; },
  cleargoal(ch) { ch.goal = null; },
  rest(ch, kind) { R.rest(ch, kind === 'long'); },
  wake(ch) { ch.resting = false; },
  mp(ch, n) { ch.mp = Math.max(0, Math.min(R.derive(ch).maxMp, ch.mp + +n)); },
  condition(ch, c) { ch.conditions = ch.conditions.includes(c) ? ch.conditions.filter((x) => x !== c) : [...ch.conditions, c]; },
  use(ch, id) { const a = ABILITIES.get(id); if (R.spend(ch, a)) rollAbility(ch, a); },
  death(ch) {
    const r = check('Death save', 0, R.derive(ch).deathAdv ? 1 : 0);
    if (r.natural === 20) { R.heal(ch, 1); ui.last.note = 'Back on your feet with 1 HP.'; }
    else if (r.natural === 1) ch.death.fail = Math.min(3, ch.death.fail + 2);
    else if (r.total >= 10) ch.death.pass = Math.min(3, ch.death.pass + 1);
    else ch.death.fail = Math.min(3, ch.death.fail + 1);
    renderResult();
  },
  equip(ch, id) {
    const item = ch.items.find((i) => i.id === id);
    if (!item) return;
    item.equipped = !item.equipped;
    // You can wear one suit of armor and carry one shield at a time.
    if (item.equipped && item.kind !== 'weapon') for (const i of ch.items) if (i !== item && i.kind === item.kind) i.equipped = false;
  },
  qty(ch, id, n) { const item = ch.items.find((i) => i.id === id); if (item) item.qty = Math.max(1, Math.min(9999, item.qty + +n)); },
  drop(ch, id) {
    const at = ch.items.findIndex((i) => i.id === id);
    if (at < 0) return;
    const [item] = ch.items.splice(at, 1);
    record({ label: `Removed ${item.name}`, follow: [{ text: 'Undo', run: () => { ch.items.splice(at, 0, item); touch(ch); ui.last = null; renderResult(); render(); } }] });
  },
};

const game = gameTable({ $, esc, signed, dialog, bin, gone, dmHelp: () => dm.run('help') });
game.onRedraw(() => { if (['play', 'join', 'world'].includes(ui.page) || (ui.page === 'dm' && ['play', 'world'].includes(ui.tab))) render(); });
const dm = dungeonMaster({ $, esc, signed, ui, record, check, dialog, openSheet, render, download, refresh: renderResult, startPage: game.startPage });
const maps = worldMaps({ $, esc, dialog, bin, gone, table: game, sketches: () => dm.sketches(), openSketch: (id) => dm.openSketch(id) });
game.onNews(maps.news, maps.has);

// Says what was deleted, with a way back, once the right page is open.
function gone(name, undo, to) {
  const say = () => record({ label: `${name} was deleted`, note: 'Tapped it by mistake?', keep: true, follow: [{ text: 'Undo', run: () => { undo(); ui.last = null; renderResult(); render(); } }] });
  if (location.hash !== to && !(to === '#/' && !location.hash)) location.hash = to; else render();
  // Opening a page clears old messages, so this one waits for it.
  setTimeout(say, 60);
}

const act = {
  dm: (...args) => dm.run(...args),
  game: (name, ...args) => (name === 'rejoin' ? game.rejoin() : game.run(name, ...args)),
  map: (...args) => maps.run(...args),
  open(type, id) { openSheet(type, id); },
  health() { openSheet('health'); },
  shut() { $('#sheet').close(); },
  group(key) { ui.group = key; render(); },
  addgear() { ui.adding = !ui.adding; render(); if (ui.adding) reveal('add-gear', 'nearest'); },
  part: (id) => reveal(id, 'start'),
  xp() { if (ui.tab === 'play') reveal('traits', 'start'); else location.hash = `#/c/${ui.id}/traits`; },
  account: accountDialog,
  close: () => $('#dialog').close(),
  signin: signIn,
  signout: async () => { $('#dialog').close(); await signOut(); go(); },
  import: () => $('#file').click(),
  exportall: () => download('classless-characters.json', store.characters),
  export: () => download(fileName(current().name), current()),
  copy() { const ch = add({ ...current(), name: `${current().name} (copy)`.slice(0, 60) }); location.hash = `#/c/${ch.id}/play`; },
  delete(id) {
    const ch = id ? find(id) : current();
    if (!ch) return;
    const playing = game.sitting(ch.id);
    dialog(`Delete ${esc(ch.name)}?`, `<p>Everything ${esc(ch.name)} has learned and carries goes too.${playing ? ' They also leave the game they are in.' : ''}</p><div class="dialog-end"><button data-do="close">Keep</button><button class="danger" data-do="reallydelete:${ch.id}">Delete</button></div>`);
  },
  reallydelete(id) {
    const ch = find(id);
    $('#dialog').close();
    if (!ch) return;
    if (game.sitting(id)) game.leave();
    remove(ch);
    gone(ch.name, () => restore(ch), '#/');
  },
  tray() { $('#tray .tray-result').innerHTML = ''; ui.last = null; ui.tray = !ui.tray; renderTray(); renderResult(); render(); },
  pool(d) {
    // Tapping d6 twice gives 2d6.
    const last = ui.pool.match(/(^|[+-])(\d*)(d\d+)$/);
    ui.pool = last && last[3] === d ? ui.pool.slice(0, last.index) + last[1] + ((+last[2] || 1) + 1) + d : ui.pool ? `${ui.pool.replace(/[+-]$/, '')}+${d}` : d;
    renderTray();
  },
  poolclear() { ui.pool = ''; renderTray(); },
  mode(v) { ui.mode = +v; renderTray(); },
  follow(i) { ui.last?.follow[i]?.run(); },
  dismiss() { ui.last = null; renderResult(); },
  score(key) { const d = R.derive(current()); check(DISCIPLINES.find((x) => x.key === key).name, d.mods[key], d.checkMode(key), task); },
  skill(name) { const s = R.derive(current()).skills.find((x) => x.name === name); check(name, s.mod, s.mode, task); },
  save(key) { const s = R.derive(current()).saves.find((x) => x.key === key); check(`Resist with ${SCORE_NAMES[s.name]}`, s.mod, s.mode, task); },
  init() { const d = R.derive(current()); check('Turn order', d.init, d.checkMode('dex'), { note: () => 'The highest total goes first.' }); },
  attack(i) { attack(current(), +i); },
  reroll(id) { rollAbility(current(), ABILITIES.get(id)); },
  seed() { ui.trail = ui.trail ? null : []; render(); reveal('newest', 'center'); },
  choose(depth, id) {
    // Tapping the open choice again closes it.
    const same = ui.trail[+depth] === id;
    ui.trail = [...ui.trail.slice(0, +depth), ...(same ? [] : [id])];
    ui.pick = null;
    render();
    reveal('newest', 'center');
  },
  pick(id) { ui.pick = id; render(); $('.detail').scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); },
  go(id) { Object.assign(ui, { query: '', trail: trailTo(id), pick: null }); render(); reveal('newest', 'start'); },
  spells() { Object.assign(ui, { query: '', trail: trailTo('mag.fire').slice(0, 2), pick: null }); render(); reveal('newest', 'center'); },
  clearquery() { ui.query = ''; render(); },
  create() { ui.creating = !ui.creating; render(); scrollTo(0, 0); },
  help() { if (ui.page === 'dm') dm.run('help'); else dialog('How to play', HELP); },
  idea(word) { ui.query = ui.query === word ? '' : word; render(); },
  show(id) { showNode(ABILITIES.get(id)); },
};

document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-do]');
  if (!el) return;
  const [name, ...args] = el.dataset.do.split(':');
  if (change[name]) {
    const ch = current();
    if (!ch) return;
    change[name](ch, ...args);
    touch(ch);
    render();
  } else act[name]?.(...args);
});

const forms = {
  create(data) { 
    const race = data.get('race') === 'custom' ? data.get('ownRace').trim() : data.get('race');
    const ch = add({ v: 2, name: data.get('name').trim(), ancestry: race, origin: data.get('origin').trim(), hp: 20, xp: START_XP });
    Object.assign(ui, { creating: false, sheet: null, group: '', trail: null, pick: null, query: '' });
    // Somebody who followed an invite goes straight back to it.
    location.hash = ui.invite ? `#/join/${ui.invite}` : `#/c/${ch.id}/play`; },
  hp(data, how, ch) {
    const n = Math.max(0, Math.min(999, Math.trunc(+data.get('amount')) || 0));
    if (how === 'damage') R.damage(ch, n);
    else if (how === 'heal') R.heal(ch, n);
    else ch.temp = Math.max(ch.temp, n); // temporary HP never stacks
  },
  xp(data, how, ch) {
    const n = Math.max(0, Math.min(999, Math.trunc(+data.get('amount')) || 0));
    ch.xp = Math.max(0, Math.min(9999, ch.xp + (how === 'take' ? -n : n)));
  },
  item(data, how, ch) { giveItem(ch, Object.fromEntries(data)); },
  pool(data) {
    const r = D.roll(data.get('pool') || 'd20');
    if (!r) { record({ label: 'That is not a roll', note: 'Write dice like 2d6+3.' }); return; }
    const text = (data.get('pool') || 'd20').replace(/\s/g, '').toLowerCase();
    const single = text.match(/^1?d20([+-]\d+)?$/);
    if (single) check(text, +(single[1] || 0));
    else record({ label: text, ...r });
  },
};

function giveItem(ch, data) {
  const item = cleanItem({ ...data, id: newId() });
  // Weapons are ready to use. Armor goes on only if nothing is worn yet.
  item.equipped = item.kind === 'weapon' || (['armor', 'shield'].includes(item.kind) && !ch.items.some((i) => i.kind === item.kind && i.equipped));
  ch.items.push(item);
  ui.adding = false;
}

document.addEventListener('submit', (event) => {
  const name = event.target.dataset.form;
  if (!name) return;
  event.preventDefault();
  if (name.startsWith('game:')) { game.form(name.slice(5), event.target); return; }
  if (name.startsWith('dm:')) { const [, form, id] = name.split(':'); dm.form(form, id, new FormData(event.target), event.submitter?.value); return; }
  const ch = current();
  const needsCharacter = ['hp', 'xp', 'item'].includes(name);
  if (needsCharacter && !ch) return;
  const amount = event.target.elements.amount?.value;
  forms[name](new FormData(event.target), event.submitter?.value, ch);
  if (!needsCharacter) return;
  touch(ch);
  render();
  const field = $(`form[data-form="${name}"] [name="amount"]`);
  if (field) field.value = amount;
});

document.addEventListener('input', (event) => {
  const [kind, key, ...more] = (event.target.dataset.input || '').split(':');
  if (kind === 'dm') { dm.input([key, ...more], event.target); return; }
  if (kind === 'map') { maps.input([key, ...more], event.target); return; }
  if (kind === 'game') { game.input([key, ...more], event.target); return; }
  if (kind === 'pool') { ui.pool = event.target.value; return; }
  if (kind === 'query') { ui.query = event.target.value; render(); return; }
  const ch = current();
  if (!ch) return;
  if (kind === 'field') { ch[key] = key === 'name' ? event.target.value.trim() || 'Unnamed' : event.target.value; touch(ch); }
  if (kind === 'coin') { ch.coins[key] = Math.max(0, Math.min(9999999, Math.trunc(+event.target.value) || 0)); touch(ch); }
});

document.addEventListener('change', async (event) => {
  const { change: kind, input } = event.target.dataset;
  if (kind?.startsWith('game:')) { game.changed(kind.split(':').slice(1), event.target); return; }
  if (kind?.startsWith('map:')) { maps.changed(kind.split(':').slice(1), event.target); return; }
  if (kind?.startsWith('dm:')) { dm.changed(kind.split(':').slice(1), event.target); return; }
  if (kind === 'kind') { ui.itemKind = event.target.value; const typed = $('[data-keep="item-name"]').value; render(); $('[data-keep="item-name"]').value = typed; }
  if (kind === 'common' && event.target.value !== '') {
    const [name, data] = COMMON_ITEMS[+event.target.value];
    const ch = current();
    giveItem(ch, { ...data, name });
    touch(ch);
    render();
  }
  if (input?.startsWith('field:')) render();
  if (event.target.id === 'file') {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data?.classlessTable) { dm.run('bringin', data); $('#sheet').close(); location.hash = '#/dm/story'; record({ label: 'Your game is ready', note: 'Undo brings back what was here before.' }); return; }
      const list = (Array.isArray(data) ? data : [data]).filter((c) => c && typeof c === 'object' && typeof c.name === 'string');
      if (!list.length) throw new Error('No characters in this file');
      list.slice(0, 100).forEach((c) => add(clean(c)));
      $('#dialog').close();
      location.hash = '#/';
      render();
      record({ label: `Imported ${plural(Math.min(100, list.length), 'character')}` });
    } catch {
      $('#dialog').close();
      record({ label: 'Could not import that file', note: 'Choose a file that was downloaded from Classless.' });
    }
  }
});

document.addEventListener('toggle', (event) => { const id = event.target.dataset?.fold; if (id) { if (event.target.open) ui.open.add(id); else ui.open.delete(id); } }, true);
$('#sheet').addEventListener('close', () => {
  // An action that closed the card itself may have a result to show.
  if (!ui.sheet) return;
  ui.sheet = null;
  ui.last = null;
  renderResult();
  // Words typed in a card also show on the page behind it.
  if (ui.page === 'dm') render();
});
$('#sheet').addEventListener('click', (event) => { if (event.target === event.currentTarget) event.currentTarget.close(); });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && ui.tray) act.tray();
  // Typed turn orders sort themselves on Enter or with the next tap.
  if (event.key === 'Enter' && event.target.dataset?.input?.startsWith('dm:init')) render();
});
addEventListener('hashchange', go);
matchMedia('(min-width: 1100px)').addEventListener('change', renderTray);

// Another tab saved, so show its version instead of overwriting it.
// A lobby stays connected, so a table only takes in the changed characters.
addEventListener('storage', (event) => {
  if (game.moved()) return;
  if (game.seated()) { if (event.key === store.key) reread(); return; }
  if (event.key === store.key || event.key === dm.key() || event.key === game.key() || event.key === maps.key()) location.reload();
});

if (['#/play', '#/world'].includes(location.hash)) game.resume();
go();
renderTray();
startCloud((charactersChanged) => {
  if (charactersChanged) go();
  else { const old = $('.topbar'), foot = $('.foot'); if (old) old.outerHTML = topbar(); if (foot) foot.outerHTML = footer(); }
  if ($('#dialog').open && $('#dialog-title')?.textContent === 'Your saves') accountDialog();
});

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch((error) => console.error('Offline mode', error));
