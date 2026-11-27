import FinanceCenter from '@/components/finance-center/FinanceCenter';
import {redirect} from 'next/navigation';
import {canOpenManagementPath} from '@/lib/security/management-access';
import {requireManagementWorkspaceRole} from '@/lib/security/management-workspace';
export default async function Page({searchParams}:{searchParams:Promise<{tab?:string|string[]}>}){
 const role=await requireManagementWorkspaceRole();
 if(!canOpenManagementPath(role,'/management/dashboard/finance-center'))redirect('/management/dashboard');
 const canManage=role==='Admin';
 const {tab}=await searchParams;
 return <FinanceCenter canManage={canManage} activeTab={canManage&&(tab==='savings'||tab==='returns')?tab:'commission'}/>;
}
