import {AccessError,accessFailure} from '@/lib/security/access';
import {readJson,privateHeaders} from '@/lib/security/http';
import {sameOrigin,isUuid} from '@/lib/security/policy';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {learningAccess,runLearningComparison} from '@/lib/ai-center/learning-server';
export const dynamic='force-dynamic';export const runtime='nodejs';export const maxDuration=300;
export async function GET(request:Request){try{
 const url=new URL(request.url),context=await learningAccess(url.searchParams.get('company'),request);
 return Response.json(await context.read(url.searchParams.get('view')||'state',url.searchParams.has('conversation')?{conversation:url.searchParams.get('conversation')}:{page:Number(url.searchParams.get('page')||0)}),{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  if(!sameOrigin(request))throw new AccessError(403,'INVALID_ORIGIN');
  const body=await readJson(request,24000);
  if(Object.keys(body).some(k=>!['company','requestId','operation','data'].includes(k))||typeof body.requestId!=='string'||!isUuid(body.requestId)||typeof body.operation!=='string'||!body.data||typeof body.data!=='object'||Array.isArray(body.data))throw new AccessError(400,'INVALID_INPUT');
  const context=await learningAccess(body.company,request),data=body.data as Record<string,unknown>;
  if(body.operation==='evaluation.run'){if(typeof data.id!=='string'||!isUuid(data.id))throw new AccessError(400,'INVALID_INPUT');return Response.json(await runLearningComparison(context,data.id),{headers:privateHeaders});}
  return Response.json(await context.write(body.requestId,body.operation,data),{headers:privateHeaders});
 }catch(e){return accessFailure(e);}
}
