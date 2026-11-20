import {centralCommunicationEnabled,communicationWritesEnabled} from '@/lib/lead-routing/communication-mode';
import {staffSendEnabled} from '@/lib/lead-routing/staff-send-gate';
import {projectRefs} from '@/lib/lead-routing/project-refs.mjs';
import {authConfiguration} from '@/lib/security/auth-config';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {createServerSupabase} from '@/utils/supabase/server';

export const dynamic='force-dynamic';
export async function POST(req:Request,{params}:{params:Promise<{company:string}>}){
 try{
  if(!centralCommunicationEnabled()||!staffSendEnabled(process.env))throw new AccessError(404,'UNAVAILABLE');
  if(!communicationWritesEnabled()||!workspaceSameOrigin(req,process.env.APP_ORIGIN))throw new AccessError(403,'DENIED');
  const {company}=await params, body=await readJson(req,2048);
  if(!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(company)||typeof body.id!=='string'||!/^\d{1,16}$/.test(body.id)||!Number.isSafeInteger(Number(body.id)))throw new AccessError(400,'INVALID_INQUIRY');
  const config=await authConfiguration();
  if(config.preview||config.url!=='https://'+projectRefs.alislah+'.supabase.co')throw new AccessError(503,'CENTRAL_AUTH_NOT_CONFIGURED');
  const client=await createServerSupabase(),{data:{user}}=await client.auth.getUser();
  if(!user)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const {data:owner,error}=await client.rpc('app_marketplace_reply_identity',{p_id:body.id});
  if(error||!owner||owner.subject!==user.id||owner.agency!==company||owner.channel!=='whatsapp')throw new AccessError(403,'ASSIGNED_STAFF_REQUIRED');
  const {data:{session}}=await client.auth.getSession();
  if(!session||session.user.id!==user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const result=await fetch(config.url+'/functions/v1/marketplace-channel/staff-wa-template',{
   method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000),
   headers:{apikey:config.key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
   body:JSON.stringify({...body,id:Number(body.id),agency:company})});
  const data=await result.json();
  return Response.json(data,{headers:privateHeaders,status:result.status});
 }catch(error){return accessFailure(error);}
}
