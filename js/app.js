import { DISCIPLINES, PATHS, ABILITIES } from './traits.js';
import * as R from './rules.js';
import * as D from './dice.js';
import { sigil } from './sigil.js';
import { store, find, add, remove, touch, clean, cleanItem, newId } from './store.js';
import { cloud, start as startCloud, signIn, signOut } from './cloud.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const TABS = [['play', 'Sheet'], ['traits', 'Traits'], ['gear', 'Gear'], ['story', 'Story']];
const ANCESTRIES = ['Human', 'Elf', 'Dwarf', 'Halfling', 'Orc', 'Gnome', 'Goblin', 'Dragonborn', 'Tiefling', 'Giantkin', 'Catfolk', 'Birdfolk', 'Lizardfolk', 'Construct', 'Spirit'];
const IDEAS = ['heal', 'fire', 'shield', 'hide', 'summon', 'beast', 'smite', 'song', 'trap', 'poison'];
const COMMON_ITEMS = [
  ['Dagger', { kind: 'weapon', die: 'd4' }], ['Club', { kind: 'weapon', die: 'd4' }], ['Shortsword', { kind: 'weapon', die: 'd6' }], ['Spear', { kind: 'weapon', die: 'd6' }],
  ['Longsword', { kind: 'weapon', die: 'd8' }], ['Halberd', { kind: 'weapon', die: 'd10' }], ['Greataxe', { kind: 'weapon', die: 'd12' }],
  ['Sling', { kind: 'weapon', die: 'd4', style: 'ranged' }], ['Shortbow', { kind: 'weapon', die: 'd6', style: 'ranged' }], ['Longbow', { kind: 'weapon', die: 'd8', style: 'ranged' }], ['Heavy crossbow', { kind: 'weapon', die: 'd10', style: 'ranged' }],
  ['Leather armor', { kind: 'armor', armor: 'light' }], ['Chain shirt', { kind: 'armor', armor: 'medium' }], ['Plate armor', { kind: 'armor', armor: 'heavy' }], ['Shield', { kind: 'shield' }],
  ['Rope, 50 ft', {}], ['Torch', { qty: 5 }], ['Rations', { qty: 5 }], ['Bedroll', {}], ['Healing potion (2d4+2)', {}],
];

const ui = { page: 'home', id: null, tab: 'play', disc: 'str', query: '', open: new Set(), tray: false, pool: '', mode: 0, last: null, itemKind: 'weapon' };
let log = [];
try { log = JSON.parse(localStorage.getItem('classless.log')) || []; } catch { /* a damaged log is not worth keeping */ }

const current = () => find(ui.id);

// ---------- Rolling ----------

function record({ label, total, detail, natural, crit, note, follow = [] }) {
  const who = ui.page === 'character' ? current()?.name || '' : '';
  ui.last = { label, total, detail, natural, crit, note, follow, who };
  if (total !== undefined) {
    log = [{ who, label, total, detail, natural, crit: !!crit }, ...log].slice(0, 40);
    try { localStorage.setItem('classless.log', JSON.stringify(log)); } catch { /* the log is only a convenience */ }
  }
  renderResult();
  renderTray();
}

// The dice tray's advantage switch applies to the next d20 only.
function check(label, mod, mode = 0, extra = {}) {
  const asked = ui.mode;
  ui.mode = 0;
  const r = D.d20(mod, Math.sign(mode + asked));
  record({ label, ...r, ...extra, follow: extra.follow?.(r) });
  return r;
}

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
    follow: (r) => [{ text: r.natural === 20 ? 'Roll critical damage' : 'Roll damage', run: () => rollDamage(`${a.name} damage`, a.dice, 'damage', r.natural === 20, a.mod) }],
  });
}

function rollAbility(ch, a) {
  const d = R.derive(ch);
  const type = a.dmgType === 'bonus' ? 'to add' : a.dmgType === 'blocked' ? 'damage blocked' : `${a.dmgType} damage`;
  const dc = a.save ? `${a.save} save, DC ${R.abilityDC(d, a)}` : '';
  if (a.atk) {
    check(a.name, d.attackMods[a.atk] + d.prof, d.attackMode, {
      follow: (r) => (a.dmg ? [{ text: r.natural === 20 ? 'Roll critical damage' : 'Roll damage', run: () => rollDamage(`${a.name} damage`, a.dmg, type, r.natural === 20) }] : []),
    });
  } else if (a.heal) rollHeal(ch, a.name, a.heal);
  else if (a.dmg) {
    const r = D.roll(a.dmg);
    record({ label: a.name, ...r, note: [`${r.total} ${type}`, dc].filter(Boolean).join('. ') });
  } else record({ label: a.name, note: dc || a.text });
}

const rollable = (a) => a.atk || a.dmg || a.heal || a.save;
const isAction = (a) => rollable(a) || a.mp || a.uses;
const abilityCost = (ch, a) => [a.mp && `${a.mp} MP`, a.uses && `${R.usesLeft(ch, a)} of ${a.uses.max} left`].filter(Boolean).join(', ');
const facts = (a) => [
  a.mp && `${a.mp} MP`, a.uses && `${a.uses.max} per ${a.uses.per}`, a.atk && (a.atk === 'spell' ? 'Spell attack' : `${a.atk[0].toUpperCase()}${a.atk.slice(1)} attack`),
  a.save && `${a.save} save`, a.dmg && `${a.dmg} ${a.dmgType}`, a.heal && `Heals ${a.heal}`,
  a.bonus.ac && `+${a.bonus.ac} AC`, a.bonus.hp && `+${a.bonus.hp} HP`, a.bonus.speed && `+${a.bonus.speed} ft speed`, a.bonus.init && `+${a.bonus.init} initiative`,
  a.unarmed && `Unarmed ${a.unarmed}`, ...a.adv.map((s) => `Advantage on ${s}`), ...a.expert.map((s) => `Expert in ${s}`),
].filter(Boolean);

// ---------- Pages ----------

const STATUS = {
  off: ['Saved on this device', ''], 'signed-out': ['Sign in', 'call'], connecting: ['Connecting…', ''], synced: ['Saved online', 'good'],
  offline: ['Offline, saved here', 'warn'], expired: ['Sign in again', 'call'], error: ['Not saved online', 'warn'],
};

function topbar() {
  const [label, tone] = store.saveFailed ? ['Not saved', 'warn'] : STATUS[cloud.status];
  return `<header class="topbar">
    <a class="wordmark" href="#/">Classless</a>
    <button class="status ${tone}" data-do="account">${label}</button>
  </header>`;
}

function home() {
  const list = [...store.characters].sort((a, b) => b.updatedAt - a.updatedAt);
  const cards = list.map((ch) => {
    const d = R.derive(ch);
    const top = DISCIPLINES.filter((x) => d.counts[x.key]).sort((a, b) => d.counts[b.key] - d.counts[a.key]).slice(0, 3);
    return `<li><a class="person" href="#/c/${ch.id}/play">
      ${sigil(ch)}
      <span class="person-text">
        <strong class="person-name">${esc(ch.name)}</strong>
        <span class="muted">${esc([ch.ancestry, ch.origin].filter(Boolean).join(', ') || 'No history yet')}</span>
        <span class="tags">${top.map((x) => `<span class="tag" style="--hue:${x.hue}">${x.name} ${d.scores[x.key]}</span>`).join('') || '<span class="muted">Square one</span>'}</span>
        <span class="muted">${ch.hp}/${d.maxHp} HP${ch.xp ? `, ${ch.xp} XP to spend` : ''}</span>
      </span></a></li>`;
  }).join('');
  return `${topbar()}<main class="home">
    <h1>${list.length ? 'Your characters' : 'Nobody is born a hero'}</h1>
    ${list.length ? '' : '<p class="lead">There are no classes here. Everyone starts with 20 HP, a pair of fists and nothing else. Spend XP on any trait you like and see who you turn into.</p>'}
    ${list.length ? `<ul class="people">${cards}</ul>` : ''}
    <form class="panel new" data-form="create">
      <h2>New character</h2>
      <label>Name<input name="name" maxlength="60" required autocomplete="off" /></label>
      <div class="pair">
        <label>Ancestry<input name="ancestry" maxlength="60" list="ancestries" autocomplete="off" /></label>
        <label>Origin<input name="origin" maxlength="80" placeholder="Fisher, runaway, sailor…" autocomplete="off" /></label>
      </div>
      <datalist id="ancestries">${ANCESTRIES.map((a) => `<option value="${a}">`).join('')}</datalist>
      <p class="muted">Ancestry and origin tell your story. They never give or limit traits.</p>
      <button class="primary">Create character</button>
    </form>
    <button class="quiet" data-do="import">Import a character file</button>
  </main>`;
}

function character(ch) {
  const d = R.derive(ch);
  const pct = (n, max) => (max ? Math.round((n / max) * 100) : 0);
  return `${topbar()}<div class="character">
    <header class="who">
      ${sigil(ch, ui.tab === 'traits' && !ui.query ? ui.disc : null)}
      <div class="who-text">
        <h1>${esc(ch.name)}</h1>
        <p class="muted">${esc([ch.ancestry, ch.origin].filter(Boolean).join(', ') || 'No history yet')}</p>
        <div class="bars">
          <div class="bar hp" style="--fill:${pct(ch.hp, d.maxHp)}%"><span>HP</span><b>${ch.hp}<small>/${d.maxHp}${ch.temp ? ` +${ch.temp}` : ''}</small></b></div>
          <div class="bar mp" style="--fill:${pct(ch.mp, d.maxMp)}%"><span>MP</span><b>${ch.mp}<small>/${d.maxMp}</small></b></div>
          <div class="bar xp"><span>XP</span><b>${ch.xp}</b></div>
        </div>
      </div>
    </header>
    <nav class="tabs" aria-label="Character pages">
      ${TABS.map(([key, name]) => `<a href="#/c/${ch.id}/${key}"${key === ui.tab ? ' aria-current="page"' : ''}>${name}</a>`).join('')}
      <button class="dice-toggle" data-do="tray" aria-expanded="${ui.tray}">${d20icon}Dice</button>
    </nav>
    ${ch.resting ? `<div class="resting"><p><b>Resting.</b> You can trade learned traits back for XP until you set off.</p><button data-do="wake">Set off</button></div>` : ''}
    <main class="tab-${ui.tab}">${{ play, traits, gear, story }[ui.tab](ch, d)}</main>
  </div>`;
}

const d20icon = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 1.8 21 7v10l-9 5.2L3 17V7zM12 6.6 7.2 15h9.6zM12 1.8v4.8M3 7l9-.4L21 7M3 7l4.2 8L3 17M21 7l-4.2 8 4.2 2M7.2 15l4.8 7.2 4.8-7.2"/></svg>';

function play(ch, d) {
  const stat = (label, value, act) => (act ? `<button class="stat" data-do="${act}"><span>${label}</span><b>${value}</b></button>` : `<div class="stat"><span>${label}</span><b>${value}</b></div>`);
  const modeMark = (m) => (m ? `<i class="${m > 0 ? 'adv' : 'dis'}">${m > 0 ? 'adv' : 'dis'}</i>` : '');
  const actions = d.owned.filter(isAction);
  const passives = d.owned.filter((a) => !isAction(a));
  const down = ch.hp === 0;
  const pips = (n, kind) => [0, 1, 2].map((i) => `<span class="pip ${i < n ? kind : ''}"></span>`).join('');
  return `
  <section class="stats" aria-label="Combat numbers">
    ${stat('Armor', d.ac)}${stat('Speed', `${d.speed} ft`)}${stat('Initiative', signed(d.init), 'init')}${stat('Proficiency', signed(d.prof))}${stat('Passive perception', d.passive)}
  </section>
  ${d.untrained.length ? `<p class="notice">You are not trained with your ${d.untrained.join(' or ')}, so attacks and Strength and Dexterity rolls have disadvantage.</p>` : ''}
  <div class="col">
  <section class="panel vitals">
    <h2>Health and rest</h2>
    <form class="amount" data-form="hp">
      <input name="amount" type="number" inputmode="numeric" min="1" max="999" value="1" aria-label="Amount" />
      <button name="act" value="damage">Damage</button><button name="act" value="heal">Heal</button><button name="act" value="temp">Temp HP</button>
    </form>
    ${down ? `<div class="death">
      <p>${ch.death.fail >= 3 ? `<b>${esc(ch.name)} has died.</b> Healing will bring them back if your table allows it.` : ch.death.pass >= 3 ? '<b>Stable.</b> Unconscious, but no longer dying.' : '<b>Dying.</b> Roll a death save each turn. 10 or more is a success.'}</p>
      <p class="pips" aria-label="${plural(ch.death.pass, 'success').replace('sss', 'sses')}, ${plural(ch.death.fail, 'failure')}"><span>Successes</span>${pips(ch.death.pass, 'good')}<span>Failures</span>${pips(ch.death.fail, 'bad')}</p>
      ${ch.death.fail < 3 && ch.death.pass < 3 ? '<button class="primary" data-do="death">Roll death save</button>' : ''}
    </div>` : ''}
    <div class="row"><span>Magic points</span><span class="stepper"><button data-do="mp:-1" aria-label="Spend 1 MP"${ch.mp <= 0 ? ' disabled' : ''}>−</button><b>${ch.mp}</b><button data-do="mp:1" aria-label="Recover 1 MP"${ch.mp >= d.maxMp ? ' disabled' : ''}>+</button></span></div>
    <div class="row wrap"><button data-do="rest:short">Short rest</button><button data-do="rest:long">Long rest</button></div>
    <p class="muted">A short rest restores half your HP and MP. A long rest restores everything.</p>
    ${xpForm()}
  </section>
  <section class="panel scores">
    <h2>Scores</h2>
    <div class="score-grid">${DISCIPLINES.map((x) => `<button class="score" style="--hue:${x.hue}" data-do="score:${x.key}"><span>${x.name}</span><b>${signed(d.mods[x.key])}</b><small>${d.scores[x.key]}</small></button>`).join('')}</div>
    <p class="muted">Every trait you learn raises its score by 1, up to 20. Tap a score to roll it.</p>
  </section>
  <section class="panel saves">
    <h2>Saves</h2>
    <div class="chips">${d.saves.map((s) => `<button class="chip${s.trained ? ' trained' : ''}" data-do="save:${s.key}">${s.name} <b>${signed(s.mod)}</b>${modeMark(s.mode)}</button>`).join('')}</div>
    <p class="muted">Learn 4 traits in a score to become proficient in its save.</p>
  </section>
  <section class="panel conditions">
    <h2>Conditions</h2>
    <div class="chips">${Object.keys(R.CONDITIONS).map((c) => `<button class="chip" aria-pressed="${ch.conditions.includes(c)}" data-do="condition:${c}">${c}</button>`).join('')}</div>
    ${ch.conditions.length ? `<ul class="passives">${ch.conditions.map((c) => `<li><strong>${c}</strong> ${R.CONDITIONS[c].text}</li>`).join('')}</ul>` : ''}
  </section>
  </div>
  <div class="col">
  <section class="panel attacks">
    <h2>Attacks</h2>
    <ul class="lines">${d.attacks.map((a, i) => `<li><button class="line" data-do="attack:${i}"><span><strong>${esc(a.name)}</strong> ${modeMark(a.mode)}<small>${a.dice}${a.mod ? ` ${signed(a.mod)}` : ''} damage${a.untrained ? ', not trained' : ''}</small></span><b>${signed(a.hit)}</b></button></li>`).join('')}</ul>
    ${d.attacks.length === 1 ? `<p class="muted">Add a weapon on the <a href="#/c/${ch.id}/gear">Gear page</a>.</p>` : ''}
  </section>
  <section class="panel abilities">
    <h2>Abilities</h2>
    ${actions.length ? `<ul class="cards">${actions.map((a) => `<li style="--hue:${a.path.disc.hue}">
      <div class="card-head"><strong>${a.name}</strong><small>${abilityCost(ch, a) || 'At will'}</small></div>
      <p>${a.text}</p>
      <div class="row"><button class="use" data-do="use:${a.id}"${R.canUse(ch, a) ? '' : ' disabled'}>${R.canUse(ch, a) ? 'Use' : ch.mp < (a.mp || 0) ? 'Not enough MP' : 'Used up'}</button>
      ${rollable(a) && (a.mp || a.uses) ? `<button class="quiet" data-do="reroll:${a.id}" title="Roll without spending anything">Roll only</button>` : ''}
      <small>${[a.save && `${a.save} save DC ${R.abilityDC(d, a)}`, a.dmg || a.heal].filter(Boolean).join(', ')}</small></div></li>`).join('')}</ul>` : ''}
    ${passives.length ? `<h3>Always on</h3><ul class="passives">${passives.map((a) => `<li style="--hue:${a.path.disc.hue}"><strong>${a.name}</strong> ${a.text}</li>`).join('')}</ul>` : ''}
    ${d.owned.length ? '' : `<p>Nothing yet. Everyone starts here. <a href="#/c/${ch.id}/traits">Choose your first trait</a>.</p>`}
  </section>
  </div>
  <section class="panel skills">
    <h2>Skills</h2>
    <ul class="skill-list">${d.skills.map((s) => `<li><button class="${s.trained ? 'trained' : ''}" data-do="skill:${s.name}"><span>${s.name} ${modeMark(s.mode)}${s.expert ? '<i class="adv">expert</i>' : ''}</span><b>${signed(s.mod)}</b></button></li>`).join('')}</ul>
    <p class="muted">Most paths train a skill with their first step. Trained skills are bold.</p>
  </section>`;
}

const xpForm = () => `<form class="amount" data-form="xp">
  <input name="amount" type="number" inputmode="numeric" min="1" max="999" value="1" aria-label="XP amount" />
  <button name="act" value="add">Add XP</button><button name="act" value="take">Remove XP</button>
</form>`;

const matches = (a, words) => {
  const hay = `${a.name} ${a.text} ${a.path.name} ${a.path.branches.join(' ')} ${a.path.disc.name} ${a.dmgType || ''} ${a.heal ? 'heal' : ''}`.toLowerCase();
  return words.every((w) => hay.includes(w));
};

function traits(ch, d) {
  const goal = ABILITIES.get(ch.goal);
  const steps = goal ? R.route(ch, goal) : [];
  const need = steps.reduce((sum, a) => sum + a.cost, 0);
  const disc = DISCIPLINES.find((x) => x.key === ui.disc);
  return `
  <section class="panel goal">
    ${goal ? `<h2>Goal: ${goal.name}</h2>
      <ol class="steps">${steps.map((a, i) => `<li class="${i ? '' : 'next'}" style="--hue:${a.path.disc.hue}">${a.name}<small>${a.cost} XP</small></li>`).join('')}</ol>
      <p>${ch.xp >= need ? 'You can afford every step.' : `${need} XP in total. You have ${ch.xp}.`}</p>
      <div class="row wrap"><button class="primary" data-do="learn:${steps[0].id}"${ch.xp < steps[0].cost ? ' disabled' : ''}>Learn ${steps[0].name}</button><button class="quiet" data-do="show:${goal.id}">Show in tree</button><button class="quiet" data-do="cleargoal">Clear goal</button></div>`
    : `<h2>${ch.xp} XP to spend</h2><p>Learn anything you can afford. To plan ahead, set any later trait as your goal and you will see each step on the way.</p>`}
    ${xpForm()}
    <p class="muted">${plural(d.spent, 'XP').replace('XPs', 'XP')} spent. ${d.nextRank ? `Your proficiency rises to +${d.nextRank[1]} at ${d.nextRank[0]} XP spent.` : 'Your proficiency is as high as it goes.'}</p>
  </section>
  <section class="finder">
    <label class="search">Search every trait<input type="search" data-input="query" data-keep="query" value="${esc(ui.query)}" placeholder="What do you want to be able to do?" autocomplete="off" /></label>
    <div class="chips ideas">${IDEAS.map((w) => `<button class="chip" data-do="idea:${w}" aria-pressed="${ui.query === w}">${w}</button>`).join('')}</div>
    <div class="discs">${DISCIPLINES.map((x) => `<button style="--hue:${x.hue}" data-do="disc:${x.key}" aria-pressed="${!ui.query && x.key === ui.disc}"><span>${x.name}</span><small>${d.counts[x.key]}/${x.paths.length * 6}</small></button>`).join('')}</div>
  </section>
  <section class="paths" id="paths">${ui.query.trim() ? results(ch) : `<h2>${disc.name}</h2><p class="muted">${disc.about}</p>${disc.paths.map((p) => pathCard(ch, p)).join('')}`}</section>`;
}

function results(ch) {
  const words = ui.query.toLowerCase().trim().split(/\s+/);
  const hits = [...ABILITIES.values()].filter((a) => matches(a, words));
  const paths = [...new Set(hits.map((a) => a.path))];
  if (!paths.length) return `<h2>No traits match “${esc(ui.query)}”</h2><p>Try a single word, such as “fire” or “hide”.</p>`;
  return `<h2>${plural(hits.length, 'trait')} in ${plural(paths.length, 'path')}</h2>${paths.map((p) => pathCard(ch, p, new Set(hits), paths.length <= 3)).join('')}`;
}

function pathCard(ch, p, hits = null, forceOpen = false) {
  const open = forceOpen || ui.open.has(p.id);
  const has = (a) => ch.owned.includes(a.id);
  const [a, b, ...rest] = p.abilities;
  const found = hits && p.abilities.filter((x) => hits.has(x)).map((x) => x.name).join(', ');
  return `<article class="path" style="--hue:${p.disc.hue}">
    <button class="path-head" data-do="path:${p.id}" aria-expanded="${open}">
      <span><strong>${p.name}</strong><small>${hits ? found : p.about}</small></span>
      <span class="track" aria-label="${p.abilities.filter(has).length} of 6 learned">${p.abilities.map((x) => `<i class="${has(x) ? 'on' : ''}"></i>`).join('')}</span>
    </button>
    ${open ? `<div class="tree">
      ${p.skill ? `<p class="muted">The first step trains ${p.skill}.</p>` : ''}
      <ol class="trunk">${[a, b].map((x) => node(ch, x, hits)).join('')}</ol>
      <div class="fork" aria-hidden="true"></div>
      <div class="branches">${[0, 2].map((n, i) => `<div><h3>${p.branches[i]}</h3><ol>${rest.slice(n, n + 2).map((x) => node(ch, x, hits)).join('')}</ol></div>`).join('')}</div>
    </div>` : ''}
  </article>`;
}

function node(ch, a, hits) {
  const owned = ch.owned.includes(a.id);
  const ready = R.canLearn(ch, a);
  let action = '';
  if (owned) action = ch.resting && R.canRefund(ch, a) ? `<button class="quiet" data-do="refund:${a.id}">Trade back for ${a.cost} XP</button>` : '<span class="learned">Learned</span>';
  else if (ready && ch.xp >= a.cost) action = `<button class="learn" data-do="learn:${a.id}">Learn for ${a.cost} XP</button>`;
  else if (ch.goal === a.id) action = '<span class="learned">Your goal</span>';
  else action = `<button class="quiet" data-do="goal:${a.id}">Set as goal</button><small>${a.cost} XP</small>`;
  const list = facts(a);
  return `<li id="n-${a.id}" class="node ${owned ? 'owned' : ready ? 'ready' : 'locked'}${hits?.has(a) ? ' hit' : ''}${ch.goal === a.id ? ' is-goal' : ''}">
    <strong>${a.name}</strong><p>${a.text}</p>
    ${list.length ? `<p class="facts">${list.join(' · ')}</p>` : ''}
    <div class="node-act">${action}</div></li>`;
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
      <button class="quiet" data-do="drop:${i.id}" aria-label="Remove ${esc(i.name)}">Remove</button></li>`).join('')}</ul>` : '<p>Empty pockets. Add something below.</p>'}
  </section>
  <section class="panel">
    <h2>Add gear</h2>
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
  </section>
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
    <div class="pair">${field('ancestry', 'Ancestry', 60)}${field('origin', 'Origin', 80)}</div>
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
  tray.innerHTML = `
    <div class="tray-head"><h2>Dice</h2><button class="quiet close" data-do="tray">Close</button></div>
    <div class="dice">${[4, 6, 8, 10, 12, 20, 100].map((n) => `<button data-do="pool:d${n}">d${n}</button>`).join('')}<button data-do="poolclear"${ui.pool ? '' : ' disabled'}>Clear</button></div>
    <form data-form="pool" class="pool"><input id="pool" name="pool" data-input="pool" value="${esc(ui.pool)}" placeholder="2d6+3" aria-label="Dice to roll" autocomplete="off" autocapitalize="off" spellcheck="false" /><button class="primary">Roll</button></form>
    <fieldset class="modes"><legend>Next d20</legend>${[[-1, 'Disadvantage'], [0, 'Normal'], [1, 'Advantage']].map(([v, t]) => `<button type="button" data-do="mode:${v}" aria-pressed="${ui.mode === v}">${t}</button>`).join('')}</fieldset>
    <h3>Recent rolls</h3>
    ${log.length ? `<ol class="log">${log.map((l) => `<li><b class="${l.natural === 20 ? 'good' : l.natural === 1 ? 'bad' : ''}">${l.total}</b><span><strong>${esc(l.label)}</strong><small>${esc(l.detail)}${l.who ? `<br>${esc(l.who)}` : ''}</small></span></li>`).join('')}</ol>` : '<p class="muted">Tap a die, or any number on your sheet.</p>'}`;
  if (keep !== null) { $('#pool').focus(); $('#pool').setSelectionRange(keep, keep); }
}

function renderResult() {
  const box = $('#result');
  const r = ui.last;
  box.hidden = !r;
  if (!r) { box.innerHTML = ''; return; }
  const face = r.natural === 20 ? ' crit' : r.natural === 1 ? ' fumble' : '';
  box.innerHTML = `
    ${r.total !== undefined ? `<div class="face${face}"><b>${r.total}</b></div>` : ''}
    <div class="result-text"><strong>${esc(r.label)}</strong>
      ${r.natural === 20 ? '<p>Natural 20!</p>' : r.natural === 1 ? '<p>Natural 1.</p>' : ''}
      ${r.note ? `<p>${esc(r.note)}</p>` : ''}${r.detail ? `<small>${esc(r.detail)}</small>` : ''}
      ${r.follow?.length ? `<div class="row wrap">${r.follow.map((f, i) => `<button data-do="follow:${i}">${esc(f.text)}</button>`).join('')}</div>` : ''}
    </div>
    <button class="quiet close" data-do="dismiss" aria-label="Dismiss">✕</button>`;
}

function dialog(title, body) {
  const box = $('#dialog');
  box.innerHTML = `<h2 id="dialog-title">${title}</h2>${body}`;
  if (!box.open) box.showModal();
}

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
  dialog('Your saves', `${failed}${error}${body}${files}<div class="dialog-end">${close}</div>`);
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
  document.title = ch ? `${ch.name} · Classless` : 'Classless';
  document.body.className = ch ? 'on-character' : 'on-home';
  app.innerHTML = ch ? character(ch) : home();
  // Rebuilding the page drops focus, so put it back for keyboard users.
  const again = keep ? app.querySelector(`[data-keep="${keep}"]`) : act ? [...app.querySelectorAll('[data-do]')].find((e) => e.dataset.do === act) : null;
  again?.focus({ preventScroll: true });
  if (again && range) again.setSelectionRange(...range);
}

function go() {
  const m = location.hash.match(/^#\/c\/([\w-]+)\/(\w+)$/);
  const before = `${ui.page}${ui.id}${ui.tab}`;
  if (m && find(m[1])) Object.assign(ui, { page: 'character', id: m[1], tab: TABS.some(([k]) => k === m[2]) ? m[2] : 'play' });
  else Object.assign(ui, { page: 'home', id: null });
  if (before !== `${ui.page}${ui.id}${ui.tab}`) { ui.last = null; renderResult(); scrollTo(0, 0); }
  render();
}

function showNode(a) {
  ui.query = '';
  ui.disc = a.path.disc.key;
  ui.open.add(a.path.id);
  render();
  document.getElementById(`n-${a.id}`)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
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
    record({ label: `Learned ${a.name}`, note: `${ch.xp} XP left`, follow: [{ text: 'Undo', run: () => { if (R.refund(ch, a)) { touch(ch); ui.last = null; renderResult(); render(); } } }] });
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

const act = {
  account: accountDialog,
  close: () => $('#dialog').close(),
  signin: signIn,
  signout: async () => { $('#dialog').close(); await signOut(); go(); },
  import: () => $('#file').click(),
  exportall: () => download('classless-characters.json', store.characters),
  export: () => download(fileName(current().name), current()),
  copy() { const ch = add({ ...current(), name: `${current().name} (copy)`.slice(0, 60) }); location.hash = `#/c/${ch.id}/play`; },
  delete() { dialog(`Delete ${esc(current().name)}?`, '<p>This removes the character from this device and from your account. It cannot be undone.</p><div class="dialog-end"><button data-do="close">Keep</button><button class="danger" data-do="reallydelete">Delete</button></div>'); },
  reallydelete() { const ch = current(); $('#dialog').close(); if (ch) remove(ch); location.hash = '#/'; },
  tray() { ui.tray = !ui.tray; renderTray(); render(); },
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
  score(key) { const d = R.derive(current()); check(DISCIPLINES.find((x) => x.key === key).name, d.mods[key], d.checkMode(key)); },
  skill(name) { const s = R.derive(current()).skills.find((x) => x.name === name); check(name, s.mod, s.mode); },
  save(key) { const s = R.derive(current()).saves.find((x) => x.key === key); check(`${s.name} save`, s.mod, s.mode); },
  init() { const d = R.derive(current()); check('Initiative', d.init, d.checkMode('dex')); },
  attack(i) { attack(current(), +i); },
  reroll(id) { rollAbility(current(), ABILITIES.get(id)); },
  disc(key) { ui.disc = key; ui.query = ''; render(); if (innerWidth < 700) $('#paths').scrollIntoView(); },
  idea(word) { ui.query = ui.query === word ? '' : word; render(); },
  path(id) { if (!ui.open.delete(id)) ui.open.add(id); render(); },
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
  create(data) { const ch = add({ name: data.get('name').trim(), ancestry: data.get('ancestry').trim(), origin: data.get('origin').trim(), hp: 20 }); location.hash = `#/c/${ch.id}/traits`; },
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
}

document.addEventListener('submit', (event) => {
  const name = event.target.dataset.form;
  if (!name) return;
  event.preventDefault();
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
  const [kind, key] = (event.target.dataset.input || '').split(':');
  if (kind === 'pool') { ui.pool = event.target.value; return; }
  if (kind === 'query') { ui.query = event.target.value; render(); return; }
  const ch = current();
  if (!ch) return;
  if (kind === 'field') { ch[key] = key === 'name' ? event.target.value.trim() || 'Unnamed' : event.target.value; touch(ch); }
  if (kind === 'coin') { ch.coins[key] = Math.max(0, Math.min(9999999, Math.trunc(+event.target.value) || 0)); touch(ch); }
});

document.addEventListener('change', async (event) => {
  const { change: kind, input } = event.target.dataset;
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

document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && ui.tray) act.tray(); });
addEventListener('hashchange', go);
matchMedia('(min-width: 1100px)').addEventListener('change', renderTray);

// Another tab saved, so show its version instead of overwriting it.
addEventListener('storage', (event) => { if (event.key === store.key) location.reload(); });

go();
renderTray();
startCloud((charactersChanged) => {
  if (charactersChanged) go();
  else { const old = $('.topbar'); if (old) old.outerHTML = topbar(); }
  if ($('#dialog').open && $('#dialog-title')?.textContent === 'Your saves') accountDialog();
});

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch((error) => console.error('Offline mode', error));
