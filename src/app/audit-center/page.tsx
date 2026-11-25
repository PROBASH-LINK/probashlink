import {notFound,redirect} from 'next/navigation';
import AuditCenter from '@/components/audit-center/AuditCenter';
import EnterpriseDisplay from '@/components/enterprise-ui/EnterpriseDisplay';
import {currentAccess} from '@/lib/access-control/server';
import {isTargetRole} from '@/lib/access-control/registry';
import {canReadAudit} from '@/lib/audit-center/access';
import {AccessError} from '@/lib/security/access';

export const dynamic='force-dynamic';
export const metadata={title:'Audit Center · Probash Link',robots:{index:false,follow:false}};

export default async function AuditPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const params=await searchParams;
  const {role,agency}=params;
  if(Object.keys(params).some(k=>k!=='role'&&k!=='agency')||(role!==undefined&&!isTargetRole(role))||
    (agency!==undefined&&(typeof agency!=='string'||!agency.trim()||agency.length>128||!role)))notFound();
  const access=await currentAccess().catch((error:unknown)=>{
    if(!(error instanceof AccessError))throw error;
    if(error.status===401)redirect('/login');
    if(error.status===403||error.status===409)notFound();
    if(error.status!==503)throw error;
    return null;
  });
  if(!access)return <main className="mx-auto max-w-xl p-8"><h1>Audit Center · অডিট কেন্দ্র</h1>
    <p role="status">Audit access is unavailable. অডিটের অনুমতি যাচাই করা যাচ্ছে না।</p></main>;
  const allowed=access.choices.filter(canReadAudit);
  if(!allowed.length||role&&!allowed.some(a=>a.role===role&&(a.platformMaster||!agency||a.agencyId===agency)))notFound();
  return <EnterpriseDisplay><AuditCenter userId={allowed[0].userId} choices={allowed.map(a=>({role:a.role,agencyId:a.agencyId}))}
    initialRole={role} initialAgency={agency}/></EnterpriseDisplay>;
}
