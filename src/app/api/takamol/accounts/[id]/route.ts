import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {sealTakamolAccount,openTakamolAccount} from '@/lib/takamol/account-crypto';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const company='alislah';
function configured(){
 if(process.env.TAKAMOL_ACCOUNT_API_ENABLED!=='true')throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 const key=process.env.TAKAMOL_ACCOUNT_KEY_V1;
 if(!key||Buffer.from(key,'base64').length!==32)throw new AccessError(503,'TAKAMOL_KEY_NOT_CONFIGURED');
 return key;
}
function failure(e:{code?:string;message?:string}):never{
 const known=['TAKAMOL_NOT_FOUND','TAKAMOL_CHANGED','TAKAMOL_IT_REQUIRED','TAKAMOL_ACCOUNT_NOT_PENDING','TAKAMOL_ACCOUNT_NOT_FOUND','MASTER_ACCESS_DENIED','MEDICAL_PAYMENT_ACCESS_DENIED','INVALID_ACCOUNT_PAYLOAD'];
 throw new AccessError(e.code==='42501'?403:e.code==='PT409'?409:e.code==='PT404'?404:e.code==='22023'?400:503,known.includes(e.message??'')?e.message!:'TAKAMOL_UNAVAILABLE');
}
async function idOf(params:Promise<{id:string}>){const {id}=await params;if(!isUuid(id))throw new AccessError(400,'INVALID_JOB');return id;}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const key=configured(),id=await idOf(params);
  const origin=request.headers.get('origin');if(!origin||origin!==new URL(request.url).origin)throw new AccessError(403,'ORIGIN_DENIED');
  const actor=await requireMedicalPaymentActor(company,request),body=await readJson(request,4096);
  if(Object.keys(body).some(k=>!['revision','email','password'].includes(k))||!Number.isSafeInteger(body.revision)||Number(body.revision)<1||typeof body.email!=='string'||typeof body.password!=='string')throw new AccessError(400,'INVALID_ACCOUNT');
  let encrypted:string;
  try{encrypted=sealTakamolAccount({email:body.email.trim(),password:body.password},{company,jobId:id},key)}catch{throw new AccessError(400,'INVALID_ACCOUNT')}
  const {data,error}=await actor.supabase.rpc('app_takamol_account_submit',{p_job:id,p_revision:body.revision,p_payload:encrypted,p_key_version:'v1'});
  if(error)failure(error);
  if(!data||data.id!==id||data.stage!=='schedule_pending'||data.revision!==Number(body.revision)+1)throw new AccessError(503,'TAKAMOL_INVALID_RESPONSE');
  return Response.json(data,{headers:privateHeaders});
 }catch(e){return accessFailure(e)}
}
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const key=configured(),id=await idOf(params),actor=await requireMasterOwner(request);
  const {data,error}=await actor.supabase.rpc('app_takamol_account_read',{p_job:id});if(error)failure(error);
  if(!data||data.keyVersion!=='v1'||typeof data.encryptedPayload!=='string')throw new AccessError(503,'TAKAMOL_ACCOUNT_UNAVAILABLE');
  let account;
  try{account=openTakamolAccount(data.encryptedPayload,{company,jobId:id},key)}catch{throw new AccessError(503,'TAKAMOL_ACCOUNT_UNAVAILABLE')}
  return Response.json(account,{headers:{...privateHeaders,'Cross-Origin-Resource-Policy':'same-origin'}});
 }catch(e){return accessFailure(e)}
}
