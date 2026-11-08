import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {aymanCommentsContext} from '@/lib/master-ai/ayman-comments-server';
import {aymanCommentsCommand} from '@/lib/master-ai/ayman-comments-contract';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request:Request){
 try{const control=await aymanCommentsContext(request);return Response.json(await control(),{headers:privateHeaders});}catch(error){return accessFailure(error);}
}
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  const control=await aymanCommentsContext(request),body=await readJson(request,1000);
  let args;try{args=aymanCommentsCommand(body);}catch{throw new AccessError(400,'INVALID_INPUT');}
  return Response.json(await control(args),{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
