import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {policeActor,policeId,policeRpc,policeSnapshot} from '@/lib/police-clearance/server';
import {checkedPoliceRow} from '@/lib/police-clearance/model';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 const q=new URL(request.url).searchParams;if([...q.keys()].some(k=>k!=='country')||q.getAll('country').length>1)throw new AccessError(400,'INVALID_POLICE_INPUT');
 return Response.json(await policeSnapshot(request,q.get('country')??'Saudi Arabia'),{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request){try{
 const a=await policeActor(request),b=await readJson(request,2048);
 if(Object.keys(b).some(k=>!['action','passportId','requestId'].includes(k))||b.action!=='add'||!Number.isSafeInteger(b.passportId)||Number(b.passportId)<1)throw new AccessError(400,'INVALID_POLICE_INPUT');
 const row=checkedPoliceRow(await policeRpc(a.supabase,'app_police_clearance_add',{p_passport:b.passportId,p_request:policeId(b.requestId)}));
 return Response.json({row},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
