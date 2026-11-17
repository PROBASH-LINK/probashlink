import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {policeActor,policeRpc,checkedPolicePassport} from '@/lib/police-clearance/server';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 const a=await policeActor(request),q=new URL(request.url).searchParams,no=q.get('passportNo');
 if([...q.keys()].some(k=>k!=='passportNo')||q.getAll('passportNo').length!==1||!no||!/^[A-Z0-9-]{4,24}$/.test(no))throw new AccessError(400,'INVALID_PASSPORT');
 return Response.json({passport:checkedPolicePassport(await policeRpc(a.supabase,'app_police_clearance_passport',{p_passport_no:no}))},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
