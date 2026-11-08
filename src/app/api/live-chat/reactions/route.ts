import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders,readJson} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
const uuid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
async function access(request:Request){
 const actor=await requirePermission('portal.management',request),config=await authConfiguration();
 const {data:{session}}=await actor.supabase.auth.getSession();
 if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 return {config,headers:{apikey:config.key,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'}};
}
export async function GET(request:Request){try{
 const p=new URL(request.url).searchParams,conversation=p.get('conversation')||'',ids=(p.get('ids')||'').split(',').filter(Boolean);
 if(!uuid(conversation)||ids.length>200||ids.some(id=>!uuid(id)))throw new AccessError(400,'INVALID_TARGET');
 const {config,headers}=await access(request);
 const response=await fetch(`${config.url}/rest/v1/rpc/app_whatsapp_reactions`,{method:'POST',headers,body:JSON.stringify({p_conversation:conversation,p_ids:ids}),cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new AccessError(response.status===401?401:503,'REACTIONS_UNAVAILABLE');
 return Response.json(await response.json(),{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request){try{
 if(previewRuntime(process.env))throw new AccessError(403,'PREVIEW_READ_ONLY');
 const {config,headers}=await access(request);
 if(config.preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
 const body=await readJson(request,2000);
 if(!uuid(String(body.conversation_id))||!uuid(String(body.message_id))||!uuid(String(body.request_id))||!['👍','❤️','😂','😮','😢','🙏','✅',''].includes(String(body.emoji)))throw new AccessError(400,'INVALID_REACTION');
 const response=await fetch(`${config.url}/functions/v1/ai-channel/chat-reaction`,{method:'POST',headers,body:JSON.stringify({conversation_id:body.conversation_id,message_id:body.message_id,request_id:body.request_id,emoji:body.emoji}),cache:'no-store',signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw new AccessError(503,'REACTION_SEND_UNAVAILABLE');
 return Response.json(await response.json(),{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
