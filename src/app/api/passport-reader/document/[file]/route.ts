import {createHash} from 'node:crypto';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {companyBusinessService} from '@/lib/companies/business-service';
import {PASSPORT_READER_BUCKET,passportFileExtension} from '@/lib/passport-reader/registration-model';
import {requirePassportReaderActor,passportReaderFileMetadata} from '@/lib/passport-reader/server';

export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{file:string}>}) {
  try {
    const {file}=await params;
    const ref=file.replace(/\.(pdf|png|jpg|webp)$/,'');
    const query=new URL(request.url).searchParams;
    const passport=query.get('passport');
    if(query.getAll('company').length!==1||query.size!==(passport===null?1:2)||
       (passport!==null&&(!/^[1-9]\d*$/.test(passport)||!Number.isSafeInteger(Number(passport)))))throw new AccessError(400,'INVALID_COMPANY');
    const actor=await requirePassportReaderActor(query.get('company'),request);
    const metadata=await passportReaderFileMetadata(actor,actor.company,ref,undefined,true);
    if(passport!==null&&String(metadata.passport_id)!==passport)throw new AccessError(403,'PASSPORT_FILE_UNAVAILABLE');
    if(file!==ref+'.'+passportFileExtension(metadata.mime_type)||typeof metadata.sha256!=='string'||!/^[a-f0-9]{64}$/.test(metadata.sha256))throw new AccessError(404,'PASSPORT_FILE_UNAVAILABLE');
    if(process.env.PROBASHLINK_DATABASE_MODE==='central'&&!Number.isFinite(Date.parse(metadata.verified_at??'')))throw new AccessError(404,'PASSPORT_FILE_UNAVAILABLE');
    // The registered-file RPC has verified the caller's access to this agency's
    // passport and returned its canonical company/uploader/file key.
    const storageProject=process.env.PROBASHLINK_DATABASE_MODE==='central'?'alislah':actor.company;
    const bucket=companyBusinessService(storageProject,false).storage.from(PASSPORT_READER_BUCKET);
    const {data,error}=await bucket.download(metadata.path);
    if(error||!data||data.size!==metadata.byte_size)throw new AccessError(404,'PASSPORT_FILE_UNAVAILABLE');
    const hash=createHash('sha256').update(new Uint8Array(await data.arrayBuffer())).digest('hex');
    if(hash!==metadata.sha256)throw new AccessError(409,'PASSPORT_FILE_CHANGED');
    const fresh=await requirePassportReaderActor(actor.company,request);
    const confirmed=await passportReaderFileMetadata(fresh,actor.company,ref,undefined,true);
    if(fresh.user.id!==actor.user.id||confirmed.path!==metadata.path||confirmed.sha256!==hash||confirmed.passport_id!==metadata.passport_id||
       confirmed.mime_type!==metadata.mime_type||confirmed.byte_size!==data.size||confirmed.kind!==metadata.kind||confirmed.verified_at!==metadata.verified_at)throw new AccessError(403,'PASSPORT_FILE_UNAVAILABLE');
    return new Response(data.stream(),{headers:{...privateHeaders,'Content-Type':metadata.mime_type,'Content-Length':String(data.size),'Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"sandbox; default-src 'none'",'X-Content-Type-Options':'nosniff'}});
  } catch(e) {return accessFailure(e);}
}
