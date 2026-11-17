import {isCompanyId} from '@/lib/companies/catalog';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {isUuid,sameOrigin} from '@/lib/security/policy';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {medicalCheckAccess} from '@/lib/medical-reports/server';
export const dynamic='force-dynamic';
export const runtime='nodejs';
type Context={params:Promise<{company:string}>};
export async function GET(request:Request,context:Context) {
 try{const {company}=await context.params;if(!isCompanyId(company))throw new AccessError(400,'INVALID_COMPANY');
  return Response.json(await(await medicalCheckAccess(company,request)).state(),{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
export async function POST(request:Request,context:Context) {
 if(previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')return previewBlockedResponse();
 try {
  if(!sameOrigin(request))throw new AccessError(403,'INVALID_ORIGIN');
  const {company}=await context.params;if(!isCompanyId(company))throw new AccessError(400,'INVALID_COMPANY');
  const body=await readJson(request,2048);
  if(Object.keys(body).some(k=>!['operation','requestId','data'].includes(k))||!isUuid(body.requestId)||!body.data||typeof body.data!=='object'||Array.isArray(body.data))throw new AccessError(400,'MEDICAL_INVALID_INPUT');
  const data=body.data as Record<string,unknown>;
  if(body.operation==='configure') {
   if(Object.keys(data).length!==1||typeof data.enabled!=='boolean')throw new AccessError(400,'MEDICAL_INVALID_INPUT');
   return Response.json(await(await medicalCheckAccess(company,request)).configure(data.enabled,body.requestId),{headers:privateHeaders});
  }
  if(body.operation==='enqueue') {
   if(Object.keys(data).some(k=>k!=='passportNumber')||(data.passportNumber!==undefined&&typeof data.passportNumber!=='string'))throw new AccessError(400,'MEDICAL_INVALID_INPUT');
   return Response.json(await(await medicalCheckAccess(company,request)).enqueue(data.passportNumber as string|undefined,body.requestId),{headers:privateHeaders});
  }
  throw new AccessError(400,'MEDICAL_INVALID_INPUT');
 }catch(error){return accessFailure(error);}
}
