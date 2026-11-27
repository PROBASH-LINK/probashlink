import {notFound,redirect} from 'next/navigation';
import {currentAccess} from '@/lib/access-control/server';
import {workflowEntry} from '@/lib/workflow-center/server';
import {effectivePermissions} from '@/lib/access-control/policy';
import {isTargetRole} from '@/lib/access-control/registry';
import {AccessError} from '@/lib/security/access';
import WorkflowCenter from '@/components/workflow-center/WorkflowCenter';
import EnterpriseDisplay from '@/components/enterprise-ui/EnterpriseDisplay';

export const dynamic='force-dynamic';
export const metadata={title:'Workflow & Approval Center · Probash Link',robots:{index:false,follow:false}};

export default async function WorkflowPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const query=await searchParams;
  const {role,agency}=query;
  if(Object.keys(query).some(k=>k!=='role'&&k!=='agency')||(role!==undefined&&!isTargetRole(role))||
    (agency!==undefined&&(typeof agency!=='string'||agency.trim()!==agency||!agency||agency.length>128||!role)))notFound();
  const access=await currentAccess().catch((error:unknown)=>{
    if(!(error instanceof AccessError))throw error;
    if(error.status===401)redirect('/login');
    if(error.status===403||error.status===409)notFound();
    if(error.status!==503)throw error;
    return null;
  });
  if(!access)return <main className="mx-auto max-w-xl p-8"><h1>Workflow &amp; Approval Center · কাজ ও অনুমোদন কেন্দ্র</h1>
    <p role="status">Workflow access is unavailable. কাজের অনুমতি এখন যাচাই করা যাচ্ছে না।</p></main>;
  const choices=access.choices.filter(workflowEntry).map(a=>({role:a.role,agencyId:a.agencyId,userId:a.userId,permissions:effectivePermissions(a)}));
  if(!choices.length||role&&!choices.some(c=>c.role===role&&(!agency||c.role==='master_admin'||c.agencyId===agency)))notFound();
  return <EnterpriseDisplay><WorkflowCenter key={choices[0].userId} userId={choices[0].userId} choices={choices.map(({role,agencyId,permissions})=>({role,agencyId,permissions}))}
    initialRole={role} initialAgency={agency}/></EnterpriseDisplay>;
}
