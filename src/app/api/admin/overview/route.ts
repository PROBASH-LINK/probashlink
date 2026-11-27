import {AccessError,accessFailure} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {requireGrandMasterOwner} from '@/lib/security/grand-master';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {portfolioCsv} from '@/lib/master-dashboard/export';
import {loadMasterSnapshot} from '@/lib/master-dashboard/load';
export const dynamic='force-dynamic';
export async function GET(request:Request){
  try {
    const query=new URL(request.url).searchParams;
    const actor=await (query.get('workspace')==='grand-master'?requireGrandMasterOwner(request):requireMasterOwner(request));
    requireCompanyWorkspaces();
    const {data:{session}}=await actor.supabase.auth.getSession();
    if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
    const exportCsv=query.get('format')==='csv';
    const snapshot=await loadMasterSnapshot(request,{request,actor},!exportCsv&&query.get('details')==='executive');
    if(exportCsv){
      const csv=portfolioCsv(snapshot);
      if(csv===null)throw new AccessError(503,'PORTFOLIO_REPORT_INCOMPLETE');
      return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename=company-portfolio-${snapshot.checkedAt.slice(0,10)}.csv`,'Cache-Control':'private, no-store','Vary':'Cookie'}});
    }
    return Response.json(snapshot,{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
  }catch(error){return accessFailure(error);}
}
