import {AccessError,accessFailure} from '@/lib/security/access';
import {readJson,privateHeaders} from '@/lib/security/http';
import {validPassportUpload,PASSPORT_READER_BUCKET} from '@/lib/passport-reader/registration-model';
import {requirePassportReaderActor,passportReaderService,passportReaderFailure} from '@/lib/passport-reader/server';
export const runtime='nodejs';
export async function POST(request:Request){try{
 const input=await readJson(request,2048);if(!validPassportUpload(input))throw new AccessError(400,'INVALID_PASSPORT_UPLOAD');
 const actor=await requirePassportReaderActor(input.company,request);
 const {data,error}=await actor.supabase.rpc('app_passport_reader_upload',{p_company:actor.company,p_kind:input.kind,p_mime:input.mimeType,p_size:input.byteSize,p_name:input.fileName});if(error)passportReaderFailure(error);
 const signed=await passportReaderService().storage.from(PASSPORT_READER_BUCKET).createSignedUploadUrl(data.path,{upsert:false});
 if(signed.error||!signed.data?.signedUrl)throw new AccessError(503,'PASSPORT_UPLOAD_UNAVAILABLE');
 return Response.json({ref:data.id,uploadUrl:signed.data.signedUrl},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
