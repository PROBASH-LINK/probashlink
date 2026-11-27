import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {localPassportStore, passportReaderLocalPreview} from '@/lib/passport-reader/local-preview';
import {PASSPORT_READER_MAX_BYTES, passportReaderMimes} from '@/lib/passport-reader/registration-model';

// Local preview only: receives the bytes of a reserved passport-reader file into the disposable local store. Outside the
// local gate this route does not exist (404); hosted uploads go straight to the storage bucket's signed URL.
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    if (!passportReaderLocalPreview(request.headers.get('host'))) throw new AccessError(404, 'NOT_FOUND');
    const ref = new URL(request.url).searchParams.get('ref');
    if (!isUuid(ref)) throw new AccessError(400, 'INVALID_PASSPORT_UPLOAD');
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || file.size < 1 || file.size > PASSPORT_READER_MAX_BYTES || !(passportReaderMimes as readonly string[]).includes(file.type)) throw new AccessError(400, 'INVALID_PASSPORT_UPLOAD');
    const bytes = new Uint8Array(await file.arrayBuffer());
    return Response.json(localPassportStore().storeUpload(ref, bytes, file.type), {headers: privateHeaders});
  } catch (error) { return accessFailure(error); }
}
