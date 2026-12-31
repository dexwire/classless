// Online saves. They switch on when clientId is filled in with the client ID
// from SpacetimeAuth (see README.md). The client ID is not a secret.
export const CLOUD = {
  host: 'https://maincloud.spacetimedb.com',
  database: 'classlesscrawler',
  authority: 'https://auth.spacetimedb.com/oidc',
  clientId: '',
};
