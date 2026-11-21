import { officialPage } from './marketplace-messenger.ts';

type Data = Record<string, unknown>;
type Rpc = (name: string, args: Data) => Promise<unknown>;
type Call = (url: string, init: RequestInit) => Promise<unknown>;

function object(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
}

function metaId(value: unknown): string {
  const id = Number.isSafeInteger(value) ? String(value) : value;
  if (typeof id !== 'string' || !/^\d{5,30}$/.test(id)) throw Error('INVALID_LEAD_ADS_ID');
  return id;
}

// Only called after the Page callback authenticates the raw body and validates every entry.
export async function receiveLeadAds(envelope: {entry: unknown[]}, env: (key: string) => string | undefined,
  rpc: Rpc, call: Call): Promise<void> {
  for (const raw of envelope.entry) {
    const entry = object(raw);
    if (entry.id !== officialPage) throw Error('WRONG_LEAD_ADS_PAGE');
    if (!Array.isArray(entry.changes)) continue;
    for (const rawChange of entry.changes) {
      const change = object(rawChange);
      if (change.field !== 'leadgen') continue;
      const value = object(change.value);
      if (metaId(value.page_id) !== officialPage) throw Error('WRONG_LEAD_ADS_PAGE');
      const ids = {p_page: officialPage, p_form: metaId(value.form_id), p_lead: metaId(value.leadgen_id)};
      const policy = await rpc('app_marketplace_lead_ads_form', ids);
      if (policy === null) continue; // Disabled, unknown or already imported.
      const fields = object(policy).fields;
      if (!Array.isArray(fields) || !fields.every(key => typeof key === 'string')) throw Error('INVALID_LEAD_ADS_FORM');
      const token = env('PROBASHLINK_MARKETPLACE_PAGE_TOKEN');
      if (!token) throw Error('LEAD_ADS_PAGE_TOKEN_REQUIRED');
      const url = new URL('https://graph.facebook.com/v26.0/' + ids.p_lead);
      url.searchParams.set('fields', 'id,form_id,created_time,field_data,custom_disclaimer_responses');
      const lead = object(await call(url.href, {method:'GET',headers:{Authorization:'Bearer '+token}}));
      if (metaId(lead.id) !== ids.p_lead || metaId(lead.form_id) !== ids.p_form ||
          typeof lead.created_time !== 'string' || !Number.isFinite(Date.parse(lead.created_time)) ||
          !Array.isArray(lead.field_data)) throw Error('LEAD_ADS_RECORD_MISMATCH');

      const answers: Record<string, string[]> = Object.create(null);
      for (const rawField of lead.field_data) {
        const {name, values} = object(rawField);
        if (typeof name !== 'string' || !fields.includes(name)) continue;
        if (!Array.isArray(values) || values.length > 16 ||
            !values.every(v => typeof v === 'string' && v.length <= 2000)) throw Error('INVALID_LEAD_ADS_ANSWER');
        answers[name] = values;
      }
      const checks: Record<string, boolean> = Object.create(null);
      const disclosures = lead.custom_disclaimer_responses ?? [];
      if (!Array.isArray(disclosures)) throw Error('INVALID_LEAD_ADS_DISCLOSURES');
      for (const rawCheck of disclosures) {
        const {checkbox_key, is_checked} = object(rawCheck);
        if (typeof checkbox_key !== 'string' || !/^[\w-]{1,100}$/.test(checkbox_key) ||
            !['1','0','',true,false,1,0].includes(is_checked as string)) throw Error('INVALID_LEAD_ADS_DISCLOSURE');
        checks[checkbox_key] = ['1',true,1].includes(is_checked as string);
      }
      const result = await rpc('app_marketplace_accept_lead_ad', {...ids, p_time: new Date(lead.created_time).toISOString(),
        p_version: object(policy).version, p_answers: answers, p_checks: checks});
      if (result !== true) throw Error('LEAD_ADS_WRITE_RETRY');
    }
  }
}
