import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {policeActor,policeId,policeRpc,policeToken} from '@/lib/police-clearance/server';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const a=await policeActor(request),id=policeId((await params).id),link=await policeRpc(a.supabase,'app_police_clearance_link',{p_job:id});
 if(link?.jobId!==id)throw new AccessError(503,'INVALID_POLICE_RESPONSE');const token=policeToken(link.token);
 return Response.json({token,url:`/police-clearance/pay#token=${token}`},{headers:{...privateHeaders,'Referrer-Policy':'no-referrer'}});
}catch(e){return accessFailure(e);}}
