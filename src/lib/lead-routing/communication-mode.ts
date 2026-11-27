/** Communications can move to Central independently of the ERP databases. */
export function centralCommunicationEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const mode = env.PROBASHLINK_COMMUNICATION_MODE;
  return mode === 'central' || (mode === undefined && env.PROBASHLINK_DATABASE_MODE === 'central');
}

export function centralRoutingReadEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return centralCommunicationEnabled(env) && env.PROBASHLINK_MASTER_ROUTING_READ === 'enabled';
}

/** The isolated npm dev demo connects only to the disposable local RPC fixture. */
export function localCommunicationDemo(env: NodeJS.ProcessEnv = process.env) {
  return env.NODE_ENV === 'development' && env.APP_ENV === 'localqa' && !env.VERCEL && !env.VERCEL_ENV &&
    env.PROBASHLINK_COMMUNICATION_DEMO === 'true' && env.APP_ORIGIN === 'http://localhost:3000';
}

export const communicationFixtureOrigin = 'http://127.0.0.1:39808';

export function communicationWritesEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (!centralCommunicationEnabled(env)) return false;
  const enabled = env.PROBASHLINK_COMMUNICATION_WRITES_ENABLED;
  return enabled === 'true' || (enabled === undefined && env.PROBASHLINK_DATABASE_MODE === 'central' &&
    env.PROBASHLINK_CENTRAL_WRITES_ENABLED === 'true');
}

/**
 * Only the local launcher's loopback Supabase relay can stand in for the hosted origin on reviewed reads.
 * The primary checkout pins 127.0.0.1:54328 with the app on localhost:3000; an isolated worktree preview
 * declares its own loopback pair through PROBASHLINK_LOCAL_RELAY_PORT / PROBASHLINK_LOCAL_APP_PORT.
 */
export function isLocalReadRelay(url: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV !== 'development' || env.APP_ENV !== 'localqa' || env.PROBASHLINK_LOCAL_READ_ONLY !== 'true' ||
    env.VERCEL || env.VERCEL_ENV) return false;
  const relayPort = /^http:\/\/127\.0\.0\.1:(\d{4,5})$/.exec(url)?.[1];
  const appPort = /^http:\/\/localhost:(\d{4,5})$/.exec(env.APP_ORIGIN ?? '')?.[1];
  return relayPort !== undefined && appPort !== undefined &&
    relayPort === (env.PROBASHLINK_LOCAL_RELAY_PORT || '54328') && appPort === (env.PROBASHLINK_LOCAL_APP_PORT || '3000');
}
