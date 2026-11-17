import {createHash} from 'node:crypto';
import {AccessError} from '@/lib/security/access';
import {readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {decodeTakamolInlineFile} from '@/lib/takamol/inline-file';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
import {accountLinkService,accountLinkHash,accountLinkContext,accountLinkRpcFailure,accountLinkFailure,accountLinkHeaders} from '@/lib/takamol/account-link-server';
export const runtime='nodejs';export const dynamic='force-dynamic';
export const maxDuration=120;
export async function POST(request:Request,{params}:{params:Promise<{kind:string}>}){try{
 const service=accountLinkService(request),{kind}=await params,body=await readJson(request,1024);
 if(!['passport','photo'].includes(kind)||Object.keys(body).length!==1)throw new AccessError(404,'ACCOUNT_LINK_UNAVAILABLE');
 const hash=accountLinkHash(body.token,'file'),contextResult=await service.rpc('app_takamol_account_link_context',{p_hash:hash});
 if(contextResult.error)accountLinkRpcFailure(contextResult.error);
 const context=accountLinkContext(contextResult.data);if(context.status!=='ready')throw new AccessError(404,'ACCOUNT_DOCUMENT_UNAVAILABLE');
 const {data:d,error}=await service.rpc('app_takamol_account_link_file',{p_hash:hash,p_kind:kind});if(error)accountLinkRpcFailure(error);
 if(d?.jobId!==context.id||d.passportId!==context.passportId||d.kind!==kind||!isUuid(d.id)||!Number.isSafeInteger(d.size)||d.size<1||d.size>10*1024*1024||typeof d.sha256!=='string'||!/^[a-f0-9]{64}$/.test(d.sha256)||!['application/pdf','image/jpeg','image/png','image/webp'].includes(d.mime)||(kind==='photo'&&d.mime==='application/pdf'))throw new AccessError(503,'INVALID_DOCUMENT');
 let bytes:Uint8Array;
 if(d.storage==='inline'){if(d.id!==context.id)throw new AccessError(503,'INVALID_DOCUMENT');bytes=decodeTakamolInlineFile(d);}
 else{
  if(d.storage!=='private'||d.bucket!=='passport-reader-private'||!isUuid(d.actorId)||d.path!==`alislah/${d.actorId}/${d.id}`)throw new AccessError(503,'INVALID_DOCUMENT');
  const file=await service.storage.from(d.bucket).download(d.path);if(file.error||!file.data||file.data.size!==d.size)throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
  bytes=new Uint8Array(await file.data.arrayBuffer());
 }
 if(bytes.length!==d.size||createHash('sha256').update(bytes).digest('hex')!==d.sha256)throw new AccessError(409,'DOCUMENT_CHANGED');
 await validatePassportReaderBytes(bytes,{mime_type:d.mime,byte_size:bytes.length});
 let output=bytes,mime=d.mime;
 if(d.mime!=='application/pdf'&&bytes.length>4*1024*1024){
  const sharp=(await import('sharp')).default;
  output=new Uint8Array(await sharp(bytes,{limitInputPixels:16000000,failOn:'error'}).rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:85,mozjpeg:true}).toBuffer());mime='image/jpeg';
 }
 if(!output.length||output.length>4*1024*1024)throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
 // Consumption, revocation and source replacement must still deny this read after
 // the possibly slow file read/whole-image resize. No storage URL is exposed.
 const freshContextResult=await service.rpc('app_takamol_account_link_context',{p_hash:hash});if(freshContextResult.error)accountLinkRpcFailure(freshContextResult.error);
 const freshContext=accountLinkContext(freshContextResult.data);
 if(freshContext.status!=='ready'||freshContext.id!==context.id||freshContext.passportId!==context.passportId||freshContext.passportNo!==context.passportNo||freshContext.revision!==context.revision)throw new AccessError(409,'ACCOUNT_LINK_CHANGED');
 const fresh=await service.rpc('app_takamol_account_link_file',{p_hash:hash,p_kind:kind});if(fresh.error)accountLinkRpcFailure(fresh.error);
 const keys=['jobId','passportId','id','kind','storage','actorId','bucket','path','mime','size','sha256'];
 if(!fresh.data||keys.some(k=>fresh.data[k]!==d[k]))throw new AccessError(409,'DOCUMENT_CHANGED');
 const ext=mime==='application/pdf'?'pdf':mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg';
 return new Response(new Uint8Array(output),{headers:{...accountLinkHeaders,'Content-Type':mime,'Content-Disposition':`inline; filename="${kind}.${ext}"`,'Content-Security-Policy':"sandbox; default-src 'none'"}});
}catch(error){return accountLinkFailure(error);}}
