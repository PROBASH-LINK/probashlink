import {requestCompany} from '@/lib/companies/request-company';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {thawabetAiContext} from '@/lib/master-ai/thawabet-server';
import {runThawabetCommand} from '@/lib/master-ai/thawabet-command';
import {executeThawabetAction} from '@/lib/master-ai/thawabet-action';
export const dynamic='force-dynamic';export const runtime='nodejs';export const maxDuration=120;
type Params={params:Promise<{resource:string}>};
export async function GET(request:Request,{params}:Params){try{
 const {resource}=await params;if(resource!=='state')throw new AccessError(404,'AI_RESOURCE_NOT_FOUND');
 const context=await thawabetAiContext(request,requestCompany(request));return Response.json(await context.read('state'),{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request,{params}:Params){
 const {resource}=await params;
 if(previewRuntime(process.env)&&resource!=='command')return previewBlockedResponse();
 try{
 if(!['command','command-action','manage'].includes(resource))throw new AccessError(404,'AI_RESOURCE_NOT_FOUND');
 const context=await thawabetAiContext(request,requestCompany(request));const body=await readJson(request,80000);
 if(resource==='command')return Response.json(await runThawabetCommand(context,request,body),{headers:privateHeaders});
 if(resource==='command-action')return Response.json(await executeThawabetAction(context,request,body),{headers:privateHeaders});
 if(Object.keys(body).some(k=>!['requestId','operation','input'].includes(k))||typeof body.requestId!=='string'||typeof body.operation!=='string'||!body.input||typeof body.input!=='object'||Array.isArray(body.input))throw new AccessError(400,'INVALID_INPUT');
 return Response.json(await context.write(body.requestId,body.operation,body.input as Record<string,unknown>),{headers:privateHeaders});
 }catch(e){return accessFailure(e);}
}
