import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import WorkflowMatrix from '@/components/workflow-engine/WorkflowMatrix';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import {AccessError} from '@/lib/security/access';
import {readMatrix,requireWorkflowMaster} from '@/lib/workflow-engine/server';
import {redirect} from 'next/navigation';

export const dynamic='force-dynamic';
export const metadata={title:{absolute:'ওয়ার্কফ্লো বোর্ড · Master Dashboard'},robots:{index:false,follow:false}};

/** The Workflow card's destination: one board for every registry agency. The Master guard is the page's; the
 * database re-checks the Master on every read. Nothing here imports the hardcoded company catalogue. */
export default async function Page(){
 let actor;
 try{actor=await requireWorkflowMaster();}catch(error){
  if(error instanceof AccessError&&error.status===401)redirect('/login');
  if(error instanceof AccessError&&error.status===403)redirect('/management/dashboard');
  return <AccessUnavailable/>;
 }
 let matrix:Awaited<ReturnType<typeof readMatrix>>|null=null, failure:string|null=null;
 try{matrix=await readMatrix(actor);}catch(error){
  if(!(error instanceof AccessError))throw error;
  failure=error.code;
 }
 return <MasterDashboard initialView="operations" initialScope="all" verifiedAccount={actor.user.email} grandMasterEligible={isConfiguredGrandMaster(actor.user.id)} embeddedPage={{bn:'ওয়ার্কফ্লো বোর্ড',en:'Workflow board'}}>
  <WorkflowMatrix mode={matrix?.mode??'live'} snapshot={matrix?.data??null} error={failure}/>
 </MasterDashboard>;
}
