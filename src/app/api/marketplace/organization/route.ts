import {isCompanyId} from '@/lib/companies/catalog';
import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import {agencyRegistrationEnabled} from '@/lib/lead-routing/agency-intake-policy';
import {AccessError,accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders,readJson,textField} from '@/lib/security/http';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {isUuid} from '@/lib/security/policy';
import {workspaceReadOrigin,workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {isWorkspaceDesk} from '@/lib/security/workspace-desks';
import {createServerSupabase} from '@/utils/supabase/server';

export const dynamic='force-dynamic';
const memberActions=['profile','admin','staff','revoke'];
const masterActions=['approve','provision','owner','activate',...memberActions];
const targetActions=['owner','admin','staff','revoke'];

async function handle(request:Request){
  if(!centralCommunicationEnabled())return new Response(null,{status:404,headers:privateHeaders});
  try{
    const write=request.method==='PATCH';
    if(!(write?workspaceSameOrigin:workspaceReadOrigin)(request,process.env.APP_ORIGIN))throw new AccessError(403,'INVALID_ORIGIN');
    if(write&&!agencyRegistrationEnabled())throw new AccessError(403,'REGISTRY_WRITES_DISABLED');
    const config=await authConfiguration();
    if(config.preview||config.url!==ownerPilotOrigin)throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    const query=new URL(request.url).searchParams;
    const agency=query.get('agency');
    const master=query.get('scope')==='master';
    const roles=query.get('section')==='roles';
    if(!agency||agency.length>60||!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(agency)||isCompanyId(agency)||
       [...query.keys()].some(key=>!['agency','scope','section','page'].includes(key)||query.getAll(key).length!==1)||
       (query.has('scope')&&!master)||(query.has('section')&&!roles)||(query.has('page')&&(!roles||write)))throw new AccessError(400,'INVALID_AGENCY');
    const actor=master?await requireMasterOwner(request):null;
    const client=actor?.supabase??await createServerSupabase();
    if(roles){
      const page=query.get('page')??'1';
      if(!/^[1-9][0-9]{0,2}$/.test(page)||Number(page)>400)throw new AccessError(400,'INVALID_PAGE');
      const args:Record<string,unknown>={p_agency:agency,p_org:actor?.organizationId??null,p_action:'directory',p_page:Number(page)};
      if(write){
        const body=await readJson(request,1024);
        if(!isUuid(body.subject)||(body.action!=='set'&&body.action!=='clear')||
          Object.keys(body).some(key=>!['action','subject','label'].includes(key))||
          (body.action==='set'?!isWorkspaceDesk(body.label):body.label!==undefined))throw new AccessError(400,'INVALID_ROLE');
        Object.assign(args,{p_action:body.action,p_subject:body.subject,p_label:body.label??null});
      }
      const {data,error}=await client.rpc('app_dashboard_workspace_role',args);
      if(error?.code==='42501')throw new AccessError(403,error.message==='AAL2_REQUIRED'?'AAL2_REQUIRED':'WORKSPACE_ACCESS_DENIED');
      if(error?.code==='22023')throw new AccessError(400,'INVALID_ROLE');
      if(error||!(write?data?.saved===true:Array.isArray(data)))throw new AccessError(503,'WORKSPACE_UNAVAILABLE');
      return Response.json(data,{headers:privateHeaders});
    }
    let action='read';
    const args:Record<string,unknown>={p_organization:actor?.organizationId??null,p_agency:agency};
    if(write){
      const body=await readJson(request,2048);
      if(typeof body.action!=='string'||!(master?masterActions:memberActions).includes(body.action))throw new AccessError(400,'INVALID_ACTION');
      action=body.action;
      const fields=action==='profile'?['action','name','registration','accent']:targetActions.includes(action)?['action','subject']:['action'];
      if(Object.keys(body).length!==fields.length||Object.keys(body).some(key=>!fields.includes(key)))throw new AccessError(400,'INVALID_INPUT');
      if(targetActions.includes(action)){
        if(!isUuid(body.subject))throw new AccessError(400,'INVALID_ACCOUNT');
        args.p_target=body.subject;
      }
      if(action==='profile'){
        if(typeof body.accent!=='string'||!/^#[0-9a-f]{6}$/i.test(body.accent))throw new AccessError(400,'INVALID_ACCENT');
        Object.assign(args,{p_name:textField(body.name,120),p_registration:textField(body.registration,80,false),p_accent:body.accent});
      }
    }
    const {data,error}=await client.rpc('app_organization_lifecycle',{...args,p_action:action});
    if(error?.code==='42501')throw new AccessError(403,'WORKSPACE_ACCESS_DENIED');
    if(error?.code==='22023')throw new AccessError(400,'INVALID_WORKSPACE_CONFIGURATION');
    if(error?.code==='40001'||error?.code==='23505')throw new AccessError(409,'WORKSPACE_STATE_CHANGED');
    if(error?.code==='P0002')throw new AccessError(404,'WORKSPACE_NOT_FOUND');
    if(error||data?.agency!==agency||!['pending','approved','provisioned','active'].includes(data.phase))throw new AccessError(503,'WORKSPACE_UNAVAILABLE');
    return Response.json(data,{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
export const GET=handle;
export const PATCH=handle;
