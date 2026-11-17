import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders,readJson} from '@/lib/security/http';

async function call(request:Request,body:Record<string,unknown>){
 const actor=await requirePermission('portal.management',request), config=await authConfiguration();
 if(config.preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
 const {data:{session}}=await actor.supabase.auth.getSession();
 if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const response=await fetch(`${config.url}/functions/v1/alislah-calling`,{method:'POST',headers:{apikey:config.key,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(28000)});
 const data=await response.json();
 return Response.json(data,{status:response.status,headers:privateHeaders});
}
export async function GET(request:Request){
 try{const q=new URL(request.url).searchParams;return await call(request,{action:'snapshot',data:q.get('history')==='1'?{history:true}:{conversation:q.get('conversation'),device:q.get('device')}});}catch(e){return accessFailure(e);}
}
export async function POST(request:Request){
 try{return await call(request,await readJson(request,72000));}catch(e){return accessFailure(e);}
}
