import {AccessError,accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {requireGrandMasterOwner} from '@/lib/security/grand-master';
import {privateHeaders,readJson,textField} from '@/lib/security/http';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {isUuid} from '@/lib/security/policy';
import {workspaceReadOrigin,workspaceSameOrigin} from '@/lib/security/workspace-origin';

export const dynamic='force-dynamic';

async function handle(request:Request){
  try{
    const write=request.method==='PATCH';
    if(!(write?workspaceSameOrigin:workspaceReadOrigin)(request,process.env.APP_ORIGIN))throw new AccessError(403,'INVALID_ORIGIN');
    const actor=await requireGrandMasterOwner(request);
    const config=await authConfiguration();
    if(config.preview||config.url!==ownerPilotOrigin)throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    const query=new URL(request.url).searchParams;
    let args:{p_org:string;p_action:string;p_page?:number;p_value?:string;p_reason?:string;p_target?:string}={p_org:actor.organizationId,p_action:''};
    if(write){
      const body=await readJson(request,2048);
      const action=body.action;
      if(query.size||typeof action!=='string'||!['grant_master','revoke_master','grant_specialist','revoke_specialist','registry'].includes(action))throw new AccessError(400,'INVALID_ACTION');
      const allowed=['action','reason'];
      if(action!=='registry'){
        allowed.push('subject');
        if(!isUuid(body.subject))throw new AccessError(400,'INVALID_ACCOUNT');
        args.p_target=body.subject;
      }
      if(action==='registry'||action.endsWith('_specialist')){
        allowed.push('value');
        const choices=action==='registry'?['true','false']:['marketing','finance','it'];
        if(typeof body.value!=='string'||!choices.includes(body.value))throw new AccessError(400,'INVALID_VALUE');
        args.p_value=body.value;
      }
      if(Object.keys(body).some(key=>!allowed.includes(key)))throw new AccessError(400,'INVALID_INPUT');
      args.p_action=action;
      args.p_reason=textField(body.reason,500);
      if(args.p_reason.length<8)throw new AccessError(400,'REASON_REQUIRED');
    }else{
      const view=query.get('view');
      const page=query.get('page')??'1';
      if(!view||!['people','audit','settings'].includes(view)||!/^[1-9][0-9]{0,2}$/.test(page)||Number(page)>400||
        [...query.keys()].some(key=>!['view','page','q'].includes(key)||query.getAll(key).length!==1)||
        (query.has('q')&&view!=='people'))throw new AccessError(400,'INVALID_INPUT');
      args={...args,p_action:view,p_page:Number(page),p_value:textField(query.get('q')??'',80,false)};
    }
    const {data,error}=await actor.supabase.rpc('app_founder_dashboard',args);
    if(error?.code==='42501')throw new AccessError(403,error.message==='AAL2_REQUIRED'?'AAL2_REQUIRED':'GOVERNANCE_ACCESS_DENIED');
    if(error?.code==='22023')throw new AccessError(400,'INVALID_CONFIGURATION');
    if(error?.code==='P0002')throw new AccessError(404,'GRANT_NOT_FOUND');
    if(error?.code==='23505'||error?.code==='40001')throw new AccessError(409,'GOVERNANCE_STATE_CHANGED');
    if(error||!data)throw new AccessError(503,'GOVERNANCE_UNAVAILABLE');
    return Response.json(data,{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}

export const GET=handle;
export const PATCH=handle;
