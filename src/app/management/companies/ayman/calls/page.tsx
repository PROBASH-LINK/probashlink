import {redirect} from 'next/navigation';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError} from '@/lib/security/access';
import HumanCallingPage from '@/components/live-chat/HumanCallingPage';
import {callUuid} from '@/lib/live-chat/human-calling';
export const dynamic='force-dynamic';
export const metadata={title:'Fly AYMAN · WhatsApp কল',robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{conversation?:string}>}){
 try{await requireCompanyAccess('ayman');}catch(e){if(e instanceof AccessError&&e.status<500)redirect(e.code==='ACCOUNT_SETUP_REQUIRED'?'/reset-password':'/login');throw e;}
 const query=await searchParams;
 return <HumanCallingPage company="ayman" conversation={callUuid(query.conversation)?query.conversation:null}/>;
}
