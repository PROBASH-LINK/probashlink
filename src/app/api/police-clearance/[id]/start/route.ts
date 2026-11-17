import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {policeActor,policeId,policeRpc} from '@/lib/police-clearance/server';
import {checkedPoliceRow} from '@/lib/police-clearance/model';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const a=await policeActor(request),b=await readJson(request,1024);if(Object.keys(b).some(k=>!['requestId','revision'].includes(k))||!Number.isSafeInteger(b.revision)||Number(b.revision)<1)throw new AccessError(400,'INVALID_POLICE_INPUT');
 const row=checkedPoliceRow(await policeRpc(a.supabase,'app_police_clearance_start',{p_job:policeId((await params).id),p_request:policeId(b.requestId),p_revision:b.revision}));return Response.json({row},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
