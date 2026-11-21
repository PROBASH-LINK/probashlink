import 'server-only';
import {notFound,redirect} from 'next/navigation';
import type {CompanyId} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError,requirePermission} from '@/lib/security/access';
import {staffCustomerChatHref} from './customer-chat-path';

async function readStaffProfile(company:CompanyId){
 if(company!=='alislah')return (await requireCompanyAccess(company)).profile;
 const {supabase,user,organizationId}=await requirePermission('portal.management');
 const mapping=await supabase.from('app_memberships').select('legacy_table,legacy_id,verified_at')
  .eq('user_id',user.id).eq('organization_id',organizationId).maybeSingle();
 if(mapping.error)throw new AccessError(503,'ACCESS_MAPPING_NOT_READY');
 if(mapping.data?.legacy_table!=='staff_list'||!mapping.data.verified_at)notFound();
 const {data,error}=await supabase.from('staff_list').select('id,name,username,role')
  .eq('id',mapping.data.legacy_id).maybeSingle();
 if(error)throw new AccessError(503,'PROFILE_UNAVAILABLE');
 return data;
}

export async function customerChatStaff(company:CompanyId) {
 try {
  const profile=await readStaffProfile(company);
  if(profile?.role!=='Staff'||!staffCustomerChatHref(company,profile.username))notFound();
  return profile;
 }catch(error){
  if(!(error instanceof AccessError))throw error;
  if(error.status===401)redirect('/login');
  if(error.status===403||error.status===404)notFound();
  return null;
 }
}
