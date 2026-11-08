import{workspaceSameOrigin}from'@/lib/security/workspace-origin';
import{randomBytes}from'node:crypto';
import{AccessError,accessFailure}from'@/lib/security/access';
import{privateHeaders}from'@/lib/security/http';
import{isUuid}from'@/lib/security/policy';
import{requireMedicalPaymentActor}from'@/lib/medical-payments/server';
import{tokenValid,linkFailure}from'@/lib/takamol/payment-link-server';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{
 if(!workspaceSameOrigin(request,process.env.APP_ORIGIN))throw new AccessError(403,'ORIGIN_DENIED');
 if(process.env.TAKAMOL_PAYMENT_LINK_ENABLED!=='true')throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 const {id}=await params;if(!isUuid(id))throw new AccessError(400,'INVALID_JOB');const actor=await requireMedicalPaymentActor('alislah',request);
 const{data,error}=await actor.supabase.rpc('app_takamol_payment_link_issue',{p_job:id,p_token:randomBytes(32).toString('hex')});if(error)linkFailure(error);
 if(data?.jobId!==id||!tokenValid(data.token))throw new AccessError(503,'INVALID_LINK');return Response.json({url:`/takamol-pay/${data.token}`,expiresAt:data.expiresAt},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
