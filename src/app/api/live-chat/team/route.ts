import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {teamRpc} from '@/lib/live-chat/team-server';
export async function POST(request:Request){
 try{
  const body=await readJson(request,20000);
  if(!['group_list','group_send','group_read','react','reactions'].includes(String(body.action)))throw new AccessError(400,'INVALID_ACTION');
  if(!body.data||typeof body.data!=='object'||Array.isArray(body.data))body.data={};
  const result=body.action==='group_read'?await teamRpc(request,'read',{p_id:(body.data as Record<string,unknown>).id}):await teamRpc(request,'team',{p_action:body.action,p_data:body.data});
  return Response.json(result,{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
