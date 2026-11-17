import {AccessError,accessFailure} from '@/lib/security/access';
import {centralCronAuthorized} from '@/lib/central-services/delivery';
import {passportReaderService} from '@/lib/passport-reader/server';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {privateHeaders,readJson} from '@/lib/security/http';
import {policeId,policeRpc} from '@/lib/police-clearance/server';
import {checkedPoliceRow,POLICE_DOCUMENT_MAX_BYTES,POLICE_CANONICAL_MAX_BYTES,POLICE_DOCUMENT_MIMES} from '@/lib/police-clearance/model';
import {policeDocumentBytes,policeByteStream} from '@/lib/police-clearance/documents';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=120;
const kinds=['passport','photo','national_id','citizenship_certificate','electricity_bill'];
/** Dedicated VPS worker only; the exact Police group must be configured, never inferred. */
export async function POST(request:Request){try{
 if(!centralCronAuthorized(request.headers.get('authorization'),process.env.POLICE_CLEARANCE_GROUP_SECRET))throw new AccessError(401,'UNAUTHORIZED');
 const groupId=process.env.POLICE_CLEARANCE_GROUP_ID,groupName=process.env.POLICE_CLEARANCE_GROUP_NAME;
 if(process.env.POLICE_CLEARANCE_API_ENABLED!=='true'||process.env.POLICE_CLEARANCE_GROUP_ENABLED!=='true'||process.env.VERCEL_ENV!=='production'||previewRuntime(process.env)||!groupId||!/^\d[\d-]*@g\.us$/.test(groupId)||!groupName?.trim()||groupName.length>150)return Response.json({state:'disabled',package:null},{headers:privateHeaders});
 const b=await readJson(request,2048),s=passportReaderService();
 if(b.action==='claim'){
  if(Object.keys(b).length!==1)throw new AccessError(400,'INVALID_POLICE_INPUT');
  const p=await policeRpc(s,'app_police_clearance_group_claim',{p_group:groupId});
  if(p!==null){policeId(p.packageId);policeId(p.jobId);checkedPoliceRow(p.payment);
   if(p.payment.id!==p.jobId||!Array.isArray(p.files)||p.files.length!==5||new Set(p.files.map((f:{kind:string})=>f.kind)).size!==5||p.files.some((f:{kind:string;name:string;mime:string;size:number;sha256:string;state:string})=>!kinds.includes(f.kind)||typeof f.name!=='string'||!f.name||!POLICE_DOCUMENT_MIMES.includes(f.mime as typeof POLICE_DOCUMENT_MIMES[number])||!Number.isSafeInteger(f.size)||f.size<1||f.size>(['passport','photo'].includes(f.kind)?POLICE_CANONICAL_MAX_BYTES:POLICE_DOCUMENT_MAX_BYTES)||!/^[a-f0-9]{64}$/.test(f.sha256)||!['queued','sending','accepted','uncertain'].includes(f.state)))throw new AccessError(503,'INVALID_POLICE_PACKAGE');
  }return Response.json({state:'ready',groupId,groupName,package:p},{headers:privateHeaders});
 }
 if(!['file','begin','result'].includes(String(b.action))||b.groupId!==groupId||typeof b.kind!=='string'||!kinds.includes(b.kind))throw new AccessError(400,'INVALID_POLICE_INPUT');
 const packageId=policeId(b.packageId),allowed=['action','packageId','kind','groupId',...(b.action==='begin'?['sha256']:b.action==='result'?['state','providerId']:[])];
 if(Object.keys(b).some(k=>!allowed.includes(k))||allowed.some(k=>!Object.hasOwn(b,k)))throw new AccessError(400,'INVALID_POLICE_INPUT');
 const args={p_package:packageId,p_kind:b.kind,p_group:groupId};
 if(b.action==='file'){
  const f=await policeDocumentBytes(s,await policeRpc(s,'app_police_clearance_group_file',args));
  return new Response(policeByteStream(f.bytes),{headers:{...privateHeaders,'Content-Type':f.mime,'X-Police-Sha256':f.sha256,'X-Content-Type-Options':'nosniff'}});
 }
 if(b.action==='begin'){
  if(typeof b.sha256!=='string'||!/^[a-f0-9]{64}$/.test(b.sha256))throw new AccessError(400,'INVALID_POLICE_INPUT');
  return Response.json({begun:await policeRpc(s,'app_police_clearance_group_begin',{...args,p_sha256:b.sha256})===true},{headers:privateHeaders});
 }
 if(!['accepted','uncertain'].includes(String(b.state))||b.state==='accepted'&&(typeof b.providerId!=='string'||b.providerId.length<1||b.providerId.length>256)||b.state==='uncertain'&&b.providerId!==null)throw new AccessError(400,'INVALID_POLICE_INPUT');
 return Response.json({recorded:await policeRpc(s,'app_police_clearance_group_result',{...args,p_state:b.state,p_provider:b.providerId})===true},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
