import OfficeCategories from '@/components/office-categories/OfficeCategories';
export default async function Page({searchParams}:{searchParams:Promise<{tab?:string|string[]}>}) {
 const {tab}=await searchParams;
 return <OfficeCategories company="alislah" activeTab={tab==='work'||tab==='takamol'?tab:'offices'}/>;
}
