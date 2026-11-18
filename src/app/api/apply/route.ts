import { readJson } from '@/lib/security/http';
import { AccessError } from '@/lib/security/access';
import { publicChatOrigin, publicRequestCompany } from '@/lib/companies/public-chat-company';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';

const errors = new Set(['INVALID_APPLICATION','DUPLICATE_APPLICATION','RATE_LIMITED','NO_ELIGIBLE_STAFF','STAFF_WHATSAPP_MISSING']);
export async function POST(request:Request){
 try{
  const company=publicRequestCompany(request);
  if(!company||request.headers.get('sec-fetch-site')==='cross-site'||(request.headers.has('origin')&&!publicChatOrigin(request)))throw new AccessError(403,'INVALID_ORIGIN');
  // app_submit_apply records an AL application. Other brands have distinct intake contracts.
  if(company!=='alislah')throw new AccessError(503,'INTAKE_UNAVAILABLE');
  const body=await readJson(request,4096);
  if(Object.keys(body).some(k=>!['name','mobile','whatsapp_opt_in','passport_ready','office_visit_intent','preferred_job','city','attribution'].includes(k))||typeof body.name!=='string'||typeof body.mobile!=='string')throw new AccessError(400,'INVALID_APPLICATION');
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
  if(base!==ownerPilotOrigin)throw new AccessError(503,'INTAKE_UNAVAILABLE');
  const response=await fetch(`${base}/functions/v1/ai-channel/apply`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
  const data=await response.json();
  if(!response.ok)throw new AccessError(response.status,errors.has(data.error)?data.error:'INTAKE_UNAVAILABLE');
  return Response.json(data,{headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
 }catch(error){
  const known=error instanceof AccessError;
  return Response.json({success:false,error:known?error.code:'INTAKE_UNAVAILABLE'},{status:known?error.status:503,headers:{'Cache-Control':'no-store'}});
 }
}
