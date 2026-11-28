import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import AgencyBoard,{type AttentionItem} from '@/components/workflow-engine/AgencyBoard';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import {AccessError} from '@/lib/security/access';
import {agencySlugPattern} from '@/lib/workflow-engine/contracts';
import {dhakaToday,readBoard,readQueue,requireWorkflowMaster} from '@/lib/workflow-engine/server';
import {notFound,redirect} from 'next/navigation';

export const dynamic='force-dynamic';
export const metadata={title:{absolute:'ওয়ার্কফ্লো বোর্ড · Master Dashboard'},robots:{index:false,follow:false}};

/** One registry agency's board. The slug is validated by shape here and by the registry in the database. */
export default async function Page({params}:{params:Promise<{company:string}>}){
 const {company}=await params;
 if(!agencySlugPattern.test(company)||company.length>60)notFound();
 let actor;
 try{actor=await requireWorkflowMaster();}catch(error){
  if(error instanceof AccessError&&error.status===401)redirect('/login');
  if(error instanceof AccessError&&error.status===403)redirect('/management/dashboard');
  return <AccessUnavailable/>;
 }
 let board;
 try{board=await readBoard(actor,company);}catch(error){
  if(error instanceof AccessError&&(error.status===404||error.code==='INVALID_COMPANY'))notFound();
  throw error;
 }
 // The Today panel: scheduled and failed rows of the stages whose counts say they have any, through the existing queue read.
 const reads=board.data.catalog.filter(entry=>entry.active).flatMap(entry=>{
  const count=board.data.agency.counts[entry.key];
  return [count?.scheduled?{stage:entry.key,status:'scheduled' as const}:null,count?.failed?{stage:entry.key,status:'failed' as const}:null].filter(read=>read!==null);
 });
 const attention:AttentionItem[]=(await Promise.all(reads.map(read=>readQueue(actor,company,read.stage,{status:read.status,limit:100})
  .then(result=>result.data.items.map(item=>({...item,stage:read.stage}))).catch(()=>[] as AttentionItem[])))).flat();
 return <MasterDashboard initialView="operations" initialScope="all" verifiedAccount={actor.user.email} grandMasterEligible={isConfiguredGrandMaster(actor.user.id)} embeddedPage={{bn:'ওয়ার্কফ্লো বোর্ড · '+board.data.agency.name,en:'Workflow board · '+board.data.agency.name}}>
  <AgencyBoard mode={board.mode} board={board.data} attention={attention} today={dhakaToday()}/>
 </MasterDashboard>;
}
