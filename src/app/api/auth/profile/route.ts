import {availableSpecialistDesks,normalizeManagementRole} from '@/lib/security/management-access';
import {requireKsaWorkspace} from '@/lib/security/ksa-workspace';
import {isIsolatedCompanyId} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import { requirePermission,accessFailure,AccessError } from '@/lib/security/access';
import { readJson, textField, privateHeaders } from '@/lib/security/http';
import { validProfileImage } from '@/lib/security/profile';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {requireGrandMasterOwner} from '@/lib/security/grand-master';
import {requireDashboardMaster} from '@/lib/access-control/master-dashboard';
import { authConfiguration } from '@/lib/security/auth-config';
export async function GET(request:Request){
 try{
  const parameters=new URL(request.url).searchParams;
  const view=parameters.get('view');
  const scope=(userId:string,binding:unknown[])=>Response.json({userId,binding:JSON.stringify(binding)},{headers:privateHeaders});
  if(view==='platform-scope'){
   const {authority}=await requireDashboardMaster();
   return scope(authority.userId,[authority.role]);
  }
  if(view==='master-scope'||view==='grand-master-scope'){
   const founder=view==='grand-master-scope';
   const actor=await (founder?requireGrandMasterOwner(request):requireMasterOwner(request));
   return scope(actor.user.id,[founder?'grand-master':'master',actor.organizationId,actor.masterStaffId]);
  }
  const company=parameters.get('company');if(isIsolatedCompanyId(company)){const actor=await requireCompanyAccess(company,request);if(view==='workspace-scope')return scope(actor.user.id,[company,actor.profile.identityScope,actor.profile.id,actor.companyRole,actor.profile.username,'organizationId' in actor.profile?actor.profile.organizationId:null]);return Response.json({...actor.profile,company},{headers:{'Cache-Control':'private, no-store'}});}
  const portal=parameters.get('portal');
  if(!portal || !['management','ksa','agent','remote'].includes(portal))throw new AccessError(400,'INVALID_PORTAL');
  if(portal==='ksa'){
   const {user,organizationId,profile}=await requireKsaWorkspace(request);
   if(view==='workspace-scope')return scope(user.id,[portal,organizationId,profile.id,profile.role,profile.name]);
   return Response.json(profile,{headers:privateHeaders});
  }
  const {supabase,user,organizationId,membership}=await requirePermission(`portal.${portal}`);
  const {data:mapping,error}=await supabase.from('app_memberships').select('legacy_table,legacy_id,portal').eq('user_id',user.id).eq('organization_id',organizationId).eq('portal',portal).eq('active',true).single();
  if(error)throw new AccessError(error.code==='PGRST116'?403:503,error.code==='PGRST116'?'ACCESS_DENIED':'ACCESS_MAPPING_NOT_READY');
  if(!mapping || mapping.portal!==portal || (portal==='management'&&mapping.legacy_table!=='staff_list'))throw new AccessError(403,'ACCESS_DENIED');
  const {preview}=await authConfiguration();
  // Navigation only renders identity text. Keep large editable assets in the
  // default response for the profile editor and existing clients.
  const staffSelection=view==='workspace'||view==='workspace-scope'?'id,name,username,role':'id,name,username,role,phone,image,signature_url,seal_url';
  const selections:Record<string,string>=preview?{staff_list:'id,name,username,role'}:{staff_list:staffSelection,agent_list:'id,full_name,status',remote_staff_list:'id,full_name,status'};
  if(!selections[mapping.legacy_table])throw new AccessError(403,'ACCESS_MAPPING_REQUIRED');
  const {data:row,error:rowError}=await supabase.from(mapping.legacy_table).select(selections[mapping.legacy_table]).eq('id',mapping.legacy_id).maybeSingle();
  if(rowError)throw new AccessError(503,'PROFILE_UNAVAILABLE');
  if(!row)throw new AccessError(403,'LEGACY_IDENTITY_UNAVAILABLE');
  const profile=row as unknown as {id:string;name?:string;full_name?:string;username?:string;role?:string;status?:string;image?:string;phone?:string;signature_url?:string;seal_url?:string};
  const managementRole=portal==='management'?normalizeManagementRole(profile.role):null;
  if(portal==='management'&&!managementRole)throw new AccessError(403,'ACCESS_DENIED');
  if(profile.status && !['Active','Approved','active','approved'].includes(profile.status))throw new AccessError(403,'ACCOUNT_INACTIVE');
  if(view==='workspace-scope')return scope(user.id,[portal,organizationId,profile.id,profile.role,profile.username,profile.name,
   ...(managementRole?[availableSpecialistDesks(managementRole,membership.permissions)]:[])]);
  return Response.json({id:profile.id,name:profile.name||profile.full_name,username:profile.username,role:profile.role,image:profile.image,phone:profile.phone,signature_url:profile.signature_url,seal_url:profile.seal_url,organizationId},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return accessFailure(error);}
}

export async function PATCH(request: Request) {
  try {
    const { supabase, user, organizationId } = await requirePermission('portal.management', request);
    if((await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
    const { data: mapping, error } = await supabase.from('app_memberships')
      .select('legacy_table,legacy_id,portal').eq('user_id', user.id).eq('organization_id', organizationId).single();
    if (error || !mapping || mapping.portal !== 'management' || mapping.legacy_table !== 'staff_list') {
      throw new AccessError(403, 'ACCESS_DENIED');
    }
    const body = await readJson(request, 8 * 1024 * 1024);
    if (Object.keys(body).some(key => !['name','phone','image','signature_url','seal_url'].includes(key))) {
      throw new AccessError(400, 'INVALID_PROFILE_FIELD');
    }
    const updates = { name: textField(body.name, 150), phone: textField(body.phone, 30, false),
      image: body.image, signature_url: body.signature_url, seal_url: body.seal_url };
    const { data: current, error: readError } = await supabase.from('staff_list')
      .select('image,signature_url,seal_url').eq('id', mapping.legacy_id).single();
    if (readError || !current) throw new AccessError(503, 'PROFILE_UNAVAILABLE');
    for (const key of ['image','signature_url','seal_url'] as const) {
      // Existing references stay unchanged; new assets must be bounded raster bytes.
      if (updates[key] !== current[key] && !validProfileImage(updates[key], (key === 'image' ? 1 : 2) * 1024 * 1024)) {
        throw new AccessError(400, 'INVALID_PROFILE_IMAGE');
      }
    }
    const { data: saved, error: writeError } = await supabase.from('staff_list')
      .update(updates).eq('id', mapping.legacy_id).select('id').single();
    if (writeError || !saved) throw new AccessError(503, 'PROFILE_UPDATE_FAILED');
    return Response.json({ success: true }, { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
