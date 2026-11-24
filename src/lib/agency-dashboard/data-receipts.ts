import 'server-only';
import { effectivePermissions, type Authority } from '@/lib/access-control/policy';
import { pageSize } from '@/lib/central-dashboard/data';
import { requireNativeCompanyOwnerOrAdmin } from '@/lib/central-dashboard/data-company-report';
import { companyBusinessData } from '@/lib/companies/business-data';
import { requireCompanyWorkspaces } from '@/lib/companies/server-config';
import { requireAgencyAdmin } from './server';
import { denied, object, positiveId, type AgencyQuery } from './data';
import type { AgencyRow, AgencyWorkspace } from './contract';

const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;

function receiptPage(source:unknown,page:number) {
  if(!object(source)||source.company!=='thawabet'||!count(source.total)||!Array.isArray(source.rows)||
    source.rows.length>pageSize||(source.page!==undefined&&source.page!==page)||
    (source.pageSize!==undefined&&source.pageSize!==pageSize)||
    source.rows.length!==Math.min(pageSize,Math.max(0,source.total-page*pageSize)))return null;
  const rows:AgencyRow[]=[];
  for(const r of source.rows) {
    if(!object(r)||(r.company!==undefined&&r.company!=='thawabet'))return null;
    const id=typeof r.id==='string'?r.id:Number.isSafeInteger(r.id)?String(r.id):'';
    if(!positiveId(id))return null;
    const status=typeof r.status==='string' && ['approved','pending','rejected','cancelled','voided','draft'].includes(r.status.toLowerCase())
      ? r.status.toLowerCase() : 'unknown';
    const row:AgencyRow={id,label:'রসিদ #'+id,status};
    const currency=r.currency??source.currency,amount=typeof r.amount==='number'&&Number.isSafeInteger(r.amount)?String(r.amount):r.amount;
    if(currency==='BDT'&&typeof amount==='string'&&/^-?\d{1,13}(\.\d{1,2})?$/.test(amount))row.detail=amount+' BDT';
    if(typeof r.created_at==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(r.created_at)&&Number.isFinite(Date.parse(r.created_at)))row.updatedAt=r.created_at;
    rows.push(row);
  }
  return new Set(rows.map(row=>row.id)).size===rows.length?{rows,total:source.total}:null;
}

export async function addNativeReceipts(request:Request,input:AgencyQuery,authority:Authority,payload:AgencyWorkspace):Promise<AgencyWorkspace> {
  const agency=input.agency;
  if(agency!=='thawabet'||authority.role!=='agency_admin'||authority.platformMaster||authority.agencyId!==agency||payload.agencyId!==agency||
    payload.resource!=='finance'||payload.state!=='unavailable'||input.status||!effectivePermissions(authority).includes('finance.receipt.view')||
    (process.env.PROBASHLINK_DATABASE_MODE!=='central'&&process.env.THAWABET_WORKSPACE_DATA_MODE!=='destination'))return payload;
  let result:ReturnType<typeof receiptPage>=null;
  try {
    requireCompanyWorkspaces();
    const actor=await requireNativeCompanyOwnerOrAdmin(request,agency,authority.userId);
    const route=new Request(new URL('/api/companies/thawabet/receipts',request.url),{headers:request.headers,signal:request.signal});
    const {client}=await companyBusinessData(actor,route);
    const {data,error}=await client.rpc('thawabet_receipts_read',{p_view:'receipts',p_search:input.query,p_page:input.page,p_document:null});
    if(!error) {
      const parsed=receiptPage(data,input.page);
      if(parsed) {
        const after=await requireNativeCompanyOwnerOrAdmin(request,agency,authority.userId);
        if(after.profile.id===actor.profile.id && after.companyRole===actor.companyRole)result=parsed;
      }
    }
  } catch { /* The independently authorized receipt source was unavailable. */ }
  const {authority:fresh}=await requireAgencyAdmin(agency,'finance.receipt.view');
  if(fresh.role!=='agency_admin'||fresh.platformMaster||fresh.userId!==authority.userId||fresh.agencyId!==agency||
    effectivePermissions(fresh).join(',')!==effectivePermissions(authority).join(','))return denied();
  if(!result)return payload;
  const state=result.total?'available':'empty';
  return {...payload,...result,state,recordSource:'agency-receipts',recordCheckedAt:new Date().toISOString(),
    hasMore:result.total>(input.page+1)*pageSize,
    metrics:payload.metrics.map(m=>m.key==='finance'&&m.state==='unavailable'?{...m,state,value:result.total}:m)};
}
