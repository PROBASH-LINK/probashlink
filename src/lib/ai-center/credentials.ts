import 'server-only';
import { AccessError } from '@/lib/security/access';
import type { AiContext } from './server';
import { secretKeys, type SecretKey } from './schema';
const envKeys: Record<SecretKey, string> = { gemini_api_key: 'GEMINI_API_KEY', ultramsg_token: 'ULTRAMSG_TOKEN', wa_token: 'WHATSAPP_ACCESS_TOKEN', wa_verify_token: 'WHATSAPP_VERIFY_TOKEN', fb_verify_token: 'FACEBOOK_VERIFY_TOKEN', fb_page_token_1: 'FACEBOOK_PAGE_ACCESS_TOKEN', fb_page_token_2: 'FACEBOOK_PAGE_ACCESS_TOKEN_2', wa_app_secret: 'META_WHATSAPP_APP_SECRET', meta_app_secret: 'META_FACEBOOK_APP_SECRET', ultramsg_webhook_relay_secret: 'ULTRAMSG_WEBHOOK_RELAY_SECRET' };
/** Existing settings are protected by verified-owner RLS. Never return values to UI. */
export async function credentials(context: AiContext) {
  const { data, error } = await context.db.from('ai_settings').select('key,value').in('key', [...secretKeys]);
  if (error) throw new AccessError(503, 'AI_SETTINGS_UNAVAILABLE');
  const stored = Object.fromEntries((data || []).map(row => [row.key, row.value]));
  return Object.fromEntries(secretKeys.map(key => [key, process.env[envKeys[key]] || stored[key] || ''])) as Record<SecretKey, string>;
}
export async function credentialStatus(context: AiContext) {
  const [values, live] = await Promise.all([credentials(context),context.channel('credential-status')]);
  return { configured: {...Object.fromEntries(secretKeys.map(key => [key, Boolean(values[key] || live.configured?.[key])])),openai_api_key:Boolean(process.env.OPENAI_API_KEY)}, editable: true, managed: [...(live.managed||[]),'openai_api_key'] as string[] };
}
export async function saveCredential(context: AiContext, key: SecretKey, value: string) {
  const live=await context.channel('credential-status');
  if (process.env[envKeys[key]] || live.managed?.includes(key)) throw new AccessError(409, 'USE_HOSTING_SECRET_SETTINGS');
  const { error } = await context.db.from('ai_settings').upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict:'key' });
  if(error)throw new AccessError(503,'AI_SAVE_FAILED');
}
