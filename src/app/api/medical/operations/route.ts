import {AccessError} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {customerPreviewDirectory} from '@/lib/medical/customer-order-directory';
import {masterOperationsView,isOperationsView,operationalActions,type OperationsPageView} from '@/lib/medical/operations-preview';
import {endMedicalOperationsSession,medicalOperationsActor,medicalOperationsHost,OperationsSessionError,startMedicalOperationsSession} from '@/lib/medical/operations-session';
import {readMedicalOperationsReport} from '@/lib/medical/operations-reports';
import {OperationsReportError} from '@/lib/medical/operations-report-types';
import {createOperationsStore} from '@/lib/medical/operations-store';
import {OperationsError,type OperationsActor} from '@/lib/medical/operations-types';

export const dynamic='force-dynamic';
export const runtime='nodejs';
function json(value:unknown,status=200,cookie?:string){
  const headers=new Headers(privateHeaders);
  if(cookie)headers.set('Set-Cookie',cookie);
  return Response.json(value,{status,headers});
}
function failure(error:unknown){
  if(error instanceof OperationsError||error instanceof OperationsSessionError||error instanceof OperationsReportError||error instanceof AccessError){
    return json({error:error.code.toLowerCase()},error.status);
  }
  return json({error:'preview_unavailable'},503);
}
function exact(body:Record<string,unknown>,...fields:string[]){
  if(Object.keys(body).length!==fields.length||fields.some(field=>!Object.hasOwn(body,field)))throw new OperationsError('invalid_input',400);
}
function access(actor:OperationsActor,view:OperationsPageView,store:ReturnType<typeof createOperationsStore>){
  if(masterOperationsView(view)&&actor.role!=='master')throw new OperationsError('forbidden',403);
  if(actor.role!=='backup')return;
  const scope=view==='today'||view==='automation'?'work':view==='exceptions'?'exceptions':null;
  if(!scope||!store.allows(actor,scope))throw new OperationsError('delegation_required',403);
}
function overview(request:Request,view:OperationsPageView){
  const actor=medicalOperationsActor(request);
  const directory=customerPreviewDirectory(),store=createOperationsStore(directory);
  access(actor,view,store);
  const workspace=store.view(actor);
  if(actor.role==='backup') return {workspace,report:null};
  const {metrics,finance,marketing,partners,geography,automation,targets,period,asOf,synthetic}=
    readMedicalOperationsReport(directory,{...actor,role:actor.role});
  return {workspace,report:{metrics,finance,marketing,partners,geography,automation,targets,period,asOf,synthetic}};
}
export async function GET(request:Request){
  try{
    medicalOperationsHost(request);
    const query=new URL(request.url).searchParams,view=query.get('view');
    if(query.size!==1)throw new OperationsError('invalid_input',400);
    if(view==='session'){
      const actor=medicalOperationsActor(request);
      if(actor.role==='backup'){
        const store=createOperationsStore(customerPreviewDirectory());
        const nomination=store.backupNomination(actor)?.nomination??null;
        const scope=store.allows(actor,'work')?'work':store.allows(actor,'exceptions')?'exceptions':null;
        return json({role:'backup',nomination,scope});
      }
      return json({role:actor.role,nomination:null,scope:null});
    }
    if(!isOperationsView(view))throw new OperationsError('invalid_input',400);
    return json(overview(request,view));
  }catch(error){return failure(error);}
}
const sectionActions:Partial<Record<OperationsPageView,readonly string[]>>={
  today:['sync','simulate','claim','escalate','resolve'],review:['sync'],exceptions:['sync','simulate','claim','escalate','resolve'],
  automation:['automation','preferences','simulate','summary'],configuration:['policy','delegate','revoke','preferences'],
};
export async function POST(request:Request){
  try{
    medicalOperationsHost(request);
    if(new URL(request.url).search)throw new OperationsError('invalid_input',400);
    const body=await readJson(request,4096);
    if(body.action==='start'){
      exact(body,'action','code');
      const started=startMedicalOperationsSession(request,body.code);
      if(started.actor.role==='backup')createOperationsStore(customerPreviewDirectory()).registerBackup(started.actor);
      return json({active:true},200,started.cookie);
    }
    const actor=medicalOperationsActor(request);
    if(body.action==='end'){
      exact(body,'action');
      return json({active:false},200,endMedicalOperationsSession(request));
    }
    exact(body,'view','command');
    const {view,command}=body;
    if(!isOperationsView(view)||!command||typeof command!=='object'||Array.isArray(command)){
      throw new OperationsError('invalid_input',400);
    }
    const input=command as Record<string,unknown>,action=typeof input.action==='string'?input.action:'';
    if(!operationalActions.some(allowed=>allowed===action)||!sectionActions[view]?.includes(action)||
      (view==='automation'&&action==='simulate'&&input.scenario!=='worker_failure')){
      throw new OperationsError('forbidden',403);
    }
    const directory=customerPreviewDirectory(),store=createOperationsStore(directory);
    access(actor,view,store);
    if(actor.role==='backup' && !['claim','resolve','automation'].includes(action))throw new OperationsError('forbidden',403);
    // Read source evidence server-side only. The caller cannot supply evidence or current source state.
    const signals=action==='sync'||action==='resolve'?
      readMedicalOperationsReport(directory,{...actor,role:actor.role==='master'?'master':'manager'}).signals:[];
    return json({workspace:await store.command(actor,input,{signals})});
  }catch(error){return failure(error);}
}
