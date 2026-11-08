import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {requireMedicalPaymentActor,medicalPaymentId} from '@/lib/medical-payments/server';
export const dynamic='force-dynamic';
async function actor(request:Request){return requireMedicalPaymentActor('all',request);}
async function rpc(a:Awaited<ReturnType<typeof actor>>,name:string,args:Record<string,unknown>){
 const {data,error}=await a.supabase.rpc(name,args);if(error){const known=['MASTER_ACCESS_DENIED','REQUEST_CONFLICT','CENTER_BALANCE_CHANGED','CENTER_REFERENCE_USED','INVALID_CENTER_PAYMENT'];throw new AccessError(error.code==='42501'?403:error.code==='PT409'?409:error.code==='22023'?400:503,known.includes(error.message)?error.message:'CENTER_ACCOUNT_UNAVAILABLE');}return data;
}
export async function GET(request:Request){try{
 const a=await actor(request),q=new URL(request.url).searchParams,raw=q.get('before');
 if([...q.keys()].some(k=>k!=='before'||q.getAll(k).length!==1)||(raw!==null&&(!/^[1-9]\d{0,15}$/.test(raw)||!Number.isSafeInteger(Number(raw)))))throw new AccessError(400,'INVALID_CENTER_PAYMENT');
 const v=await rpc(a,'app_medical_center_account',{p_before:raw===null?null:Number(raw)});
 if(!v?.totals||!Array.isArray(v.entries))throw new AccessError(503,'CENTER_ACCOUNT_UNAVAILABLE');
 const entries=v.entries.slice(0,50);return Response.json({totals:v.totals,entries,nextCursor:v.entries.length>50?entries.at(-1).id:null},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request){try{
 const a=await actor(request),v=await readJson(request,4096);
 if(Object.keys(v).some(k=>!['requestId','amountMinor','date','reference'].includes(k))||!Number.isSafeInteger(v.amountMinor)||Number(v.amountMinor)<1||Number(v.amountMinor)>100000000||typeof v.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||typeof v.reference!=='string'||v.reference.length>100)throw new AccessError(400,'INVALID_CENTER_PAYMENT');
 const result=await rpc(a,'app_medical_center_pay',{p_request_id:medicalPaymentId(v.requestId),p_amount_minor:v.amountMinor,p_date:v.date,p_reference:v.reference});
 return Response.json({result},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
