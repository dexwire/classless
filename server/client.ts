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
        // One transaction can change several rows, so report them together.
        const changed = () => {
          if (!ready || queued) return;
          queued = true;
          queueMicrotask(send);
        };
        c.db.myCharacters.onInsert(changed);
        c.db.myCharacters.onUpdate(changed);
        c.db.myCharacters.onDelete(changed);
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
