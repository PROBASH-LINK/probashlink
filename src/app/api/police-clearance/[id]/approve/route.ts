import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {policeActor,policeId,policeRpc,policeFile} from '@/lib/police-clearance/server';
import {passportReaderService} from '@/lib/passport-reader/server';
import {checkedPoliceRow} from '@/lib/police-clearance/model';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const a=await policeActor(request),id=policeId((await params).id),b=await readJson(request,1024);
 if(Object.keys(b).some(k=>!['requestId','revision'].includes(k))||!Number.isSafeInteger(b.revision)||Number(b.revision)<1)throw new AccessError(400,'INVALID_POLICE_INPUT');
 const requestId=policeId(b.requestId),proof=await policeRpc(a.supabase,'app_police_clearance_proof',{p_job:id});
 await policeFile(passportReaderService(),proof,{kind:'proof',jobId:id});
 const fresh=await policeActor(request);if(a.user.id!==fresh.user.id)throw new AccessError(403,'MASTER_ACCESS_DENIED');
 const row=checkedPoliceRow(await policeRpc(fresh.supabase,'app_police_clearance_approve',{p_job:id,p_request:requestId,p_revision:b.revision}));return Response.json({row},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
