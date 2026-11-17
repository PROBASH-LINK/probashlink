import FinanceCenter from '@/components/finance-center/FinanceCenter';
import {requirePermission} from '@/lib/security/access';
export default async function Page({searchParams}:{searchParams:Promise<{tab?:string|string[]}>}){
 const actor=await requirePermission('portal.management');
 const {data:m}=await actor.supabase.from('app_memberships').select('legacy_table,legacy_id').eq('user_id',actor.user.id).eq('organization_id',actor.organizationId).maybeSingle();
 let canManage=false;
 if(m?.legacy_table==='staff_list'){const {data:s}=await actor.supabase.from('staff_list').select('id,role').eq('id',m.legacy_id).maybeSingle();canManage=s?.role==='Admin';}
 const {tab}=await searchParams;
 return <FinanceCenter canManage={canManage} activeTab={canManage&&(tab==='savings'||tab==='returns')?tab:'commission'}/>;
}
