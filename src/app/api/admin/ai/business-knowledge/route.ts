import {AccessError,accessFailure} from '@/lib/security/access';
import {readJson,privateHeaders} from '@/lib/security/http';
import {sameOrigin,isUuid} from '@/lib/security/policy';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {businessKnowledgeAccess} from '@/lib/ai-center/business-knowledge-server';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 const rpc=await businessKnowledgeAccess(new URL(request.url).searchParams.get('scope'),request);
 return Response.json(await rpc(),{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  if(!sameOrigin(request))throw new AccessError(403,'INVALID_ORIGIN');
  const body=await readJson(request,16000);
  if(Object.keys(body).some(k=>!['scope','requestId','operation','data'].includes(k))||typeof body.requestId!=='string'||!isUuid(body.requestId)||!['save','publish','unpublish'].includes(String(body.operation))||!body.data||typeof body.data!=='object'||Array.isArray(body.data))throw new AccessError(400,'INVALID_INPUT');
  const rpc=await businessKnowledgeAccess(body.scope,request);
  return Response.json(await rpc(String(body.operation),body.requestId,body.data as Record<string,unknown>),{headers:privateHeaders});
 }catch(e){return accessFailure(e);}
}
