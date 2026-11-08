import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {isUuid} from '@/lib/security/policy';
import {sendGroupImage,type GroupImagePorts} from '@/lib/live-chat/group-image-service';
import type {renderMedicalFitPoster} from './render';

type PosterInput=Parameters<typeof renderMedicalFitPoster>[0];
type Row=Record<string,unknown>;
const record=(v:unknown):v is Row=>Boolean(v)&&typeof v==='object'&&!Array.isArray(v);
const timestamp=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v));
export class MedicalPosterError extends Error {}
export type PosterPorts={
 rpc:(operation:'prepare'|'reserve'|'commit'|'state'|'fail',data:Row)=>Promise<unknown>;
 render:typeof renderMedicalFitPoster;
 upload:GroupImagePorts['upload'];download:GroupImagePorts['download'];
};
export function posterCompanies(env:Record<string,string|undefined>):CompanyId[]{
 const companies:CompanyId[]=env.CHAT_TEAM_ENABLED==='false'?[]:['alislah'];
 if(env.COMPANY_WORKSPACES_ENABLED==='true'&&env.COMPANY_GROUP_WRITES_ENABLED==='true')companies.push('thawabet','srp','mahmuda','ayman');
 return companies;
}
function prepared(value:unknown,companies:CompanyId[],organizationId:string):{batch:PosterInput;leaseId:string}|null{
 if(record(value)&&value.status==='idle'&&value.batch===null)return null;
 if(!record(value)||value.status!=='prepared'||!isUuid(value.leaseId)||!record(value.batch))throw new MedicalPosterError('MEDICAL_POSTER_RESPONSE_INVALID');
 const b=value.batch;
 if(!isUuid(b.batchId)||!isCompanyId(b.company)||!companies.includes(b.company)||!timestamp(b.createdAt)||!Array.isArray(b.items)||b.items.length<1||b.items.length>8||
  (b.company==='alislah'?value.organizationId!==organizationId:value.organizationId!==null))throw new MedicalPosterError('MEDICAL_POSTER_SCOPE_INVALID');
 const ids=new Set<string>();
 const items=b.items.map(item=>{
  if(!record(item)||!isUuid(item.jobId)||ids.has(item.jobId)||typeof item.passportNumber!=='string'||!/^[A-Z0-9]{5,20}$/.test(item.passportNumber)||typeof item.candidateName!=='string'||!item.candidateName.trim()||item.candidateName.length>200||/[\u0000-\u001f\u007f]/.test(item.candidateName)||!timestamp(item.checkedAt))throw new MedicalPosterError('MEDICAL_POSTER_RESPONSE_INVALID');
  const bounded=(value:unknown,max:number)=>value===null||typeof value==='string'&&value.length>0&&value.length<=max&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value);
  if(!bounded(item.staffName,200)||!bounded(item.medicalCenter,300)||(item.examinationDate!==null&&(typeof item.examinationDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(item.examinationDate))))throw new MedicalPosterError('MEDICAL_POSTER_RESPONSE_INVALID');
  ids.add(item.jobId);return {jobId:item.jobId,passportNumber:item.passportNumber,candidateName:item.candidateName,checkedAt:item.checkedAt,staffName:item.staffName as string|null,medicalCenter:item.medicalCenter as string|null,examinationDate:item.examinationDate as string|null};
 });
 return {leaseId:value.leaseId,batch:{batchId:b.batchId,company:b.company,createdAt:b.createdAt,items}};
}
/** One immutable batch per signed Chrome exchange. SQL commits the group message
 * and delivered membership together; retries never allocate a replacement send. */
export async function dispatchMedicalPoster(ports:PosterPorts,companies:CompanyId[],organizationId:string){
 if(!companies.length)return {status:'disabled' as const};
 const packet=prepared(await ports.rpc('prepare',{companies}),companies,organizationId);
 if(!packet)return {status:'idle' as const};
 const {batch,leaseId}=packet,identity={batchId:batch.batchId,leaseId};
 const validCommit=(result:unknown):result is Row=>record(result)&&result.status==='committed'&&result.batchId===batch.batchId&&result.company===batch.company&&isUuid(result.messageId)&&isUuid(result.imageId)&&record(result.image)&&result.image.company===batch.company&&record(result.image.message)&&record(result.image.image)&&result.image.message.id===result.messageId&&result.image.image.id===result.imageId&&result.image.image.message_id===result.messageId;
 try{
  const poster=await ports.render(batch);
  let sent:Row|null=null;
  await sendGroupImage({bytes:poster.bytes,mime:poster.mimeType,fileName:poster.fileName,body:'',requestId:batch.batchId},{
   upload:ports.upload,download:ports.download,
   rpc:async(action,data)=>{
    const result=await ports.rpc(action==='reserve'?'reserve':'commit',action==='reserve'?{...identity,mimeType:data.mime_type,byteSize:data.byte_size,sha256:data.sha256}:identity);
    if(!record(result)||result.batchId!==batch.batchId||!record(result.image)||result.image.company!==batch.company)throw new MedicalPosterError('MEDICAL_POSTER_RECEIPT_INVALID');
    if(result.status==='committed'){
     if(!validCommit(result))throw new MedicalPosterError('MEDICAL_POSTER_RECEIPT_INVALID');
     sent=result;
    }else if(action==='reserve'){
     if(result.status!=='reserved')throw new MedicalPosterError('MEDICAL_POSTER_RECEIPT_INVALID');
    }else{
     throw new MedicalPosterError('MEDICAL_POSTER_RECEIPT_INVALID');
    }
    return result.image;
   },
  });
  // Reserve can already be committed after an uncertain response. Reconcile via
  // the atomic poster commit again so the verified receipt is always available.
  if(!sent){
   const result=await ports.rpc('commit',identity);
   if(!validCommit(result))throw new MedicalPosterError('MEDICAL_POSTER_RECEIPT_INVALID');
   sent=result;
  }
  return {status:'committed' as const,batchId:batch.batchId,company:batch.company,count:batch.items.length,messageId:(sent as Row).messageId};
 }catch(error){
  try{await ports.rpc('fail',{...identity,code:'MEDICAL_POSTER_RETRY_REQUIRED'});}catch{/* Lease expiry preserves retry when the failure response is also uncertain. */}
  throw error;
 }
}
