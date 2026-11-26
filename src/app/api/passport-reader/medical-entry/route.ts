import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {requirePassportReaderActor} from '@/lib/passport-reader/server';
import {checkedMedicalEntryState, medicalEntryFailure} from '@/lib/passport-reader/medical-entry';
import {localPassportStore, passportReaderLocalPreview} from '@/lib/passport-reader/local-preview';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {try {
  const q = new URL(request.url).searchParams;
  if ([...q.keys()].some(key => !['company', 'passportId'].includes(key)) || q.getAll('company').length !== 1 || q.getAll('passportId').length > 1 || q.get('company') !== 'alislah') {
    throw new AccessError(400, 'INVALID_MEDICAL_ENTRY_MODE');
  }
  const rawId = q.get('passportId');
  let passportId: number | undefined;
  if (rawId !== null) {
    if (!/^[1-9]\d{0,15}$/.test(rawId) || !Number.isSafeInteger(Number(rawId))) throw new AccessError(400, 'INVALID_PASSPORT');
    passportId = Number(rawId);
  }
  // Local preview: the counter comes from the disposable local store.
  if (passportReaderLocalPreview(request.headers.get('host'))) return Response.json(checkedMedicalEntryState(localPassportStore().medicalEntryState(passportId), passportId), {headers: privateHeaders});
  const actor = await requirePassportReaderActor(q.get('company'), request);
  const {data, error} = await actor.supabase.rpc('app_medical_entry_status', {p_company: actor.company, p_passport_id: passportId ?? null});
  if (error) medicalEntryFailure(error);
  return Response.json(checkedMedicalEntryState(data, passportId), {headers: privateHeaders});
} catch (error) {return accessFailure(error);}}
