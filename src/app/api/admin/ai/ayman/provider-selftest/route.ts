import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {aymanProviderSelftestContext} from '@/lib/master-ai/ayman-provider-selftest-server';
import {aymanProviderSelftestCommand} from '@/lib/master-ai/ayman-provider-selftest-contract';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=120;
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  const run=await aymanProviderSelftestContext(request),body=await readJson(request,1000);
  try{aymanProviderSelftestCommand(body);}catch{throw new AccessError(400,'INVALID_INPUT');}
  return Response.json(await run(),{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
