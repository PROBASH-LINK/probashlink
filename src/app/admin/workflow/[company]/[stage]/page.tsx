import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import StageQueue from '@/components/workflow-engine/StageQueue';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import {AccessError} from '@/lib/security/access';
import {agencySlugPattern,stageKeyPattern} from '@/lib/workflow-engine/contracts';
import {sampleQueue} from '@/lib/workflow-engine/sample-data';
import {dhakaToday,readBoard,readQueue,requireWorkflowMaster} from '@/lib/workflow-engine/server';
import {notFound,redirect} from 'next/navigation';

export const dynamic='force-dynamic';
export const metadata={title:{absolute:'ওয়ার্কফ্লো queue · Master Dashboard'},robots:{index:false,follow:false}};

/** One stage's queue for one agency: the only place a stage is updated. The Open view is read as three status
 * lists (scheduled and in progress in full up to 100, pending a page at a time) so it can be grouped by urgency. */
export default async function Page({params}:{params:Promise<{company:string;stage:string}>}){
 const {company,stage}=await params;
 if(!agencySlugPattern.test(company)||company.length>60||!stageKeyPattern.test(stage))notFound();
 let actor;
 try{actor=await requireWorkflowMaster();}catch(error){
  if(error instanceof AccessError&&error.status===401)redirect('/login');
  if(error instanceof AccessError&&error.status===403)redirect('/management/dashboard');
  return <AccessUnavailable/>;
 }
 let board,scheduled,inProgress,pending;
 try{[board,scheduled,inProgress,pending]=await Promise.all([readBoard(actor,company),readQueue(actor,company,stage,{status:'scheduled',limit:100}),
  readQueue(actor,company,stage,{status:'in_progress',limit:100}),readQueue(actor,company,stage,{status:'pending'})]);}catch(error){
  if(error instanceof AccessError&&(error.status===404||error.code==='INVALID_COMPANY'||error.code==='INVALID_STAGE'))notFound();
  throw error;
 }
 const entry=board.data.catalog.find(item=>item.key===stage);
 if(!entry)notFound();
 const sampleAll=pending.mode==='sample'?sampleQueue(company,stage,{status:'all'})?.items:undefined;
 return <MasterDashboard initialView="operations" initialScope="all" verifiedAccount={actor.user.email} grandMasterEligible={isConfiguredGrandMaster(actor.user.id)} embeddedPage={{bn:entry.labelBn+' · '+board.data.agency.name,en:entry.labelEn+' · '+board.data.agency.name}}>
  <StageQueue mode={pending.mode} company={company} agencyName={board.data.agency.name} entry={entry} legacyFee={board.data.agency.legacyFeeStages.includes(stage)}
   counts={board.data.agency.counts[stage]} today={dhakaToday()} initial={{scheduled:scheduled.data,inProgress:inProgress.data,pending:pending.data}} sampleAll={sampleAll}/>
 </MasterDashboard>;
}
