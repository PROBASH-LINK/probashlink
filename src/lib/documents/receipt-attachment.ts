import {companyDocumentUrl} from '../companies/document-ticket';
import type {CompanyId} from '../companies/catalog';
import {legacyGatewayUrl,legacyReadReference} from './legacy-reference';

const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const accountProof = new RegExp('^/api/receipt-accounts/proofs/' + uuid + '$', 'i');
const thawabetProof = new RegExp('^/api/companies/thawabet/receipts\\?document=' + uuid + '$', 'i');

/** Resolve the receipt API's stored or signed reference within the workspace that returned it. */
export function receiptAttachmentUrl(company: CompanyId, value: unknown): string | null {
  if (typeof value !== 'string' || !value || value.length > 8192 || value !== value.trim() ||
      /[\\\\\u0000-\u001f\u007f]/u.test(value)) return null;
  if (company === 'alislah') {
    if (accountProof.test(value)) return value;
    const ref = legacyReadReference(value);
    return ref && ref !== 'invalid' && ref.bucket === 'receipts' ? legacyGatewayUrl(ref) : null;
  }
  if (company === 'thawabet' && thawabetProof.test(value)) return value;

  const bucket = company === 'thawabet' ? 'thawabet-receipts' : company + '-operations';
  const prefix = '/storage/v1/object/sign/' + bucket + '/';
  try {
    const url = new URL(value);
    if (!url.pathname.startsWith(prefix) || value.split('?')[0] !== url.origin + url.pathname) return null;
    const path = decodeURIComponent(url.pathname.slice(prefix.length));
    return companyDocumentUrl(company, value, path, false);
  } catch {
    return null;
  }
}
