import 'server-only';
import {requireCompanyAccess} from '@/lib/companies/access';
import {companyBusinessData} from '@/lib/companies/business-data';
import type {CompanyId} from '@/lib/companies/catalog';
import {AccessError,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {previewRuntime} from '@/lib/security/preview-write-policy';

export async function operationsBusinessClient(company: CompanyId, request: Request, readOnlyPost=false) {
  const write=!readOnlyPost&&!['GET','HEAD'].includes(request.method);
  if(write && (previewRuntime(process.env)||process.env.VERCEL_ENV==='preview'||(await authConfiguration()).preview))throw new AccessError(403,'PREVIEW_READ_ONLY');
  if(company==='alislah')return (await requirePermission('portal.management',request)).supabase;
  const actor=await requireCompanyAccess(company,request);
  if(actor.companyRole!=='operations'||actor.profile.identityScope!=='company')throw new AccessError(403,'OPERATIONS_ACCESS_DENIED');
  const {client}=await companyBusinessData(actor,readOnlyPost?new Request(request.url,{method:'GET',headers:request.headers,signal:request.signal}):request);
  return client;
}
