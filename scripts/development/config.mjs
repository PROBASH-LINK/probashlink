import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseEnv} from 'node:util';

// The primary checkout keeps the fixed 3000 / 54328 pair. An isolated worktree preview may run beside it
// on other loopback ports; the relay, the Google callback and the app's host allow-list follow these two values.
function loopbackPort(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  if (!/^[1-9][0-9]{3,4}$/.test(raw) || Number(raw) > 65535)
    throw Error(name + ' must be a loopback port between 1024 and 65535');
  return Number(raw);
}
export const appPort = loopbackPort('PROBASHLINK_LOCAL_APP_PORT', 3000);
export const relayPort = loopbackPort('PROBASHLINK_LOCAL_RELAY_PORT', 54328);
if (appPort === relayPort) throw Error('The local app and relay ports must differ');
export const appOrigin = 'http://localhost:' + appPort;
export const relayOrigin = 'http://127.0.0.1:' + relayPort;
export const hostedOrigin = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
export const localOrigin = 'http://127.0.0.1:54321';
export function publicKey(key, upstream) {
  if (
    typeof key !== 'string' ||
    key.length > 8192 ||
    /(?:^|_)(?:placeholder|example|your|replace|changeme)(?:_|$)/i.test(key)
  )
    return false;
  if (/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key)) return true;
  const match = /^[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+$/.exec(key);
  if (!match) return false;
  try {
    const c = JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8'));
    return c.role === 'anon' && (upstream === localOrigin || c.ref === 'qxuxaymcsrjpzjserwzd');
  } catch {
    return false;
  }
}
export function connection(directory, processValues = process.env, {localOnly = false} = {}) {
  // Use Next's development precedence for the public connection and existing Google rollout switches.
  const values = {};
  const fields = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'GOOGLE_AUTH_ENABLED',
    'GOOGLE_AUTH_REQUIRE_PRECREATED_ACCOUNT',
    'UPGRADE_PREVIEW',
    'PROBASHLINK_GRAND_MASTER_USER_ID',
    'PROBASHLINK_OFFICIAL_PHONE_ID',
    'PROBASHLINK_OFFICIAL_DISPLAY_NUMBER',
  ];
  for (const file of ['.env', '.env.development', '.env.local', '.env.development.local']) {
    let parsed;
    try {
      parsed = parseEnv(readFileSync(resolve(directory, file), 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT') continue;
      throw Error('Cannot read local public Supabase configuration');
    }
    for (const k of fields) if (Object.hasOwn(parsed, k)) values[k] = parsed[k];
  }
  for (const k of fields) if (Object.hasOwn(processValues, k)) values[k] = processValues[k];
  const upstream = (values.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  // The shared public-channel component validates the approved sender and formats the link.
  const contact = /^\d{6,20}$/.test(values.PROBASHLINK_OFFICIAL_PHONE_ID ?? '') &&
    /^[+\d ()-]{7,24}$/.test(values.PROBASHLINK_OFFICIAL_DISPLAY_NUMBER ?? '') ? {
      phoneId: values.PROBASHLINK_OFFICIAL_PHONE_ID, displayNumber: values.PROBASHLINK_OFFICIAL_DISPLAY_NUMBER,
    } : {};
  const clientKey = 'sb_publishable_localdevelopmentonly00000000';
  if (localOnly && !upstream)
    return {upstream: localOrigin, key: clientKey, offline: true, googleEnabled: false, ...contact};
  if (upstream !== hostedOrigin && upstream !== localOrigin)
    throw Error(
      'Set NEXT_PUBLIC_SUPABASE_URL to the verified central Supabase origin or the local Supabase CLI at 127.0.0.1:54321'
    );
  const key = (
    values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    values.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  if (!publicKey(key, upstream))
    throw Error('A valid public Supabase publishable or anon key for the configured origin is required');
  if (localOnly && upstream === hostedOrigin)
    return {upstream, key, clientKey, publicCatalogOnly: true, googleEnabled: false, ...contact};
  return {
    upstream,
    key,
    googleEnabled: values.GOOGLE_AUTH_ENABLED === 'true' && values.UPGRADE_PREVIEW !== 'true',
    requirePrecreatedAccount: values.GOOGLE_AUTH_REQUIRE_PRECREATED_ACCOUNT === 'true',
    ...(values.PROBASHLINK_GRAND_MASTER_USER_ID ? {founderIds: values.PROBASHLINK_GRAND_MASTER_USER_ID} : {}),
    ...contact,
  };
}
export function childEnvironment(key, home, values = process.env, config = {}) {
  const env = {};
  for (const k of ['PATH', 'TMPDIR', 'LANG', 'LC_ALL', 'TZ', 'TERM', 'COLORTERM', 'NO_COLOR', 'FORCE_COLOR'])
    if (values[k]) env[k] = values[k];
  return {
    ...env,
    HOME: home,
    NODE_ENV: 'development',
    APP_ENV: 'localqa',
    // The primary loopback preview opts in explicitly. Never forward arbitrary Node options.
    ...(values.PL_MEDICAL_LOCAL_PREVIEW === '1' ? {
      PL_MEDICAL_LOCAL_PREVIEW: '1',
      ...(values.PL_MEDICAL_LOCAL_PRICE ? {PL_MEDICAL_LOCAL_PRICE: values.PL_MEDICAL_LOCAL_PRICE} : {}),
      ...(values.PL_MEDICAL_LOCAL_DOCUMENT_FEE_MINOR ? {PL_MEDICAL_LOCAL_DOCUMENT_FEE_MINOR: values.PL_MEDICAL_LOCAL_DOCUMENT_FEE_MINOR} : {}),
      // The direct bKash flow runs against the in-process simulator only; no merchant credential is ever forwarded here.
      ...(values.BKASH_MODE === 'simulator' ? {BKASH_MODE: 'simulator'} : {}),
      NODE_OPTIONS: '--max-http-header-size=65536',
    } : {}),
    APP_ORIGIN: appOrigin,
    PROBASHLINK_LOCAL_APP_PORT: String(appPort),
    PROBASHLINK_LOCAL_RELAY_PORT: String(relayPort),
    NEXT_TELEMETRY_DISABLED: '1',
    __NEXT_PROCESSED_ENV: 'true',
    GOOGLE_AUTH_ENABLED: String(config.googleEnabled === true),
    GOOGLE_AUTH_REQUIRE_PRECREATED_ACCOUNT: String(config.requirePrecreatedAccount === true),
    PROBASHLINK_LOCAL_READ_ONLY: 'true',
    ...(config.founderIds ? {PROBASHLINK_GRAND_MASTER_USER_ID: config.founderIds} : {}),
    ...(config.displayNumber ? {
      PROBASHLINK_OFFICIAL_PHONE_ID: config.phoneId,
      PROBASHLINK_OFFICIAL_DISPLAY_NUMBER: config.displayNumber,
    } : {}),
    PROBASHLINK_DATABASE_MODE: 'central',
    PROBASHLINK_CENTRAL_WRITES_ENABLED: 'false',
    PROBASHLINK_COMMUNICATION_MODE: 'central',
    PROBASHLINK_COMMUNICATION_WRITES_ENABLED: 'false',
    NEXT_PUBLIC_SUPABASE_URL: relayOrigin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: key,
  };
}
