// Deciding together on screen: the vote, and rock paper scissors. The same
// block shows beside the dungeon and beside the world map.
import { icon } from './icons.js';
import * as V from './decide.js';

const HAND = { rock: 'g.rock', paper: 'g.paper', scissors: 'g.scissors' };

// "now" returns { world, guest, mine, g }: mine are the heroes played on this device.
export function meeting({ esc, btn, now }) {
  const names = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] || '');
  const face = (u) => icon(u.pic);
  const hero = (id) => now().world.units.find((u) => u.id === id);
  const voter = () => { const { mine, g } = now(); return mine.find((u) => u.id === g.voter) || mine.find((u) => !now().world.vote?.votes[u.id]) || mine[0] || null; };
  // Which of the heroes on this device still has to pick a hand.
  const player = () => { const { world: { hands: h }, mine } = now(); return h && !h.winner ? mine.find((u) => h.alive.includes(u.id) && !h.picks[u.id] && h.groups.find((x) => x.includes(u.id))?.length > 1) || null : null; };
  const active = () => { const { world: w, g } = now(); return !!(w && ((w.vote && !g.done.has(w.vote.n)) || (w.hands && !g.done.has(w.hands.id)))); };

  function vote() {
    const { world: w, guest, mine, g } = now(), v = w.vote;
    if (!v || g.done.has(v.n)) return '';
    const list = V.choices(w), count = V.tally(v), me = voter(), door = v.kind === 'door';
    if (v.won) {
      const go = door ? btn('towon', 'Show me the door', 'primary') : guest ? '' : `<button class="primary" data-do="map:enter:${v.won}">Go inside</button><button class="calm" data-do="map:goto:${v.won}">Travel there</button>`;
      return `<section class="meet won"><small>The party chose</small><h2>${esc(V.labelOf(w, v.won))}</h2><div class="row wrap">${go}${btn(guest ? 'metdone' : 'novote', 'Done', 'calm')}</div></section>`;
    }
    const waiting = V.waitingFor(w), tie = v.tied.length > 1;
    const faces = (id) => w.units.filter((u) => v.votes[u.id] === id).map((u) => `<i style="--hue:${u.hue}" title="${esc(u.name)}">${face(u)}</i>`).join('');
    const show = tie ? list.filter((o) => v.tied.includes(o.id)) : list;
    return `<section class="meet"><h2>${tie ? 'It is a tie' : door ? 'Which door do we open?' : 'Where do we go next?'}</h2>
      <p>${tie ? 'Change a vote, or settle it another way.' : me ? `Tap ${door ? 'a door' : 'a place'}, here or on the map.` : 'The players are choosing.'}</p>
      ${mine.length > 1 ? `<div class="chips" role="group" aria-label="Who is voting">${mine.map((u) => btn(`voter:${u.id}`, `${esc(u.name)}${v.votes[u.id] ? ' ✓' : ''}`, 'chip', ` aria-pressed="${u === me}"`)).join('')}</div>` : ''}
      <ul class="options">${show.map((o) => `<li>${btn(`vote:${o.id}`, `<span>${esc(o.name)}</span><span class="faces">${faces(o.id)}</span>${count[o.id] ? `<b>${count[o.id]}</b>` : ''}`, 'option', ` aria-pressed="${!!me && v.votes[me.id] === o.id}"${me ? '' : ' disabled'}`)}</li>`).join('')}</ul>
      ${waiting.length && !tie ? `<p class="muted">Waiting for ${esc(names(waiting.map((u) => u.name)))}.</p>` : ''}
      <div class="row wrap">${tie ? `${btn('settle', `${icon('g.fists')}<span>Rock paper scissors</span>`, 'primary with-icon')}${guest ? '' : btn('flip', 'Flip a coin', 'calm')}` : ''}
        ${guest ? '' : `${!tie && Object.keys(v.votes).length ? btn('count', 'Count the votes now', 'calm') : ''}${btn('novote', 'Stop the vote', 'quiet')}`}</div></section>`;
  }

  function hands() {
    const { world: w, guest, g } = now(), h = w.hands;
    if (!h || g.done.has(h.id)) return '';
    const me = player(), shown = (id) => h.shown.find((s) => s.id === id);
    const chip = (id) => {
      const u = hero(id); if (!u) return '';
      const s = shown(id), ready = h.picks[id];
      return `<div class="duelist${s?.out ? ' out' : ''}${id === h.winner ? ' champ' : ''}" style="--hue:${u.hue}">${face(u)}<strong>${esc(u.name)}</strong><span class="hand">${ready ? '<em>Ready</em>' : s ? `${icon(HAND[s.hand])}<em>${V.HANDS[s.hand]}</em>` : '<em>…</em>'}</span></div>`;
    };
    const own = (x) => x.some((id) => now().mine.some((u) => u.id === id));
    const pairs = h.winner ? [] : [...h.groups].sort((x, y) => own(y) - own(x)), losers = h.all.filter((id) => !h.alive.includes(id));
    const slow = guest || h.winner ? [] : h.groups.filter((x) => x.length > 1).flat().filter((id) => !h.picks[id] && !now().mine.some((u) => u.id === id));
    return `<section class="meet"><h2>${h.winner ? `${esc(hero(h.winner)?.name || 'Somebody')} wins!` : 'Rock paper scissors'}</h2>
      ${h.winner ? `<div class="duel">${chip(h.winner)}</div>` : ''}
      ${h.all.length > 3 && !h.winner ? `<p class="muted">Round ${h.round}. The last one standing wins.</p>` : ''}
      ${me ? `<p>${now().mine.length > 1 ? `<b>${esc(me.name)}</b>, pick one.` : 'Pick one.'} Nobody sees it until everyone has picked.</p><div class="throw">${Object.entries(V.HANDS).map(([k, n]) => btn(`throw:${me.id}:${k}`, `${icon(HAND[k])}<strong>${n}</strong>`, `tile hand-${k}`)).join('')}</div>` : ''}
      ${pairs.map((x) => `<div class="duel">${x.map(chip).join('<span class="versus">against</span>')}${x.length < 2 ? '<small>Through to the next round</small>' : ''}</div>`).join('')}
      ${losers.length ? `<h3>Out</h3><div class="duel lost">${losers.map(chip).join('')}</div>` : ''}
      <div class="row wrap">${h.winner ? `${btn(guest ? 'metdone' : 'nohands', 'Done', 'primary')}${btn('rematch', 'Play again', 'calm')}` : guest ? '' : `${slow.map((id) => btn(`skip:${id}`, `Skip ${esc(hero(id)?.name || '')}`, 'quiet')).join('')}${btn('nohands', 'Stop', 'quiet')}`}</div></section>`;
  }

  // The buttons that start something.
  function begin(places = '') {
    const { world: w, g } = now(), team = V.party(w);
    if (w.mode === 'fight') return '<p class="muted">You can vote and play again after the fight.</p>';
    if (team.length < 2) return '';
    const inn = new Set(g.duel || team.map((u) => u.id)), n = team.filter((u) => inn.has(u.id)).length;
    return `${(!w.vote || w.vote.won) ? `<h3>Decide together</h3><div class="row wrap">${V.options(w, 'door').length ? btn('startvote', `${icon('g.vote')}<span>Vote on a door</span>`, 'calm with-icon') : ''}${places}</div>` : ''}
      ${!w.hands || w.hands.winner ? `<h3>Rock paper scissors</h3><div class="chips" role="group" aria-label="Who plays">${team.map((u) => btn(`duel:${u.id}`, esc(u.name), 'chip', ` aria-pressed="${inn.has(u.id)}"`)).join('')}</div>
      <p class="muted">${n < 2 ? 'Choose at least two.' : n === 2 ? 'One against one.' : n === 3 ? 'All three at once, until one is left.' : `${n} players in pairs. Winners go on until one is left.`}</p>
      <div class="row">${btn('starthands', `${icon('g.fists')}<span>Play</span>`, 'primary with-icon', n < 2 ? ' disabled' : '')}</div>` : ''}`;
  }
  // Changes when something new is put to the party, and stays the same until then.
  const topic = () => { const { world: w, g } = now(); return !w ? '' : [w.vote && !g.done.has(w.vote.n) && `v${w.vote.n}`, w.hands && !g.done.has(w.hands.id) && `h${w.hands.id}`].filter(Boolean).join(); };
  return { topic, voter, player, active, begin, block: () => (now().world ? hands() + vote() : ''),
    // The one line for the map: what this person still has to do.
    line() {
      const { world: w, g } = now();
      if (!active()) return '';
      if (player()) return '<p>Rock, paper or scissors?</p>';
      const v = w.vote;
      if (!v || g.done.has(v.n)) return '';
      if (v.won) return `<p>The party chose: <b>${esc(V.labelOf(w, v.won))}</b></p>`;
      const me = voter();
      if (v.tied.length > 1) return '<p>The vote is a tie.</p>';
      return me && !v.votes[me.id] ? `<p><b>Vote:</b> tap ${v.kind === 'door' ? 'the door you want to open' : 'where you want to go'}.</p>` : `<p>Waiting for ${V.waitingFor(w).length} more ${V.waitingFor(w).length === 1 ? 'vote' : 'votes'}.</p>`;
    },
    // Rings and numbers for the map.
    marks() { const { world: w, g } = now(), v = w?.vote; if (!v || g.done.has(v.n) || (v.won && v.kind === 'place')) return []; const n = V.tally(v), me = voter(); return V.choices(w).filter((o) => (v.won ? o.id === v.won : !v.tied.length || v.tied.includes(o.id))).map((o) => ({ id: o.id, x: o.x, y: o.y, n: v.won ? 0 : n[o.id] || 0, mine: v.won || (me && v.votes[me.id] === o.id) })); },
  };
}
