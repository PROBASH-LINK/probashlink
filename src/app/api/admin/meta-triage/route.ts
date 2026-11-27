import {metaTriageWritesEnabled} from '@/lib/lead-routing/agency-intake-policy';
import {parseBindRequest,parseBindResult,parseMetaTriage,triageFailure} from '@/lib/lead-routing/meta-triage';
import {AccessError,accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders,readJson} from '@/lib/security/http';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';

import {parseOfficialIntakeRequest,parseOfficialIntakeResult} from '@/lib/lead-routing/official-whatsapp-intake';

export const dynamic='force-dynamic';

/** Central-only Master operation. The Master's own session calls the RPCs, so the
 * database verifies the identity; this route never holds a service credential. */
async function centralMaster(request:Request) {
 const config=await authConfiguration();
 if(config.url!==ownerPilotOrigin)throw new AccessError(503,'CENTRAL_AUTH_NOT_CONFIGURED');
 const readOnly=Boolean(config.preview)||!metaTriageWritesEnabled();
 if(request.method==='POST'&&readOnly)throw new AccessError(403,'PREVIEW_READ_ONLY');
 return {master:await requireMasterOwner(request),readOnly};
}

const rpcFailure=(error:{code?:string|null;message?:string|null})=>{
 const failure=triageFailure(error);
 return new AccessError(failure.status,failure.error);
};

export async function GET(request:Request) {
 try {
  if([...new URL(request.url).searchParams.keys()].length)throw new AccessError(400,'INVALID_TRIAGE');
  const {master,readOnly}=await centralMaster(request);
  const {data,error}=await master.supabase.rpc('app_master_meta_triage',{p_org:master.organizationId});
  if(error)throw rpcFailure(error);
  const triage=parseMetaTriage(data);
  if(!triage)throw new AccessError(503,'META_TRIAGE_UNAVAILABLE');
  return Response.json({...triage,readOnly},{headers:privateHeaders});
 } catch(error) { return accessFailure(error); }
}

export async function POST(request:Request) {
 try {
  const {master}=await centralMaster(request);
  const body=await readJson(request,4096);
  if(body?.kind==='intake'){
   const intake=parseOfficialIntakeRequest(body);
   if(!intake)throw new AccessError(400,'INVALID_TRIAGE');
   const {data,error}=await master.supabase.rpc('app_master_official_whatsapp_intake',{
    p_org:master.organizationId,p_event:intake.id,p_evidence:intake.evidence,
   });
   if(error)throw rpcFailure(error);
   const result=parseOfficialIntakeResult(data,intake);
   if(!result)throw new AccessError(503,'META_TRIAGE_UNAVAILABLE');
   return Response.json(result,{headers:privateHeaders});
  }
  const input=parseBindRequest(body);
  if(!input)throw new AccessError(400,'INVALID_TRIAGE');
  const {data,error}=await master.supabase.rpc('app_master_meta_bind',{
   p_org:master.organizationId,p_kind:input.kind,p_id:input.id,p_inquiry:input.inquiry,p_version:input.version,p_evidence:input.evidence,
  });
  if(error)throw rpcFailure(error);
  const result=parseBindResult(data,input);
  if(!result)throw new AccessError(503,'META_TRIAGE_UNAVAILABLE');
  return Response.json(result,{headers:privateHeaders});
 } catch(error) { return accessFailure(error); }
}
