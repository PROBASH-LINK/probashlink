import type { CompanyId } from '@/lib/companies/catalog';
import type { MedicalCheckState, MedicalEnqueueResult } from '@/lib/medical-reports/types';
import { validMedicalEnqueue, validMedicalState } from '@/lib/medical-reports/validation';

export type MedicalPanelMutation = { operation: 'configure'; requestId: string; data: { enabled: boolean } }
  | { operation: 'enqueue'; requestId: string; data: Record<string, never> };

export class MedicalPanelError extends Error {
  constructor(message: string, public readonly uncertain: boolean) { super(message); }
}
const messages: Record<string, string> = {
  PREVIEW_READ_ONLY: 'এই প্রিভিউতে মেডিকেল চেক চালু বা শুরু করা যাবে না।',
  MEDICAL_CHECK_DISABLED: 'আগে এই কোম্পানির স্বয়ংক্রিয় মেডিকেল চেক চালু করুন।',
  MEDICAL_DISABLED: 'আগে এই কোম্পানির স্বয়ংক্রিয় মেডিকেল চেক চালু করুন।',
  MASTER_ACCESS_DENIED: 'এই কাজের জন্য বর্তমান Master অনুমতি প্রয়োজন।',
  COMPANY_ACCESS_DENIED: 'এই কোম্পানির বর্তমান অনুমতি পাওয়া যায়নি।',
  SIGN_IN_REQUIRED: 'আবার লগইন করে একই অনুরোধের ফল যাচাই করুন।',
};

export async function medicalPanelRequest(company: CompanyId, body?: MedicalPanelMutation, fetcher: typeof fetch = fetch): Promise<MedicalCheckState | MedicalEnqueueResult> {
  let response: Response;
  try {
    response = await fetcher(`/api/admin/ai/medical-check/${company}`, {
      method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30000),
    });
  } catch { throw new MedicalPanelError(body ? 'অনুরোধের ফল নিশ্চিত হয়নি। একই অনুরোধ আবার যাচাই করুন।' : 'মেডিকেল চেকের বর্তমান অবস্থা পাওয়া যায়নি। আবার চেষ্টা করুন।', Boolean(body)); }
  let data: unknown;
  try { data = await response.json(); }
  catch { throw new MedicalPanelError('সার্ভারের ফল যাচাই করা যায়নি। আবার যাচাই করুন।', Boolean(body)); }
  if (!response.ok) {
    const code = data && typeof data === 'object' && 'error' in data ? String(data.error) : '';
    throw new MedicalPanelError(messages[code] || 'মেডিকেল চেকের অনুরোধ সম্পন্ন হয়নি। বর্তমান অবস্থা আবার যাচাই করুন।', Boolean(body) && response.status >= 500);
  }
  if (body?.operation === 'enqueue') {
    if (validMedicalEnqueue(data, company, body.requestId)) return data;
  } else if (validMedicalState(data, company)) return data;
  throw new MedicalPanelError('এই কোম্পানির সঠিক ফল পাওয়া যায়নি। একই অনুরোধ আবার যাচাই করুন।', Boolean(body));
}
