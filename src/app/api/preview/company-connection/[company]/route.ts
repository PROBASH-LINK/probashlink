import {isIsolatedCompanyId} from '@/lib/companies/catalog';
import {anonymousCompanyTransport,localCompanyConnectionPreview} from '@/lib/companies/connection-transport';
import {privateHeaders} from '@/lib/security/http';

export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{company:string}>}){
 const {company}=await params;
 if(!localCompanyConnectionPreview(request)||!isIsolatedCompanyId(company))return new Response(null,{status:404,headers:privateHeaders});
 const probe=await anonymousCompanyTransport(company);
 return Response.json(probe,{status:probe.state==='anonymous-denied'?200:503,headers:privateHeaders});
}
