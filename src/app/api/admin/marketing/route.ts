import {AccessError,accessFailure} from '@/lib/security/access';
import {readJson,privateHeaders} from '@/lib/security/http';
import {sameOrigin,isUuid} from '@/lib/security/policy';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {marketingAccess,marketingGenerate} from '@/lib/marketing-agent/server';
import {marketingProfile,marketingDate,safeText} from '@/lib/marketing-agent/model';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
function company(value:unknown){if(value!=='alislah')throw new AccessError(400,'MARKETING_COMPANY_NOT_ENABLED');}
export async function GET(request:Request){try{
 const url=new URL(request.url);company(url.searchParams.get('company'));
 const page=Number(url.searchParams.get('page')||0);if(!Number.isSafeInteger(page)||page<0||page>1000)throw new AccessError(400,'INVALID_MARKETING_INPUT');
 const context=await marketingAccess(request);return Response.json(await context.rpc('state',{page}),{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  if(!sameOrigin(request))throw new AccessError(403,'INVALID_ORIGIN');
  const body=await readJson(request,24000);company(body.company);
  if(Object.keys(body).some(k=>!['company','operation','requestId','data'].includes(k))||typeof body.requestId!=='string'||!isUuid(body.requestId)||!body.data||typeof body.data!=='object'||Array.isArray(body.data))throw new AccessError(400,'INVALID_MARKETING_INPUT');
  const data=body.data as Record<string,unknown>,context=await marketingAccess(request);
  if(body.operation==='profile.save'){
   if(Object.keys(data).some(k=>!['profile','revision'].includes(k))||!Number.isSafeInteger(data.revision)||Number(data.revision)<0)throw new AccessError(400,'INVALID_MARKETING_INPUT');
   return Response.json(await context.rpc('profile.save',{profile:marketingProfile(data.profile),revision:data.revision},body.requestId),{headers:privateHeaders});
  }
  if(body.operation!=='generate'||Object.keys(data).some(k=>!['mode','message','startDate','revision'].includes(k))||!['chat','plan'].includes(String(data.mode))||!Number.isSafeInteger(data.revision)||Number(data.revision)<0)throw new AccessError(400,'INVALID_MARKETING_INPUT');
  const mode=data.mode as 'chat'|'plan',message=safeText(data.message,4000),startDate=marketingDate(data.startDate);
  const claimed=await context.rpc('run.claim',{mode,message,startDate,revision:data.revision},body.requestId);
  if(!claimed.claimed)return Response.json({run:claimed.run},{headers:privateHeaders});
  try{
   const output=await marketingGenerate({mode,message,startDate,profile:claimed.snapshot.profile,approvedFacts:claimed.snapshot.approvedFacts,history:claimed.history});
   const result=await context.rpc('run.complete',{output},body.requestId);
   return Response.json(result,{headers:privateHeaders});
  }catch(e){
   await context.rpc('run.fail',{error:e instanceof AccessError?e.code:'MARKETING_GENERATION_FAILED'},body.requestId).catch(()=>undefined);
   throw e;
  }
 }catch(e){if(e instanceof Error&&e.message==='INVALID_MARKETING_INPUT')return accessFailure(new AccessError(400,e.message));return accessFailure(e);}
}
