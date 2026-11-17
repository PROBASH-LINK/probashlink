import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {aymanWhatsappConnectContext} from '@/lib/master-ai/ayman-provider-selftest-server';
import {aymanWhatsappConnectCommand} from '@/lib/master-ai/ayman-provider-selftest-contract';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=120;
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  const run=await aymanWhatsappConnectContext(request),body=await readJson(request,1000);
  try{aymanWhatsappConnectCommand(body);}catch{throw new AccessError(400,'INVALID_INPUT');}
  return Response.json(await run(),{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
