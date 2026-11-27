// These projections describe what each legacy screen renders. PostgREST returns
// an error if a deployment cannot supply a required column.
export const agentApplicationFields =
  'id,full_name,agency_name,whatsapp_number,mobile_number,status,created_at,team_leader,address,district,division,education,nid_number,nid_back_url,nid_front_url,photo_url,trade_license_url,age';
export const teamDirectoryFields =
  'id,created_at,district,full_name,phone_number,status,team_leader,whatsapp_number';

// A search term is one literal PostgREST filter value, including when it contains
// punctuation. Escape the LIKE wildcards before quoting the PostgREST string.
export function directorySearch(fields: readonly string[], input: string) {
  const literal = input.trim().replace(/[\\%_]/g, '\\$&');
  if (!literal) return null;
  const value = JSON.stringify('%' + literal + '%');
  return fields.map(field => field + '.ilike.' + value).join(',');
}

export function teamWhatsAppHref(whatsapp: string | null | undefined) {
  if (typeof whatsapp !== 'string') return null;
  const digits = whatsapp.trim().replace(/[ ()-]/g, '').replace(/^\+/, '');
  const normalized = /^01[3-9]\d{8}$/.test(digits) ? '88' + digits : digits;
  return /^[1-9]\d{7,14}$/.test(normalized) ? 'https://wa.me/' + normalized : null;
}
