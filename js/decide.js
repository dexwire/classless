// Deciding things together: votes on a door or a place, and rock paper scissors.
// The dungeon master's device counts and keeps the picks secret until all are in.
import { num, str } from './store.js';

export const HANDS = { rock: 'Rock', paper: 'Paper', scissors: 'Scissors' };
const BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
export const party = (w) => w.units.filter((u) => u.kind === 'hero' && !u.out);
// Nobody waits for a player whose phone is off.
const present = (w) => party(w).filter((u) => !w.away?.includes(u.owner));
const nameOf = (w, id) => w.units.find((u) => u.id === id)?.name || 'Somebody';
const idOr = (v) => (/^[\w-]{1,40}$/.test(v) ? v : null);

// ---------- Votes ----------

const SIDES = { n: 'north', s: 'south', e: 'east', w: 'west' }, ACROSS = { n: 's', s: 'n', e: 'w', w: 'e' };
export function options(w, kind, among = null) {
  if (kind === 'place') return (w.atlas?.sites || []).flatMap((s) => [s, ...(s.town?.sites || [])]).filter((s) => s.k !== 'label' && (!among || among.includes(s.id))).map((s) => ({ id: s.id, name: s.name || 'That place', x: s.x, y: s.y }));
  const seen = new Set(w.rooms.filter((r) => r.seen).map((r) => r.id));
  return w.doors.filter((d) => d.state !== 'open' && !d.hidden && (seen.has(d.from) || seen.has(d.to))).map((d) => { const near = seen.has(d.from), room = w.rooms.find((r) => r.id === (near ? d.from : d.to)); return { id: d.id, name: `The ${SIDES[near ? d.dir : ACROSS[d.dir]]} door of ${room?.name || 'this room'}`, x: d.x, y: d.y }; });
}
export const choices = (w) => (w.vote ? options(w, w.vote.kind, w.vote.among) : []);
export const labelOf = (w, id) => choices(w).find((o) => o.id === id)?.name || 'Somewhere else';
export const waitingFor = (w) => (w.vote && !w.vote.won ? present(w).filter((u) => !w.vote.votes[u.id]) : []);
export function tally(vote) { const n = {}; for (const t of Object.values(vote?.votes || {})) n[t] = (n[t] || 0) + 1; return n; }

// Does this group have to agree before a door opens?
export const mustAgree = (w) => w.auto.votes && w.mode === 'explore' && new Set(present(w).map((u) => u.owner || 'here')).size > 1;

export function startVote(w, say, kind, by, among = null) {
  if (w.vote && !w.vote.won) return 'There is already a vote going on.';
  if (w.mode === 'fight') return 'Finish the fight first.';
  if (kind !== 'place' && kind !== 'door') return 'You cannot vote on that.';
  if (options(w, kind, among).length < (kind === 'place' ? 2 : 1)) return kind === 'place' ? 'Choose at least two places.' : 'There are no closed doors here.';
  w.n += 1;
  w.vote = { n: w.n, kind, among: kind === 'place' ? among : null, votes: {}, tied: [], won: null, by: by?.name || 'The dungeon master' };
  say(w, '', kind === 'place' ? 'Vote: where do we go next?' : 'Vote: which door do we open?', { tone: 'good' });
  return '';
}
export function castVote(w, say, u, target) {
  const v = w.vote;
  if (!v || v.won) return 'There is no vote right now.';
  if (!choices(w).some((o) => o.id === target)) return v.kind === 'door' ? 'Tap a closed door.' : 'Tap a place on the map.';
  if (v.tied.length && !v.tied.includes(target)) return 'It is between the ones that are tied.';
  v.votes[u.id] = target;
  if (!waitingFor(w).length) return countVote(w, say);
  return '';
}
export function countVote(w, say) {
  const v = w.vote;
  if (!v || v.won) return 'There is no vote right now.';
  const n = tally(v), most = Math.max(0, ...Object.values(n)), top = Object.keys(n).filter((k) => n[k] === most);
  if (!top.length) return 'Nobody has voted yet.';
  if (top.length > 1) { v.tied = top; say(w, '', `It is a tie between ${top.map((t) => labelOf(w, t)).join(' and ')}.`, { tone: 'miss' }); return ''; }
  win(w, say, top[0], `${most} of ${Object.keys(v.votes).length} votes`);
  return '';
}
function win(w, say, target, how) {
  const v = w.vote, spot = choices(w).find((o) => o.id === target);
  Object.assign(v, { won: target, tied: [] });
  if (v.kind === 'door') w.agreed = target;
  say(w, '', `The party chose: ${spot?.name || 'a way on'}${how ? ` (${how})` : ''}.`, { tone: 'good', ...(v.kind === 'door' && spot ? { fx: { k: 'ping', x: spot.x, y: spot.y, hue: 90 } } : {}) });
}
export function flipVote(w, say) { const t = w.vote?.tied; if (!t?.length) return 'There is no tie.'; win(w, say, t[Math.floor(Math.random() * t.length)], 'by the flip of a coin'); return ''; }

// Doors that were opened some other way are no longer worth voting on.
export function tidy(w) {
  const v = w.vote;
  if (!v) return;
  const left = new Set(choices(w).map((o) => o.id));
  if (!left.size || (v.won && v.kind === 'door' && !left.has(v.won))) { Object.assign(w, { vote: null, agreed: null }); return; }
  for (const [id, t] of Object.entries(v.votes)) if (!left.has(t)) delete v.votes[id];
  v.tied = v.tied.filter((t) => left.has(t));
  if (v.tied.length < 2) v.tied = [];
}

// ---------- Rock paper scissors ----------

const mix = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Two or three play each other at once. A bigger crowd plays in pairs, or
// nobody would ever be knocked out.
function pairUp(list) {
  if (list.length < 4) return [list];
  const a = mix(list), out = [];
  while (a.length) out.push(a.splice(0, 2));
  return out;
}
export function startHands(w, say, ids, why = '') {
  const who = party(w).filter((u) => ids.includes(u.id)).map((u) => u.id);
  if (who.length < 2) return 'It takes at least two players.';
  if (w.mode === 'fight') return 'Finish the fight first.';
  if (w.hands && !w.hands.winner) return 'There is already a game going on.';
  w.n += 1;
  w.hands = { id: w.n, round: 1, all: who, alive: who, groups: pairUp(who), picks: {}, shown: [], winner: null, why };
  say(w, '', `Rock paper scissors: ${who.map((id) => nameOf(w, id)).join(', ')}.`, { tone: 'good' });
  return '';
}
export function pickHand(w, say, u, hand) {
  const h = w.hands;
  if (!h || h.winner) return 'Nobody is playing right now.';
  if (!Object.hasOwn(HANDS, hand)) return 'Pick rock, paper or scissors.';
  const group = h.groups.find((x) => x.includes(u.id));
  if (!group || !h.alive.includes(u.id)) return 'You are out of this one.';
  if (group.length < 2) return 'You are through to the next round.';
  if (h.picks[u.id]) return 'You have picked already.';
  h.picks[u.id] = hand;
  if (group.every((id) => h.picks[id])) reveal(w, say, group);
  return '';
}
function reveal(w, say, group) {
  const h = w.hands, kinds = new Set(group.map((id) => h.picks[id]));
  let out = [];
  if (kinds.size === 2) out = group.filter((id) => [...kinds].some((k) => BEATS[k] === h.picks[id]));
  h.shown = [...h.shown.filter((s) => !group.includes(s.id)), ...group.map((id) => ({ id, hand: h.picks[id], out: out.includes(id) }))];
  const line = group.map((id) => `${nameOf(w, id)}: ${HANDS[h.picks[id]].toLowerCase()}`).join(', ');
  for (const id of group) delete h.picks[id];
  if (!out.length) { say(w, '', `${line}. A draw, so go again.`, { tone: 'miss' }); return; }
  h.alive = h.alive.filter((id) => !out.includes(id));
  h.groups = h.groups.map((x) => x.filter((id) => !out.includes(id))).filter((x) => x.length);
  say(w, '', `${line}. ${out.map((id) => nameOf(w, id)).join(' and ')} ${out.length > 1 ? 'are' : 'is'} out.`, { tone: 'miss' });
  settle(w, say);
}
function settle(w, say) {
  const h = w.hands;
  if (h.alive.length === 1) {
    [h.winner] = h.alive;
    say(w, nameOf(w, h.winner), 'wins rock paper scissors!', { tone: 'good' });
    if (h.why === 'vote' && w.vote?.tied.length) win(w, say, w.vote.votes[h.winner], `because ${nameOf(w, h.winner)} won`);
  } else if (h.groups.every((x) => x.length === 1)) { h.round += 1; h.groups = pairUp(h.alive); }
}
// Everybody who voted for one of the tied choices plays, and the winner's choice counts.
export const settleByHands = (w, say) => (w.vote?.tied.length ? startHands(w, say, Object.keys(w.vote.votes).filter((id) => w.vote.tied.includes(w.vote.votes[id])), 'vote') : 'There is no tie.');

// Somebody left the party, so nobody should wait for them.
export function forget(w, say, id) {
  if (w.vote) { delete w.vote.votes[id]; if (!w.vote.won && !w.vote.tied.length && Object.keys(w.vote.votes).length && !waitingFor(w).some((u) => u.id !== id)) countVote(w, say); }
  const h = w.hands;
  if (!h || h.winner || !h.alive.includes(id)) return;
  h.alive = h.alive.filter((x) => x !== id);
  h.groups = h.groups.map((x) => x.filter((y) => y !== id)).filter((x) => x.length);
  delete h.picks[id];
  if (!h.alive.length) { w.hands = null; return; }
  const ready = h.groups.find((x) => x.length > 1 && x.every((y) => h.picks[y]));
  if (ready) reveal(w, say, ready); else settle(w, say);
}

// What players see: who is ready, never what they picked.
export const hideHands = (h) => (h ? { ...h, picks: Object.fromEntries(Object.keys(h.picks).map((id) => [id, 'ready'])) } : null);

export function cleanDecisions(raw, units) {
  const ids = new Set(units.map((u) => u.id)), known = (list) => (Array.isArray(list) ? list.filter((id) => ids.has(id)).slice(0, 12) : []);
  const v = raw.vote, h = raw.hands;
  const votes = v && typeof v.votes === 'object' ? Object.fromEntries(Object.entries(v.votes || {}).filter(([id, t]) => ids.has(id) && idOr(t))) : {};
  const alive = known(h?.alive);
  return {
    agreed: idOr(raw.agreed),
    vote: v && ['door', 'place'].includes(v.kind) ? { n: num(v.n, 0, 1e12), kind: v.kind, among: Array.isArray(v.among) ? v.among.map(idOr).filter(Boolean).slice(0, 40) : null, votes, tied: (Array.isArray(v.tied) ? v.tied : []).map(idOr).filter(Boolean).slice(0, 12), won: idOr(v.won), by: str(v.by, 60) } : null,
    hands: h && alive.length ? { id: num(h.id, 0, 1e12), round: num(h.round, 1, 99), all: known(h.all), alive, groups: (Array.isArray(h.groups) ? h.groups : []).map(known).filter((x) => x.length).slice(0, 8), picks: Object.fromEntries(Object.entries(h.picks || {}).filter(([id, k]) => ids.has(id) && (Object.hasOwn(HANDS, k) || k === 'ready'))), shown: (Array.isArray(h.shown) ? h.shown : []).filter((s) => ids.has(s?.id) && Object.hasOwn(HANDS, s.hand)).slice(0, 12).map((s) => ({ id: s.id, hand: s.hand, out: !!s.out })), winner: ids.has(h.winner) ? h.winner : null, why: h.why === 'vote' ? 'vote' : '' } : null,
  };
}
