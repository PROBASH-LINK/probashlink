import {redirect} from 'next/navigation';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import {createServerSupabase} from '@/utils/supabase/server';
import {isIsolatedCompanyId} from '@/lib/companies/catalog';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Company workspace'},robots:{index:false,follow:false}};
export default async function Page(){
 try{await requireMasterOwner();redirect('/admin?view=companies');}catch(error){
 if(!(error instanceof AccessError))throw error;
 if(error.status>=500)return <AccessUnavailable/>;
 if(error.status===401)redirect('/login');
 const client=await createServerSupabase();const {data,error:readError}=await client.rpc('app_my_isolated_company_access');
 if(readError){if(readError.code!=='42501')return <AccessUnavailable/>;redirect('/login');}
 if(!isIsolatedCompanyId(data?.company))redirect('/login');
 redirect(`/management/companies/${data.company}`);
 }
}
