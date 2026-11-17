import 'server-only';
import {AccessError,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';

/** Forward only the verified user's JWT. No service-role key or Meta token here. */
export async function requireManualMedia(request:Request){
 const actor=await requirePermission('portal.management',request);
 const config=await authConfiguration();
 if(config.preview&&request.method!=='GET')throw new AccessError(403,'PREVIEW_READ_ONLY');
 const {data:{session}}=await actor.supabase.auth.getSession();
 if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 let authorizedPhone='';
 async function authorize(conversation:string|null=null){
  const {data,error}=await actor.supabase.rpc('app_chat_media_authorize',{p_conversation:conversation});
  if(error){
   if(error.code==='42501'||(error.code==='P0001'&&error.message==='NOT_AUTHORIZED'))throw new AccessError(403,'NOT_AUTHORIZED');
   throw new AccessError(503,'MEDIA_PERMISSION_UNAVAILABLE');
  }
  if(!data||data.user_id!==actor.user.id||data.organization_id!==actor.organizationId)throw new AccessError(403,'NOT_AUTHORIZED');
  authorizedPhone=String(data.to||'');
  return data;
 }
 async function send(values:Record<string,unknown>){
  if(authorizedPhone.startsWith('fb:')&&process.env.CHAT_MESSENGER_MEDIA_ENABLED!=='true')throw new AccessError(409,'MEDIA_RELEASE_REQUIRED');
  if(process.env.CHAT_COMPOSER_MEDIA_ENABLED!=='true')throw new AccessError(409,'MEDIA_RELEASE_REQUIRED');
  const response=await fetch(`${config.url}/functions/v1/ai-channel/chat-attachment`,{method:'POST',headers:{apikey:config.key,Authorization:`Bearer ${session!.access_token}`,'Content-Type':'application/json'},body:JSON.stringify(values),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45_000)});
  const data=await response.json();
  if(!response.ok)throw new AccessError(response.status,['NOT_AUTHORIZED','SIGN_IN_REQUIRED','INVALID_MEDIA','INVALID_MESSAGE','RATE_LIMITED'].includes(data.error)?data.error:'MEDIA_SEND_UNAVAILABLE');
  authorizedPhone=String(data.to||'');
  return data;
 }
 return {authorize,send};
}
