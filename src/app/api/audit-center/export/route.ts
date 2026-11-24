import {accessFailure,AccessError} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {auditFilters,isAuditUuid,invalid,rpcFilters} from '@/lib/audit-center/filters';
import {auditContext,rpcFailure} from '@/lib/audit-center/server';
import {auditPage,object,unavailable} from '@/lib/audit-center/presentation';
import {auditCsv} from '@/lib/audit-center/csv';

export const dynamic='force-dynamic';
export async function POST(request:Request){
  try{
    if(!workspaceSameOrigin(request,process.env.APP_ORIGIN)||request.headers.has('x-organization-id'))throw new AccessError(403,'ACCESS_DENIED');
    if(new URL(request.url).search)return invalid();
    const body=await readJson(request,8192);
    if(Object.keys(body).some(k=>!['filters','requestId','confirmed'].includes(k))||body.confirmed!==true||
      !isAuditUuid(body.requestId)||!object(body.filters))return invalid();
    const params=new URLSearchParams();
    for(const [key,value] of Object.entries(body.filters)){if(typeof value!=='string')return invalid();params.set(key,value);}
    const f=auditFilters(params,true);
    const {client,viewer,exportAllowed}=await auditContext(f);
    if(!exportAllowed)throw new AccessError(403,'EXPORT_NOT_ALLOWED');
    const {data,error}=await client.rpc('s17_audit_export',{...rpcFilters(f),p_request:body.requestId,p_confirmed:true});
    rpcFailure(error);
    if(!object(data)||data.requestId!==body.requestId||typeof data.exportId!=='string'||!/^access:[1-9]\d*$/.test(data.exportId))return unavailable();
    const page=auditPage(data,{...f,limit:500},viewer,true);
    if(!page.canExport||page.hasMore||page.summary.total!==page.items.length||['denied','unavailable'].includes(page.state))return unavailable();
    return new Response(auditCsv(page.items),{headers:{...privateHeaders,'Content-Type':'text/csv; charset=utf-8',
      'Content-Disposition':'attachment; filename="probashlink-audit-'+f.from+'-'+f.to+'.csv"','X-Audit-Export-Id':data.exportId}});
  }catch(error){return accessFailure(error);}
}
