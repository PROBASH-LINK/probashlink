import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {passportReaderService} from '@/lib/passport-reader/server';
import {policeActor,policeId,policeRpc,policeFile} from '@/lib/police-clearance/server';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const a=await policeActor(request),id=policeId((await params).id),file=await policeFile(passportReaderService(),await policeRpc(a.supabase,'app_police_clearance_proof',{p_job:id}),{kind:'proof',jobId:id});
 return new Response(new Uint8Array(file.bytes),{headers:{...privateHeaders,'Content-Type':file.mime,'X-Content-Type-Options':'nosniff','Content-Disposition':'inline'}});
}catch(e){return accessFailure(e);}}
