// The browser side of cloud saves. `npm run build` bundles this file and the
// SpacetimeDB library into vendor/cloud.js.
import { UserManager, WebStorageStateStore } from 'oidc-client-ts';
import { DbConnection } from './bindings';

type Config = { host: string; database: string; authority: string; clientId: string };
export type Row = { id: string; json: string; updatedAt: number; deleted: boolean };
type Handlers = { onRows(rows: Row[]): void; onClose(): void };

export function auth({ authority, clientId }: Config) {
  const page = location.origin + location.pathname;
  const manager = new UserManager({
    authority,
    client_id: clientId,
    redirect_uri: page,
    post_logout_redirect_uri: page,
    response_type: 'code',
    scope: 'openid profile',
    userStore: new WebStorageStateStore({ store: localStorage }),
    automaticSilentRenew: false,
  });
  return {
    signIn: () => manager.signinRedirect(),
    finishSignIn: () => manager.signinRedirectCallback(),
    signOut: () => manager.removeUser(),
    // The signed-in person, or null when they need to sign in again.
    async user() {
      const user = await manager.getUser();
      if (!user) return null;
      const expires = (user.profile.exp ?? 0) * 1000;
      if (user.id_token && expires > Date.now() + 60_000) return user;
      if (!user.refresh_token) return null;
      return manager.signinSilent();
    },
  };
}

export function connect({ host, database }: Config, token: string, { onRows, onClose }: Handlers) {
  return new Promise<{ save(row: Row): Promise<void>; close(): void }>((resolve, reject) => {
    let ready = false;
    let queued = false;
    const conn = DbConnection.builder()
      .withUri(host)
      .withDatabaseName(database)
      .withToken(token)
      .onConnect((c) => {
        const send = () => {
          queued = false;
          onRows([...c.db.myCharacters.iter()]);
        };
        // One save arrives as a delete and an insert, so wait for both.
        const changed = () => {
          if (!ready || queued) return;
          queued = true;
          queueMicrotask(send);
        };
        c.db.myCharacters.onInsert(changed);
        c.db.myCharacters.onDelete(changed);
        (c.db.myCharacters as any).onUpdate?.(changed);

        c.subscriptionBuilder()
          .onApplied(() => {
            ready = true;
            send();
            resolve({ save: (row) => c.reducers.saveCharacter(row), close: () => c.disconnect() });
          })
          .onError(() => reject(new Error('Could not load saved characters')))
          .subscribe('SELECT * FROM my_characters');
      })
      .onConnectError((_ctx, error) => reject(error))
      .onDisconnect(() => {
        reject(new Error('Disconnected'));
        onClose();
      })
      .build();
    void conn;
  });
}

// Lobbies work without an account. The server gives each browser its own guest
// identity, which it keeps so that a reload puts you back in your seat.
export type Place = { code: string; title: string; online: boolean; mine: boolean; seat: string };
type LobbyHandlers = { onChange(state: any): void; onClose(): void };
export function lobbies({ host, database }: { host: string; database: string }, token: string | null, { onChange, onClose }: LobbyHandlers) {
  return new Promise<any>((resolve, reject) => {
    let ready = false;
    let queued = false;
    const conn = DbConnection.builder()
      .withUri(host)
      .withDatabaseName(database)
      .withToken(token ?? undefined)
      .onConnect((c, _identity, given) => {
        const send = () => {
          queued = false;
          onChange({ places: [...c.db.myPlaces.iter()], guests: [...c.db.myGuests.iter()], wishes: [...c.db.myWishes.iter()], parts: [...c.db.myParts.iter()], voices: [...c.db.myVoices.iter()], signals: [...c.db.mySignals.iter()] });
        };
        const changed = () => { if (ready && !queued) { queued = true; queueMicrotask(send); } };
        for (const table of [c.db.myPlaces, c.db.myGuests, c.db.myWishes, c.db.myParts, c.db.myVoices, c.db.mySignals] as any[]) { table.onInsert(changed); table.onDelete(changed); table.onUpdate?.(changed); }
        c.subscriptionBuilder()
          .onApplied(() => {
            ready = true;
            const r = c.reducers;
            resolve({
              token: given, close: () => c.disconnect(), refresh: send,
              open: (code: string, title: string) => r.openLobby({ code, title }), shut: (code: string) => r.closeLobby({ code }),
              show: (code: string, name: string, json: string) => r.showPart({ code, name, json }), done: (code: string, upto: bigint) => r.doneWith({ code, upto }),
              remove: (code: string, id: string) => r.removeSeat({ code, id }), join: (code: string, name: string) => r.joinLobby({ code, name }),
              leave: (code: string) => r.leaveLobby({ code }), wish: (code: string, json: string) => r.makeWish({ code, json }),
              here: (code: string, host: boolean) => r.stillHere({ code, host }),
              talk: (code: string, sid: string, host: boolean, muted: boolean) => r.joinVoice({ code, sid, host, muted }), hush: (sid: string) => r.leaveVoice({ sid }),
              signal: (from: string, to: string, json: string) => r.sendSignal({ from, to, json }), heard: (sid: string, upto: bigint) => r.doneSignals({ sid, upto }),
            });
          })
          .onError(() => reject(new Error('Could not reach the lobbies')))
          .subscribe(['SELECT * FROM my_places', 'SELECT * FROM my_guests', 'SELECT * FROM my_wishes', 'SELECT * FROM my_parts', 'SELECT * FROM my_voices', 'SELECT * FROM my_signals']);
      })
      .onConnectError((_ctx, error) => reject(error))
      .onDisconnect(() => { reject(new Error('Disconnected')); onClose(); })
      .build();
    void conn;
  });
}
