import {withResponseCapability} from '@/lib/ai-center/response-capability';
import {selectedAi} from '@/lib/ai-center/selection';
import { runWhatsAppAgent } from '@/lib/ai-center/whatsapp-agent';
import { createHash } from 'node:crypto';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders, readJson, textField } from '@/lib/security/http';
import { requireAiOwner, type AiContext } from '@/lib/ai-center/server';
import { AiInputError, collections, isCollection, positiveId, publicSettings, publicSettingKeys, recordValues, secretKeys, type AiRecord, type Collection, type SecretKey } from '@/lib/ai-center/schema';
import { credentialStatus, saveCredential } from '@/lib/ai-center/credentials';
import { availableModels,availableOpenAiModels } from '@/lib/ai-center/provider';
import { runPlayground } from '@/lib/ai-center/playground';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Params = { params: Promise<{ resource: string }> };
const json = (value: unknown) => Response.json(value, { headers: privateHeaders });
function fail(error: unknown) { return accessFailure(error instanceof AiInputError ? new AccessError(400, error.message) : error); }
function projection(resource: Collection) { const c = collections[resource]; return `id,${Object.keys(c.fields).join(',')}${c.active ? ',is_active' : ''}`; }
function version(row: AiRecord, resource: Collection) { return createHash('sha256').update(JSON.stringify(projection(resource).split(',').map(key => row[key] ?? null))).digest('hex'); }
async function settings(context: AiContext) {
  const { data, error } = await context.db.from('ai_settings').select('key,value').in('key', [...publicSettingKeys]);
  if (error) throw new AccessError(503, 'AI_SETTINGS_UNAVAILABLE');
  return publicSettings(data || []);
}
export async function GET(request: Request, { params }: Params) {
  try {
    const context = await requireAiOwner(request); const { resource } = await params;
    if (isCollection(resource)) {
      const { data, error } = await context.db.from(collections[resource].table).select(projection(resource)).order('id', { ascending: false }).limit(1001);
      if (error) throw new AccessError(503, 'AI_DATA_UNAVAILABLE');
      if ((data?.length || 0) > 1000 || JSON.stringify(data).length > 1_000_000) throw new AccessError(409, 'AI_COLLECTION_LIMIT');
      const rows = data as unknown as AiRecord[];
      return json({ rows: rows.map(row => ({ ...row, _version: version(row, resource) })) });
    }
    if (resource === 'settings') return json({ settings: await settings(context), ...await credentialStatus(context) });
    if (resource === 'operations') return json(withResponseCapability(await context.channel('operations',{operation:'status'})));
    if (resource === 'channels') return json(await context.channel('status'));
    if (resource === 'whatsapp-health') return json(await context.channel('whatsapp-health'));
    if (resource === 'conversations') return json(await context.channel('conversations'));
    if (resource === 'models') {const ai=await selectedAi(context);return json({models:ai.provider==='openai'?await availableOpenAiModels(ai.key):await availableModels(ai.key)});}
    throw new AccessError(404, 'AI_RESOURCE_NOT_FOUND');
  } catch (error) { return fail(error); }
}
export async function POST(request: Request, { params }: Params) {
  try {
    const context = await requireAiOwner(request); const { resource } = await params; const body = await readJson(request, 80_000);
    if (resource === 'operations') {
      if (!['settings','staff-rule','accept','enroll','consent','visit','visit-outcome','conversion','approve-knowledge'].includes(String(body.operation)) || !body.data || typeof body.data !== 'object' || Array.isArray(body.data) || JSON.stringify(body.data).length>6000) throw new AiInputError('INVALID_FIELDS');
      return json(withResponseCapability(await context.channel('operations',{operation:body.operation,data:body.data})));
    }
    if (resource === 'whatsapp-agent') return json(await runWhatsAppAgent(context,body));
    if (resource === 'playground') return json(await runPlayground(context, body));
    if (resource === 'inspect-channels') return json(await context.channel('inspect'));
    if (resource === 'facebook-setup-apply' || resource === 'whatsapp-setup-inspect' || resource === 'whatsapp-setup-apply') return json(await context.channel(resource));
    if (resource === 'notification-templates' || resource === 'notification-templates-create') return json(await context.channel(resource));
    if (resource === 'process-queue') return json(await context.channel('drain'));
    if (!isCollection(resource)) throw new AccessError(404, 'AI_RESOURCE_NOT_FOUND');
    const values = recordValues(resource, body);
    const { data, error } = await context.db.from(collections[resource].table).insert(values).select(projection(resource)).single();
    if (error || !data) throw new AccessError(503, 'AI_SAVE_FAILED');
    const row = data as unknown as AiRecord;
    return json({ row: { ...row, _version: version(row, resource) } });
  } catch (error) { return fail(error); }
}
export async function PATCH(request: Request, { params }: Params) {
  try {
    const context = await requireAiOwner(request); const { resource } = await params; const body = await readJson(request, 80_000);
    if (resource === 'channels') {
      if (Object.keys(body).some(key => !['channel','enabled'].includes(key)) || !['whatsapp','facebook_1','facebook_2'].includes(String(body.channel)) || typeof body.enabled !== 'boolean') throw new AiInputError('INVALID_CHANNEL');
      return json(await context.channel('mode',body));
    }
    if (resource === 'takeover') {
      if (Object.keys(body).some(key => !['id','active'].includes(key)) || !/^[a-f0-9-]{36}$/.test(String(body.id)) || typeof body.active !== 'boolean') throw new AiInputError('INVALID_CONVERSATION');
      return json(await context.channel('takeover',body));
    }
    if (resource === 'settings') {
      if (Object.keys(body).length !== 2 || !(publicSettingKeys as readonly unknown[]).includes(body.key)) throw new AiInputError('INVALID_SETTING');
      const key = body.key as typeof publicSettingKeys[number]; const value = textField(body.value, 150);
      if (key === 'ai_provider' && !['openai','gemini'].includes(value)) throw new AiInputError('INVALID_SETTING');
      if (key === 'openai_model' && value !== 'gpt-6.1-sol') throw new AiInputError('INVALID_MODEL');
      if (key === 'training_mode' && !['true','false'].includes(value)) throw new AiInputError('INVALID_SETTING');
      if (key === 'gemini_model' && !/^gemini-[\w.-]{1,100}$/.test(value)) throw new AiInputError('INVALID_MODEL');
      if ((key === 'wa_phone_id' || key === 'wa_business_account_id') && !/^\d{5,30}$/.test(value)) throw new AiInputError('INVALID_SETTING');
      const { error } = await context.db.from('ai_settings').upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
      if (error) throw new AccessError(503, 'AI_SAVE_FAILED');
      return json({ success: true });
    }
    if (resource === 'credentials') {
      if (Object.keys(body).length !== 2 || !(secretKeys as readonly unknown[]).includes(body.key)) throw new AiInputError('INVALID_SETTING');
      const value = textField(body.value, 4096);
      if (value.length < 16 || /\s/.test(value)) throw new AiInputError('INVALID_CREDENTIAL');
      await saveCredential(context, body.key as SecretKey, value);
      return json({ success: true });
    }
    if (!isCollection(resource)) throw new AccessError(404, 'AI_RESOURCE_NOT_FOUND');
    const id = positiveId(body.id); const expected = textField(body.version, 64);
    if (!body.values || typeof body.values !== 'object' || Array.isArray(body.values) || Object.keys(body).some(key => !['id','version','values'].includes(key))) throw new AiInputError('INVALID_FIELDS');
    const values = recordValues(resource, body.values as Record<string, unknown>, true);
    const { data: current, error } = await context.db.from(collections[resource].table).select(projection(resource)).eq('id', id).maybeSingle();
    if (error) throw new AccessError(503, 'AI_DATA_UNAVAILABLE');
    const row = current as unknown as AiRecord | null;
    if (!row || version(row, resource) !== expected) throw new AccessError(409, 'AI_RECORD_CHANGED');
    let query = context.db.from(collections[resource].table).update(values).eq('id', id);
    for (const key of projection(resource).split(',').filter(key => key !== 'id')) query = row[key] == null ? query.is(key, null) : query.eq(key, row[key]);
    const result = await query.select(projection(resource)).maybeSingle();
    if (result.error) throw new AccessError(503, 'AI_SAVE_FAILED');
    if (!result.data) throw new AccessError(409, 'AI_RECORD_CHANGED');
    const next = result.data as unknown as AiRecord;
    return json({ row: { ...next, _version: version(next, resource) } });
  } catch (error) { return fail(error); }
}
// Defense in depth when the handler is invoked independently of the proxy.
export async function DELETE() {
  return Response.json({ error: 'DATA_DELETION_DISABLED', message: 'এই ওয়েবসাইটে তথ্য মুছে ফেলা বন্ধ।' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
}
