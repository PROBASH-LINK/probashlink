import {redirect} from 'next/navigation';
export default async function LeadCenterPage({searchParams}:{searchParams:Promise<{view?:string}>}){const {view}=await searchParams;redirect('/management/dashboard/whatsapp-chat'+(view==='report'?'?view=reports':''));}
