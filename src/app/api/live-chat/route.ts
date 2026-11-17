import { AccessError, accessFailure } from '@/lib/security/access';
import { workspace } from '@/lib/live-chat/server';
import { privateHeaders, readJson } from '@/lib/security/http';
import {readInboxRequest} from '@/lib/live-chat/inbox-request';
export async function GET(request:Request){
 try{
  const params=new URL(request.url).searchParams,view=params.get('view'),id=params.get('conversation');
  if(id&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw new AccessError(400,'INVALID_CONVERSATION');
  const action=['health','counts'].includes(view||'')?view!:'list';
  const data=await workspace(request,action,action==='list'?readInboxRequest(params):{});
  return Response.json(data,{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
export async function POST(request:Request){
 try{
  const body=await readJson(request,2000);
  if(!['read','takeover','reassign','rename'].includes(String(body.action))||!body.data||typeof body.data!=='object'||Array.isArray(body.data))throw new AccessError(400,'INVALID_ACTION');
  const data=await workspace(request,String(body.action),body.data);
  return Response.json(data,{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
