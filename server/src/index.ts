// Cloud saves for Classless. Characters are stored as JSON, and each player can
// only ever read or write their own.
import { schema, table, t, SenderError } from 'spacetimedb/server';
import { CLIENT_ID, ISSUER } from './settings';

const MAX_CHARACTERS = 200;
const MAX_JSON = 100_000;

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

const spacetimedb = schema({ character });
export default spacetimedb;

export const onConnect = spacetimedb.clientConnected((ctx) => {
  if (!CLIENT_ID) return; // local testing only
  const jwt = ctx.senderAuth.jwt;
  if (!jwt || jwt.issuer !== ISSUER || !jwt.audience.includes(CLIENT_ID)) throw new SenderError('Please sign in');
});

export const myCharacters = spacetimedb.view(
  { name: 'my_characters', public: true },
  t.array(character.rowType),
  (ctx) => [...ctx.db.character.owner.filter(ctx.sender)]
);

export const saveCharacter = spacetimedb.reducer(
  { id: t.string(), json: t.string(), updatedAt: t.f64(), deleted: t.bool() },
  (ctx, { id, json, updatedAt, deleted }) => {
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
