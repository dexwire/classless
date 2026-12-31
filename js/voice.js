// Voice chat. Sound goes straight from browser to browser. The lobby only
// passes the short notes two browsers need to find each other.
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const PREFS = 'classless.voice';

const prefs = (() => { try { return { ptt: false, volume: {}, ok: false, ...JSON.parse(localStorage.getItem(PREFS)) }; } catch { return { ptt: false, volume: {}, ok: false }; } })();
const remember = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* only for this visit then */ } };

export const voice = { on: false, busy: false, muted: false, listening: false, held: false, error: '', people: [], talking: new Set(), prefs };

let link = null, code = '', host = false, sid = '', mic = null, sound = null, timer = null, heardUpTo = 0n;
let rows = [], waiting = [], hooks = {};
const peers = new Map();
const meters = new Map();
export const setVoiceHooks = (h) => { hooks = h; };
const tell = () => hooks.changed?.();
const newSid = () => crypto.randomUUID().replaceAll('-', '');
const live = (s) => peers.get(s)?.pc?.connectionState === 'connected';

function list() {
  voice.people = rows.filter((v) => v.code === code).map((v) => ({ ...v, me: v.sid === sid, state: !voice.on || v.sid === sid ? '' : live(v.sid) ? 'on' : peers.get(v.sid)?.tries > 3 ? 'blocked' : 'connecting' }));
}

// ---------- Joining and leaving ----------

export async function joinVoice(quiet = false) {
  if (voice.on || voice.busy || !link) return;
  Object.assign(voice, { busy: true, error: '' });
  tell();
  let stream = null;
  if (!quiet) {
    try {
      if (!navigator.mediaDevices) throw new Error('no microphone support');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (error) {
      console.warn('Microphone', error);
      Object.assign(voice, { busy: false, error: error.name === 'NotAllowedError' ? 'This page may not use your microphone yet. Allow it in your browser’s settings for this site, or just listen.' : 'No microphone was found. Plug one in, or just listen.' });
      tell();
      return;
    }
  }
  if (!link) { stream?.getTracks().forEach((t) => t.stop()); voice.busy = false; tell(); return; }
  mic = stream;
  sid = newSid();
  heardUpTo = 0n;
  sound ||= new (window.AudioContext || window.webkitAudioContext)();
  sound.resume().catch(() => {});
  if (mic) {
    meter(sid, mic);
    mic.getAudioTracks()[0].onended = () => { voice.error = 'Your microphone was unplugged or taken by another app.'; leaveVoice(true); };
  }
  Object.assign(voice, { on: true, busy: false, muted: !mic, listening: !mic, held: false });
  gate();
  try { await link.talk(code, sid, host, voice.muted); } catch (error) { console.error('Voice', error); voice.error = 'Could not join the voice chat. Try again.'; leaveVoice(true); return; }
  clearInterval(timer);
  timer = setInterval(listen, 120);
  sync();
}
export function leaveVoice(keepError = false) {
  const was = sid;
  clearInterval(timer);
  for (const s of [...peers.keys()]) drop(s);
  mic?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  meters.clear();
  mic = null; sid = ''; waiting = [];
  if (was) link?.hush(was).catch(() => {});
  Object.assign(voice, { on: false, busy: false, held: false, talking: new Set() });
  if (!keepError) voice.error = '';
  list();
  hooks.talking?.(voice.talking);
  tell();
}

// ---------- Microphone ----------

function gate() { const open = voice.on && !voice.muted && (!prefs.ptt || voice.held); mic?.getAudioTracks().forEach((t) => { t.enabled = open; }); }
export function mute(on = !voice.muted) {
  if (!voice.on || voice.listening) return;
  voice.muted = on;
  gate();
  link?.talk(code, sid, host, on).catch(() => {});
  tell();
}
export function hold(on) { if (!voice.on || !prefs.ptt || voice.held === on) return; voice.held = on; gate(); hooks.held?.(on); }
export function setPtt(on) { prefs.ptt = on; voice.held = false; if (on && voice.muted) mute(false); remember(); gate(); tell(); }
export function setVolume(id, value) { prefs.volume[id] = value; remember(); for (const p of peers.values()) if (p.id === id && p.audio) p.audio.volume = value; }
export const agree = () => { prefs.ok = true; remember(); };

function meter(key, stream) {
  try {
    const ear = sound.createAnalyser();
    ear.fftSize = 512;
    const source = sound.createMediaStreamSource(stream);
    source.connect(ear);
    meters.set(key, { ear, source, data: new Float32Array(ear.fftSize), last: 0 });
  } catch (error) { console.warn('No level meter', error); }
}
function listen() {
  const now = performance.now(), talking = new Set();
  for (const [key, m] of meters) {
    m.ear.getFloatTimeDomainData(m.data);
    let sum = 0;
    for (const x of m.data) sum += x * x;
    if (Math.sqrt(sum / m.data.length) > 0.012) m.last = now;
    if (m.last && now - m.last < 380) { const v = rows.find((r) => r.sid === key); if (v) talking.add(v.id); }
  }
  if (talking.size === voice.talking.size && [...talking].every((x) => voice.talking.has(x))) return;
  voice.talking = talking;
  hooks.talking?.(talking);
}

// ---------- One line to each other person ----------

// Of any two people, the one whose id sorts first makes the call.
const caller = (other) => sid < other;
const send = (to, note) => { const s = [sid, to, JSON.stringify(note)]; if (link) link.signal(...s).catch(() => { if (!link) waiting.push(s); }); else waiting.push(s); };

function line(p) {
  p.pc?.close();
  const pc = new RTCPeerConnection({ iceServers: STUN });
  Object.assign(p, { pc, early: [] });
  const g = p.gen;
  pc.onicecandidate = (e) => { if (e.candidate && p.pc === pc) send(p.sid, { g, ice: e.candidate.toJSON() }); };
  pc.ontrack = (e) => {
    const stream = e.streams[0] || new MediaStream([e.track]);
    p.audio ||= Object.assign(document.createElement('audio'), { autoplay: true });
    p.audio.setAttribute('playsinline', '');
    p.audio.hidden = true;
    p.audio.srcObject = stream;
    p.audio.volume = prefs.volume[p.id] ?? 1;
    document.body.append(p.audio);
    p.audio.play().catch(() => { voice.error = 'Tap anywhere to hear the others.'; addEventListener('pointerdown', () => { voice.error = ''; p.audio?.play().catch(() => {}); tell(); }, { once: true }); tell(); });
    meters.delete(p.sid);
    meter(p.sid, stream);
  };
  pc.onconnectionstatechange = () => {
    if (p.pc !== pc) return;
    if (pc.connectionState === 'connected') { p.tries = 0; clearTimeout(p.timer); }
    if (pc.connectionState === 'failed') again(p);
    list(); tell();
  };
  if (mic) for (const t of mic.getAudioTracks()) pc.addTrack(t, mic);
  else if (caller(p.sid)) pc.addTransceiver('audio', { direction: 'recvonly' });
  // A call that never gets anywhere does not always say that it failed.
  clearTimeout(p.timer);
  p.timer = setTimeout(() => { if (p.pc === pc && pc.connectionState !== 'connected') again(p); }, 15000);
  return pc;
}
async function call(p) {
  p.gen = newSid().slice(0, 8);
  const pc = line(p);
  try {
    await pc.setLocalDescription(await pc.createOffer());
    if (p.pc === pc) send(p.sid, { g: p.gen, sdp: pc.localDescription.toJSON() });
  } catch (error) { console.error('Voice call', error); }
}
function again(p) {
  p.tries += 1;
  clearTimeout(p.timer);
  // Quick at first, then every half minute in case a network changes.
  p.timer = setTimeout(() => { if (!peers.has(p.sid) || p.pc?.connectionState === 'connected') return; if (caller(p.sid)) call(p); else { send(p.sid, { again: 1 }); again(p); } }, p.tries > 3 ? 30000 : p.tries * 1500);
  list(); tell();
}
function drop(s) {
  const p = peers.get(s);
  if (!p) return;
  peers.delete(s); meters.delete(s);
  clearTimeout(p.timer); clearTimeout(p.gone);
  p.pc?.close();
  if (p.audio) { p.audio.srcObject = null; p.audio.remove(); }
}
async function read(from, note) {
  const p = peers.get(from);
  if (!p) return;
  if (note.again) { if (caller(from) && p.pc?.connectionState !== 'connected') call(p); return; }
  if (note.sdp?.type === 'offer' && !caller(from)) {
    p.gen = String(note.g);
    const pc = line(p);
    p.early = p.ahead.filter((x) => x.g === note.g).map((x) => x.ice);
    p.ahead = [];
    await pc.setRemoteDescription(note.sdp);
    await pc.setLocalDescription(await pc.createAnswer());
    if (p.pc !== pc) return;
    send(from, { g: p.gen, sdp: pc.localDescription.toJSON() });
  } else if (note.g !== p.gen) { if (note.ice && !caller(from)) p.ahead = [...p.ahead, note].slice(-40); return; }
  else if (note.sdp?.type === 'answer' && caller(from)) await p.pc.setRemoteDescription(note.sdp);
  else if (note.ice) { if (p.pc.remoteDescription) await p.pc.addIceCandidate(note.ice); else p.early.push(note.ice); return; }
  for (const ice of p.early.splice(0)) await p.pc.addIceCandidate(ice);
}

// ---------- News from the lobby ----------

let order = Promise.resolve();
function sync() {
  if (voice.on) {
    const here = rows.filter((v) => v.code === code && v.sid !== sid);
    for (const v of here) {
      const p = peers.get(v.sid);
      if (p) { clearTimeout(p.gone); p.gone = 0; continue; }
      const fresh = { sid: v.sid, id: v.id, tries: 0, pc: null, early: [], ahead: [], gen: '', timer: 0, gone: 0 };
      peers.set(v.sid, fresh);
      if (caller(v.sid)) call(fresh);
      else fresh.timer = setTimeout(() => again(fresh), 8000);
    }
    // Somebody's connection to the lobby can blink while their voice still works.
    for (const p of peers.values()) if (!p.gone && !here.some((v) => v.sid === p.sid)) p.gone = setTimeout(() => { drop(p.sid); list(); tell(); }, here.some((v) => v.id === p.id) || p.pc?.connectionState !== 'connected' ? 0 : 8000);
  }
  list();
  tell();
}
export function voiceNews(news) {
  rows = news.voices;
  sync();
  if (!voice.on) return;
  const notes = news.signals.filter((s) => s.to === sid && s.n > heardUpTo).sort((a, b) => (a.n < b.n ? -1 : 1));
  for (const s of notes) { heardUpTo = s.n; order = order.then(() => read(s.from, JSON.parse(s.json))).catch((error) => console.warn('Voice note', error)); }
  if (notes.length) link?.heard(sid, heardUpTo).catch(() => {});
}
// The lobby connection came up, dropped, or moved to another game.
export async function voiceLink(l, where = '', asHost = false) {
  const moved = l && voice.on && (where !== code || asHost !== host);
  if (moved) leaveVoice();
  link = l;
  if (!l) return;
  code = where; host = asHost;
  if (!voice.on) return;
  await l.talk(code, sid, host, voice.muted).catch((error) => console.warn('Voice', error));
  for (const s of waiting.splice(0)) l.signal(...s).catch(() => {});
}
