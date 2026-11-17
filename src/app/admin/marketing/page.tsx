import {notFound,redirect} from 'next/navigation';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import MarketingWorkspace from '@/components/marketing-agent/MarketingWorkspace';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Marketing Agent · AL ISLAH'},robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{company?:string}>}){
 const query=await searchParams;if(query.company&&query.company!=='alislah')notFound();
 try{await requireMasterOwner();}catch(e){if(e instanceof AccessError&&e.status===401)redirect('/login');if(e instanceof AccessError&&e.status===403)redirect('/admin');throw e;}
 return <MarketingWorkspace/>;
}
