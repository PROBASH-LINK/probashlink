import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {PASSPORT_READER_BUCKET,passportFileExtension} from '@/lib/passport-reader/registration-model';
import {requirePassportReaderActor,passportReaderFileMetadata,passportReaderService} from '@/lib/passport-reader/server';
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{file:string}>}){try{
 const {file}=await params;const ref=file.replace(/\.(pdf|png|jpg|webp)$/,'');const actor=await requirePassportReaderActor(new URL(request.url).searchParams.get('company'),request);
 const metadata=await passportReaderFileMetadata(actor,actor.company,ref,undefined,true);
 if(file!==`${ref}.${passportFileExtension(metadata.mime_type)}`)throw new AccessError(404,'PASSPORT_FILE_UNAVAILABLE');
 const signed=await passportReaderService().storage.from(PASSPORT_READER_BUCKET).createSignedUrl(metadata.path,60);
 if(signed.error||!signed.data?.signedUrl)throw new AccessError(404,'PASSPORT_FILE_UNAVAILABLE');
 return new Response(null,{status:302,headers:{...privateHeaders,Location:signed.data.signedUrl,'Cross-Origin-Resource-Policy':'same-origin'}});
}catch(e){return accessFailure(e);}}
