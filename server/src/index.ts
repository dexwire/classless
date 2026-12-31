// The server side of Classless. Characters are stored as JSON, and each player
// can only ever read or write their own. Lobbies pass a dungeon master's game to
// the players who joined it, and what the players want to do back again.
import { schema, table, t, SenderError } from 'spacetimedb/server';
import { CLIENT_ID, ISSUER } from './settings';

const MAX_CHARACTERS = 200;
const MAX_JSON = 100_000;
const MAX_PART = 600_000;
const MAX_LOBBIES = 10;
const MAX_SEATS = 12;
const MAX_WAITING = 60;
const MAX_SIGNAL = 20_000;
const MAX_SIGNALS = 300;

const character = table(
  { name: 'character' },
  {
    key: t.string().primaryKey(), // owner and id together, so ids never collide between players
    owner: t.identity().index('btree'),
    id: t.string(),
    json: t.string(),
    updatedAt: t.f64(),
    deleted: t.bool(),
  }
);

const lobby = table(
  { name: 'lobby' },
  { code: t.string().primaryKey(), host: t.identity().index('btree'), title: t.string(), online: t.bool(), updatedAt: t.f64() }
);
// One row for each person who joined. "id" is what the dungeon master sees, so
// players never learn each other's identity.
const seat = table(
  { name: 'seat' },
  { key: t.string().primaryKey(), code: t.string().index('btree'), who: t.identity().index('btree'), id: t.string(), name: t.string(), online: t.bool(), out: t.bool() }
);
// The game as players may see it, in a few parts so that only what changed is sent.
const part = table(
  { name: 'part' },
  { key: t.string().primaryKey(), code: t.string().index('btree'), name: t.string(), json: t.string(), n: t.f64() }
);
const wish = table(
  { name: 'wish' },
  { n: t.u64().primaryKey().autoInc(), code: t.string().index('btree'), seat: t.string(), json: t.string() }
);

// Which connection holds which chair. After a reload the new connection can open
// before the old one closes, and the old one must not mark the person as gone.
const presence = table(
  { name: 'presence' },
  { conn: t.string().primaryKey(), who: t.identity().index('btree'), code: t.string(), host: t.bool() }
);
// Who is in the voice chat, and the notes two browsers swap to find each other.
// The sound itself goes straight between them and never comes here.
const voice = table(
  { name: 'voice' },
  { sid: t.string().primaryKey(), code: t.string().index('btree'), who: t.identity().index('btree'), conn: t.string().index('btree'), id: t.string(), name: t.string(), muted: t.bool() }
);
const signal = table(
  { name: 'signal' },
  { n: t.u64().primaryKey().autoInc(), to: t.string().index('btree'), from: t.string(), json: t.string() }
);

const spacetimedb = schema({ character, lobby, seat, part, wish, presence, voice, signal });
export default spacetimedb;

type Ctx = any;
const connOf = (ctx: Ctx): string => ctx.connectionId?.toHexString() ?? '';
const arrive = (ctx: Ctx, code: string, host: boolean) => {
  const conn = connOf(ctx);
  if (!conn) return;
  const row = { conn, who: ctx.sender, code, host };
  if (ctx.db.presence.conn.find(conn)) ctx.db.presence.conn.update(row);
  else ctx.db.presence.insert(row);
};
const hangUp = (ctx: Ctx, v: any) => {
  for (const s of [...ctx.db.signal.to.filter(v.sid)]) ctx.db.signal.n.delete(s.n);
  ctx.db.voice.sid.delete(v.sid);
};
export const onDisconnect = spacetimedb.clientDisconnected((ctx: Ctx) => {
  const conn = connOf(ctx), was = ctx.db.presence.conn.find(conn);
  for (const v of [...ctx.db.voice.conn.filter(conn)]) hangUp(ctx, v);
  if (!was) return;
  ctx.db.presence.conn.delete(conn);
  for (const p of ctx.db.presence.who.filter(ctx.sender)) if (p.code === was.code && p.host === was.host) return;
  if (was.host) {
    const l = ctx.db.lobby.code.find(was.code);
    if (l && l.host.isEqual(ctx.sender)) ctx.db.lobby.code.update({ ...l, online: false });
  } else {
    const s = ctx.db.seat.key.find(seatKey(ctx, was.code));
    if (s) ctx.db.seat.key.update({ ...s, online: false });
  }
});

// ---------- Characters ----------

export const myCharacters = spacetimedb.view(
  { name: 'my_characters', public: true },
  t.array(character.rowType),
  (ctx) => [...ctx.db.character.owner.filter(ctx.sender)]
);

export const saveCharacter = spacetimedb.reducer(
  { id: t.string(), json: t.string(), updatedAt: t.f64(), deleted: t.bool() },
  (ctx, { id, json, updatedAt, deleted }) => {
    // Guests can play in lobbies, but keeping characters online needs an account.
    const jwt = ctx.senderAuth.jwt;
    if (!CLIENT_ID || !jwt || jwt.issuer !== ISSUER || !jwt.audience.includes(CLIENT_ID)) throw new SenderError('Please sign in');
    if (!/^[\w-]{1,40}$/.test(id)) throw new SenderError('Bad character id');
    if (json.length > MAX_JSON) throw new SenderError('This character is too large to save');
    if (!Number.isFinite(updatedAt)) throw new SenderError('Bad time');
    const key = `${ctx.sender.toHexString()}:${id}`;
    const row = { key, owner: ctx.sender, id, json: deleted ? '' : json, updatedAt, deleted };
    const old = ctx.db.character.key.find(key);
    if (old) {
      // A device that was offline never overwrites a newer version.
      if (old.updatedAt < updatedAt) ctx.db.character.key.update(row);
      return;
    }
    let count = 0;
    for (const _ of ctx.db.character.owner.filter(ctx.sender)) count += 1;
    if (count >= MAX_CHARACTERS) throw new SenderError(`You can save up to ${MAX_CHARACTERS} characters`);
    ctx.db.character.insert(row);
  }
);

// ---------- Lobbies ----------

const now = (ctx: Ctx) => Number(ctx.timestamp.microsSinceUnixEpoch / 1000n);
const seatKey = (ctx: Ctx, code: string) => `${code}:${ctx.sender.toHexString()}`;
const hosted = (ctx: Ctx, code: string) => {
  const l = ctx.db.lobby.code.find(code);
  if (!l || !l.host.isEqual(ctx.sender)) throw new SenderError('This is not your lobby');
  return l;
};
const clear = (ctx: Ctx, code: string) => {
  for (const s of [...ctx.db.seat.code.filter(code)]) ctx.db.seat.key.delete(s.key);
  for (const p of [...ctx.db.part.code.filter(code)]) ctx.db.part.key.delete(p.key);
  for (const w of [...ctx.db.wish.code.filter(code)]) ctx.db.wish.n.delete(w.n);
  for (const v of [...ctx.db.voice.code.filter(code)]) hangUp(ctx, v);
  ctx.db.lobby.code.delete(code);
};

export const openLobby = spacetimedb.reducer({ code: t.string(), title: t.string() }, (ctx, { code, title }) => {
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new SenderError('Bad lobby code');
  const row = { code, host: ctx.sender, title: title.slice(0, 60), online: true, updatedAt: now(ctx) };
  const old = ctx.db.lobby.code.find(code);
  if (old && !old.host.isEqual(ctx.sender)) throw new SenderError('That code is taken');
  arrive(ctx, code, true);
  if (old) {
    ctx.db.lobby.code.update(row);
    return;
  }
  // Only the newest lobbies of each dungeon master are kept.
  const mine = [...ctx.db.lobby.host.filter(ctx.sender)].sort((a, b) => a.updatedAt - b.updatedAt);
  while (mine.length >= MAX_LOBBIES) clear(ctx, mine.shift()!.code);
  ctx.db.lobby.insert(row);
});
export const closeLobby = spacetimedb.reducer({ code: t.string() }, (ctx, { code }) => { hosted(ctx, code); clear(ctx, code); });

export const showPart = spacetimedb.reducer({ code: t.string(), name: t.string(), json: t.string() }, (ctx, { code, name, json }) => {
  const l = hosted(ctx, code);
  if (!['map', 'live', 'sheets'].includes(name) || json.length > MAX_PART) throw new SenderError('That is too much to send');
  const key = `${code}:${name}`;
  const old = ctx.db.part.key.find(key);
  if (old) ctx.db.part.key.update({ ...old, json, n: old.n + 1 });
  else ctx.db.part.insert({ key, code, name, json, n: 1 });
  if (now(ctx) - l.updatedAt > 60_000) ctx.db.lobby.code.update({ ...l, updatedAt: now(ctx), online: true });
});
export const doneWith = spacetimedb.reducer({ code: t.string(), upto: t.u64() }, (ctx, { code, upto }) => {
  hosted(ctx, code);
  for (const w of [...ctx.db.wish.code.filter(code)]) if (w.n <= upto) ctx.db.wish.n.delete(w.n);
});
export const removeSeat = spacetimedb.reducer({ code: t.string(), id: t.string() }, (ctx, { code, id }) => {
  hosted(ctx, code);
  for (const s of [...ctx.db.seat.code.filter(code)]) if (s.id === id) ctx.db.seat.key.update({ ...s, out: true, online: false });
  for (const v of [...ctx.db.voice.code.filter(code)]) if (v.id === id) hangUp(ctx, v);
});

export const joinLobby = spacetimedb.reducer({ code: t.string(), name: t.string() }, (ctx, { code, name }) => {
  if (!ctx.db.lobby.code.find(code)) throw new SenderError('No game uses that code. Check it with your dungeon master.');
  const key = seatKey(ctx, code);
  const old = ctx.db.seat.key.find(key);
  if (old?.out) throw new SenderError('The dungeon master has removed you from this game.');
  if (old) { ctx.db.seat.key.update({ ...old, name: name.slice(0, 60), online: true }); arrive(ctx, code, false); return; }
  const others = [...ctx.db.seat.code.filter(code)];
  if (others.filter((s) => !s.out).length >= MAX_SEATS || others.length >= 60) throw new SenderError('This game is full.');
  ctx.db.seat.insert({ key, code, who: ctx.sender, id: ctx.newUuidV4().toString().replaceAll('-', ''), name: name.slice(0, 60), online: true, out: false });
  arrive(ctx, code, false);
});
export const leaveLobby = spacetimedb.reducer({ code: t.string() }, (ctx, { code }) => {
  const s = ctx.db.seat.key.find(seatKey(ctx, code));
  if (!s || s.out) return;
  for (const v of [...ctx.db.voice.code.filter(code)]) if (v.id === s.id) hangUp(ctx, v);
  ctx.db.seat.key.delete(s.key);
});
// Sent now and then, so a phone that slept finds out if its line is dead, and
// everybody else sees who is really here.
export const stillHere = spacetimedb.reducer({ code: t.string(), host: t.bool() }, (ctx, { code, host }) => {
  if (host) {
    const l = hosted(ctx, code);
    if (!l.online) ctx.db.lobby.code.update({ ...l, online: true });
  } else {
    const s = ctx.db.seat.key.find(seatKey(ctx, code));
    if (!s || s.out) throw new SenderError('You are not in this game');
    if (!s.online) ctx.db.seat.key.update({ ...s, online: true });
  }
  arrive(ctx, code, host);
});
export const makeWish = spacetimedb.reducer({ code: t.string(), json: t.string() }, (ctx, { code, json }) => {
  const s = ctx.db.seat.key.find(seatKey(ctx, code));
  if (!s || s.out) throw new SenderError('You are not in this game');
  if (json.length > MAX_JSON) throw new SenderError('That is too much to send');
  let waiting = 0;
  for (const w of ctx.db.wish.code.filter(code)) if (w.seat === s.id) waiting += 1;
  if (waiting >= MAX_WAITING) throw new SenderError('Wait for the dungeon master to catch up');
  ctx.db.wish.insert({ n: 0n, code, seat: s.id, json });
});

// ---------- Voice ----------

export const joinVoice = spacetimedb.reducer({ code: t.string(), sid: t.string(), host: t.bool(), muted: t.bool() }, (ctx, { code, sid, host, muted }) => {
  if (!/^[a-z0-9]{16,40}$/.test(sid)) throw new SenderError('Bad voice id');
  let id = 'dm', name = 'Dungeon master';
  if (host) hosted(ctx, code);
  else {
    const s = ctx.db.seat.key.find(seatKey(ctx, code));
    if (!s || s.out) throw new SenderError('You are not in this game');
    id = s.id; name = s.name;
  }
  const row = { sid, code, who: ctx.sender, conn: connOf(ctx), id, name, muted };
  const old = ctx.db.voice.sid.find(sid);
  if (old) {
    if (!old.who.isEqual(ctx.sender) || old.code !== code) throw new SenderError('Bad voice id');
    ctx.db.voice.sid.update(row);
    return;
  }
  // One voice per chair. A new one replaces what a closed tab left behind.
  for (const v of [...ctx.db.voice.code.filter(code)]) if (v.id === id) hangUp(ctx, v);
  ctx.db.voice.insert(row);
});
const myVoice = (ctx: Ctx, sid: string) => {
  const v = ctx.db.voice.sid.find(sid);
  if (!v || !v.who.isEqual(ctx.sender)) throw new SenderError('You are not in the voice chat');
  return v;
};
export const leaveVoice = spacetimedb.reducer({ sid: t.string() }, (ctx, { sid }) => { hangUp(ctx, myVoice(ctx, sid)); });
export const sendSignal = spacetimedb.reducer({ from: t.string(), to: t.string(), json: t.string() }, (ctx, { from, to, json }) => {
  const me = myVoice(ctx, from), other = ctx.db.voice.sid.find(to);
  if (!other || other.code !== me.code) return;
  if (json.length > MAX_SIGNAL || [...ctx.db.signal.to.filter(to)].length >= MAX_SIGNALS) throw new SenderError('That is too much to send');
  ctx.db.signal.insert({ n: 0n, to, from, json });
});
export const doneSignals = spacetimedb.reducer({ sid: t.string(), upto: t.u64() }, (ctx, { sid, upto }) => {
  myVoice(ctx, sid);
  for (const s of [...ctx.db.signal.to.filter(sid)]) if (s.n <= upto) ctx.db.signal.n.delete(s.n);
});

const Speaker = t.object('Speaker', { sid: t.string(), code: t.string(), id: t.string(), name: t.string(), muted: t.bool() });
export const myVoices = spacetimedb.view({ name: 'my_voices', public: true }, t.array(Speaker), (ctx) => {
  const codes = new Set<string>();
  for (const l of ctx.db.lobby.host.filter(ctx.sender)) codes.add(l.code);
  for (const s of ctx.db.seat.who.filter(ctx.sender)) if (!s.out) codes.add(s.code);
  const found = [];
  for (const code of codes) for (const v of ctx.db.voice.code.filter(code)) found.push({ sid: v.sid, code: v.code, id: v.id, name: v.name, muted: v.muted });
  return found;
});
export const mySignals = spacetimedb.view({ name: 'my_signals', public: true }, t.array(signal.rowType), (ctx) => {
  const found = [];
  for (const v of ctx.db.voice.who.filter(ctx.sender)) found.push(...ctx.db.signal.to.filter(v.sid));
  return found;
});

// ---------- What each person sees ----------

// Each person sees only the lobbies they run or sit in.
const Place = t.object('Place', { code: t.string(), title: t.string(), online: t.bool(), mine: t.bool(), seat: t.string() });
export const myPlaces = spacetimedb.view({ name: 'my_places', public: true }, t.array(Place), (ctx) => {
  const found = [];
  for (const l of ctx.db.lobby.host.filter(ctx.sender)) found.push({ code: l.code, title: l.title, online: l.online, mine: true, seat: '' });
  for (const s of ctx.db.seat.who.filter(ctx.sender)) {
    const l = !s.out && ctx.db.lobby.code.find(s.code);
    if (l) found.push({ code: l.code, title: l.title, online: l.online, mine: false, seat: s.id });
  }
  return found;
});
const Guest = t.object('Guest', { code: t.string(), id: t.string(), name: t.string(), online: t.bool() });
export const myGuests = spacetimedb.view({ name: 'my_guests', public: true }, t.array(Guest), (ctx) => {
  const found = [];
  for (const l of ctx.db.lobby.host.filter(ctx.sender)) for (const s of ctx.db.seat.code.filter(l.code)) if (!s.out) found.push({ code: s.code, id: s.id, name: s.name, online: s.online });
  return found;
});
export const myWishes = spacetimedb.view({ name: 'my_wishes', public: true }, t.array(wish.rowType), (ctx) => {
  const found = [];
  for (const l of ctx.db.lobby.host.filter(ctx.sender)) found.push(...ctx.db.wish.code.filter(l.code));
  return found;
});
export const myParts = spacetimedb.view({ name: 'my_parts', public: true }, t.array(part.rowType), (ctx) => {
  const found = [];
  for (const s of ctx.db.seat.who.filter(ctx.sender)) if (!s.out) found.push(...ctx.db.part.code.filter(s.code));
  return found;
});
