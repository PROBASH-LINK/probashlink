import 'server-only';
import { sendUltraMessage } from './ultramsg-provider';
import { createClient } from '@supabase/supabase-js';
import { normalizePhone } from '@/lib/phone';
import { loginTemplate } from './joining-templates';

export function notificationServiceClient(signal?: AbortSignal) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || process.env.APP_ENV === 'isolated') throw Error('NOTIFICATION_SERVER_NOT_CONFIGURED');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: {
    fetch: (input, init) => fetch(input, { ...init, redirect: 'error', cache: 'no-store', signal: signal || AbortSignal.timeout(10000) }),
  } });
}

export function loginHookFields(payload: Record<string, unknown>) {
  const user = payload.user as { id?: unknown; phone?: unknown; is_anonymous?: unknown } | undefined;
  const sms = payload.sms as { otp?: unknown } | undefined;
  if (!user || user.is_anonymous === true || typeof user.id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(user.id) || typeof user.phone !== 'string' || typeof sms?.otp !== 'string' || !/^\d{6}$/.test(sms.otp)) throw Error('INVALID_AUTH_EVENT');
  const phone = normalizePhone(user.phone);
  if (!/^[1-9][0-9]{7,14}$/.test(phone) || user.phone.includes('@')) throw Error('INVALID_AUTH_EVENT');
  return { userId: user.id, phone, otp: sms.otp };
}

// Authorization comes from the current Auth account and verified membership,
// never from editable user_metadata or merely knowing a legacy staff phone.
export async function assertLoginRecipient(userId: string, phone: string, signal?: AbortSignal) {
  const client = notificationServiceClient(signal);
  const [{ data: { user }, error }, { data: memberships, error: mappingError }] = await Promise.all([
    client.auth.admin.getUserById(userId),
    client.from('app_memberships').select('organization_id,portal,legacy_table,legacy_id,permissions').eq('user_id', userId).eq('active', true).not('verified_at', 'is', null),
  ]);
  if (error || !user || user.is_anonymous || normalizePhone(user.phone || '') !== phone) throw Error('LOGIN_RECIPIENT_NOT_ALLOWED');
  if (mappingError || memberships?.length !== 1) throw Error('LOGIN_RECIPIENT_NOT_ALLOWED');
  const member = memberships[0];
  const allowed = { staff_list: 'management', agent_list: 'agent', remote_staff_list: 'remote' } as const;
  const table = member.legacy_table as keyof typeof allowed;
  if (!Object.hasOwn(allowed, table) || member.portal !== allowed[table] || !member.permissions?.includes(`portal.${member.portal}`)) throw Error('LOGIN_RECIPIENT_NOT_ALLOWED');
  const [{ data: org, error: orgError }, { data: record, error: recordError }] = await Promise.all([
    client.from('app_organizations').select('id').eq('id', member.organization_id).eq('active', true).maybeSingle(),
    client.from(table).select(table === 'staff_list' ? 'phone' : 'whatsapp_number,mobile_number,status').eq('id', member.legacy_id).maybeSingle(),
  ]);
  const row = record as unknown as Record<string, unknown> | null;
  if (orgError || !org || recordError || !row || (table !== 'staff_list' && row.status !== 'Approved') || normalizePhone(String(table === 'staff_list' ? row.phone : row.whatsapp_number || row.mobile_number || '')) !== phone) throw Error('LOGIN_RECIPIENT_NOT_ALLOWED');
}

type Template = { name?: string; language?: string; status?: string; category?: string; components?: Array<{ type?: string; buttons?: Array<{ type?: string; otp_type?: string; url?: string }> }> };
export function configuredLoginTemplate() {
  const name = process.env.WHATSAPP_AUTH_TEMPLATE_NAME || loginTemplate.name;
  const language = process.env.WHATSAPP_AUTH_TEMPLATE_LANGUAGE || loginTemplate.language;
  if (!/^[a-z0-9_]{1,512}$/.test(name) || !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language)) throw Error('META_AUTH_NOT_CONFIGURED');
  return { name, language };
}
export function approvedLoginTemplate(value: Template) {
  const template = configuredLoginTemplate();
  return value.name === template.name && value.language === template.language && value.status === 'APPROVED' && value.category === 'AUTHENTICATION'
    && value.components?.some(component => component.type === 'BUTTONS' && component.buttons?.length === 1 && component.buttons.some(button =>
      (button.type === 'OTP' && button.otp_type === 'COPY_CODE') || (button.type === 'URL' && button.url?.startsWith('https://www.whatsapp.com/otp/code/'))));
}
export function loginTemplatePayload(phone: string, otp: string) {
  if (!/^[1-9][0-9]{7,14}$/.test(phone) || !/^\d{6}$/.test(otp)) throw Error('INVALID_AUTH_EVENT');
  const template = configuredLoginTemplate();
  return { messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, type: 'template', template: {
    name: template.name, language: { code: template.language }, components: [
      { type: 'body', parameters: [{ type: 'text', text: otp }] },
      { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: otp }] },
    ],
  } };
}
export async function deliverLoginCode(phone: string, otp: string, signal = AbortSignal.timeout(4000)) {
  if (process.env.WHATSAPP_AUTH_PROVIDER === 'ultramsg') {
    if (!/^[1-9][0-9]{7,14}$/.test(phone) || !/^\d{6}$/.test(otp)) throw Error('INVALID_AUTH_EVENT');
    await sendUltraMessage({ instance: process.env.ULTRAMSG_INSTANCE_ID || '', token: process.env.ULTRAMSG_TOKEN || '' }, phone, { text: `AL ISLAH login code: ${otp}. Do not share this code with anyone.` }, signal);
    return;
  }
  const token = process.env.WHATSAPP_ACCESS_TOKEN, phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID, version = process.env.META_GRAPH_API_VERSION || 'v22.0';
  if (!token || !/^\d{5,30}$/.test(phoneId || '') || !/^\d{5,30}$/.test(waba || '') || !/^v\d+\.0$/.test(version)) throw Error('META_AUTH_NOT_CONFIGURED');
  const base = `https://graph.facebook.com/${version}`;
  const options = { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, redirect: 'error' as const, cache: 'no-store' as const };
  const template = configuredLoginTemplate();
  const inventory = await fetch(`${base}/${waba}/message_templates?name=${template.name}&fields=name,status,category,language,components&limit=100`, { ...options, signal });
  if (!inventory.ok) throw Error('META_TEMPLATE_UNAVAILABLE');
  const templates = await inventory.json();
  if (!Array.isArray(templates.data) || !templates.data.some(approvedLoginTemplate)) throw Error('META_AUTH_TEMPLATE_NOT_APPROVED');
  // No retry: a timeout after POST may mean the provider already accepted it.
  // OTPs are never written into the chat/outbox, logs, URLs or API responses.
  signal.throwIfAborted();
  const response = await fetch(`${base}/${phoneId}/messages`, { ...options, method: 'POST', signal, body: JSON.stringify(loginTemplatePayload(phone, otp)) });
  if (!response.ok) throw Error('META_AUTH_SEND_FAILED');
  const result = await response.json();
  if (typeof result.messages?.[0]?.id !== 'string') throw Error('META_AUTH_SEND_UNKNOWN');
}
