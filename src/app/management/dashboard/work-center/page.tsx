import OperationsRoleWorkspace from '@/components/operations/OperationsRoleWorkspace';
import WorkCenter from '@/components/work-center/WorkCenter';
export default async function WorkCenterPage({searchParams}:{searchParams:Promise<{tab?:string|string[]}>}){
 const {tab}=await searchParams;
 return <OperationsRoleWorkspace><WorkCenter company="alislah" activeTab={tab==='takamol'||tab==='bmet'?tab:'medical'}/></OperationsRoleWorkspace>;
}
