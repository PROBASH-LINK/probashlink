import KsaExpenses from '@/components/ksa-expenses/KsaExpenses';
export default async function Page({searchParams}:{searchParams:Promise<{tab?:string|string[]}>}){const {tab}=await searchParams;return <KsaExpenses activeTab={tab==='work'?'work':'visa'}/>;}
