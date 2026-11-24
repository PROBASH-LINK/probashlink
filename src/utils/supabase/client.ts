import { createBrowserClient } from '@supabase/ssr';
import { ownerAuthFetch, ownerPilotOrigin, validPilotConfig } from '@/lib/security/owner-pilot';
import { browserSupabaseEndpoint, publicAuthConfiguration } from '@/lib/security/public-auth-config';

async function readConfiguration() {
  const response = await fetch('/api/auth/config', { cache: 'no-store',signal:AbortSignal.timeout(10000) });
  if (!response.ok) throw Error('AUTH_NOT_CONFIGURED');
  const config = await response.json();
  if (config.preview && (config.url !== ownerPilotOrigin || !validPilotConfig({ publishableKey: config.key }) ||
      !/^alislah-preview-\d{4,5}-auth$/.test(config.cookieName))) throw Error('AUTH_NOT_CONFIGURED');
  if (!config.preview) publicAuthConfiguration({url: config.url, anonKey: config.key});
  return config;
}
// Public transport configuration only; session, membership and role are never cached here.
let configuration: ReturnType<typeof readConfiguration> | undefined;
export function authClientConfiguration() {
  configuration ??= readConfiguration().catch(error => { configuration = undefined; throw error; });
  return configuration;
}
async function configuredClient() {
  const config = await authClientConfiguration();
  const bundledEndpoint = browserSupabaseEndpoint(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '') ?? '',
    window.location.host,
  );
  return createBrowserClient(config.url, config.key, {
    // Share one refresh/lock owner with the production data client. The preview
    // uses a different project/transport and must never share that singleton.
    isSingleton: !config.preview && config.url === bundledEndpoint.url && config.cookieName === bundledEndpoint.cookieName &&
      config.key === (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()),
    cookieOptions: config.cookieName ? { name: config.cookieName, sameSite: 'lax' } : undefined,
    auth: { detectSessionInUrl: false, persistSession: true, autoRefreshToken: true },
    global: config.preview ? { fetch: ownerAuthFetch(fetch, config.whatsappLogin === true) } : undefined,
  });
}
let client: ReturnType<typeof configuredClient> | undefined;
export function createClient() {
  client ??= configuredClient().catch(error => { client = undefined; throw error; });
  return client;
}
