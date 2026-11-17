import 'server-only';
import { readFile } from 'node:fs/promises';
import { headers } from 'next/headers';
import { ownerPilotOrigin, ownerPilotEmail, validPilotConfig } from './owner-pilot';
import { publicAuthConfiguration } from './public-auth-config';

export async function authConfiguration(host?: string) {
  const requestHost = host ?? (await headers()).get('host') ?? '';
  const preview = process.env.NODE_ENV === 'development' && process.env.APP_ENV === 'isolated' &&
    /^127\.0\.0\.1:\d{4,5}$/.test(requestHost) && Boolean(process.env.OWNER_AUTH_CONFIG);
  if (preview) {
    const config: unknown = JSON.parse(await readFile(process.env.OWNER_AUTH_CONFIG!, 'utf8'));
    if (!validPilotConfig(config)) throw Error('PREVIEW_AUTH_NOT_CONFIGURED');
    const port = requestHost.split(':')[1];
    return { url: ownerPilotOrigin, key: config.publishableKey, preview: true, whatsappLoginReady: (config as { whatsappLoginReady?: boolean }).whatsappLoginReady === true,
      cookieName: `alislah-preview-${port}-auth`, organizationCookie: `alislah-preview-${port}-organization` };
  }
  const {url, key} = publicAuthConfiguration({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  return { url, key, preview: false, cookieName: undefined, organizationCookie: 'organization_id' };
}

export async function configuredIdentityAllowed(user: { email?: string; email_confirmed_at?: string; phone_confirmed_at?: string }) {
  const config = await authConfiguration();
  return !config.preview || Boolean(user.phone_confirmed_at) || (user.email?.toLowerCase() === ownerPilotEmail && Boolean(user.email_confirmed_at));
}
