import {requirePermission,AccessError,accessFailure} from '@/lib/security/access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {readThawabetReport} from '@/lib/companies/report-gateway';
import {loadOverview} from '@/lib/dashboard/load-overview';
import {companies,type IsolatedCompanyId} from '@/lib/companies/catalog';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  requireCompanyWorkspaces();const actor=await requirePermission('portal.management',request);
  const {data:{session}}=await actor.supabase.auth.getSession();if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  // The Thawabet report RPC verifies its unique active owner, not a client role.
  const isolated=await Promise.all((Object.keys(companies) as (keyof typeof companies)[]).filter((company):company is IsolatedCompanyId=>company!=='alislah').map(async id=>{
   const report=await readThawabetReport(session.access_token,fetch,id);return {id,leads:report.leads,passports:report.passports};
  }));
  const alislah=await loadOverview(request);
  const rows=[{id:'alislah',leads:alislah.leads,passports:alislah.passports},...isolated];
  return Response.json({checkedAt:new Date().toISOString(),companies:rows,totalLeads:rows.reduce((sum,row)=>sum+row.leads,0),totalPassports:rows.reduce((sum,row)=>sum+row.passports,0)},{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){if(error instanceof Error&&error.message==='COMPANY_ACCESS_DENIED')return accessFailure(new AccessError(403,'COMPANY_ACCESS_DENIED'));return accessFailure(error);}
}
