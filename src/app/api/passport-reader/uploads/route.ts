import {AccessError,accessFailure} from '@/lib/security/access';
import {readJson,privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {companyBusinessService} from '@/lib/companies/business-service';
import {validPassportUpload,PASSPORT_READER_BUCKET} from '@/lib/passport-reader/registration-model';
import {passportUploadDestination} from '@/lib/passport-reader/storage-ticket';
import {requirePassportReaderActor,passportReaderFailure} from '@/lib/passport-reader/server';
import {localPassportStore,passportReaderLocalPreview} from '@/lib/passport-reader/local-preview';

export const runtime='nodejs';
export async function POST(request:Request) {
  try {
    const input=await readJson(request,2048);
    if (!validPassportUpload(input)) throw new AccessError(400,'INVALID_PASSPORT_UPLOAD');
    // Local preview (owner, 27 Nov 2026): a ticket for the disposable local store instead of the hosted bucket.
    if (passportReaderLocalPreview(request.headers.get('host'))) return Response.json(localPassportStore().reserveUpload(input),{headers:privateHeaders});
    const actor=await requirePassportReaderActor(input.company,request);
    const requestId=request.headers.get('idempotency-key');
    const expectedHash=request.headers.get('x-content-sha256');
    if (actor.company!=='alislah' && (!isUuid(requestId)||!expectedHash||!/^[a-f0-9]{64}$/.test(expectedHash))) throw new AccessError(400,'REQUEST_ID_REQUIRED');
    const keyed=actor.company!=='alislah';
    const central=keyed&&process.env.PROBASHLINK_DATABASE_MODE==='central';
    const routine=central?'probashlink_passport_reader_reserve':keyed?'app_passport_reader_reserve':'app_passport_reader_upload';
    const {data,error}=await actor.supabase.rpc(routine,{
      p_company:actor.company,p_kind:input.kind,p_mime:input.mimeType,p_size:input.byteSize,p_name:input.fileName,
      ...(keyed?{p_request_id:requestId,p_sha256:expectedHash}:{}),
    });
    if (error) passportReaderFailure(error);
    if (!data || data.company!==actor.company || !isUuid(data.id) || data.path!==[actor.company,actor.user.id,data.id].join('/')) {
      throw new AccessError(503,'INVALID_PASSPORT_UPLOAD_TICKET');
    }
    const bucket=companyBusinessService(central?'alislah':actor.company,true).storage.from(PASSPORT_READER_BUCKET);
    const signed=await bucket.createSignedUploadUrl(data.path,{upsert:false});
    if (signed.error || signed.data?.path!==data.path) throw new AccessError(503,'PASSPORT_UPLOAD_UNAVAILABLE');
    const uploadUrl=passportUploadDestination(actor.company,data.id,signed.data.signedUrl,actor.user.id,central);
    return Response.json({ref:data.id,uploadUrl,...(central?{storageMode:'central'}:{})},{headers:privateHeaders});
  } catch (e) {return accessFailure(e);}
}
