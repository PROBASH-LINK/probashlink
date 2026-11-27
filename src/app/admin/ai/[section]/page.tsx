import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import {notFound,redirect} from 'next/navigation';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import {aiCompany} from '@/lib/master-ai/company';
import {aiSections} from '@/lib/ai-center/navigation';
import {thawabetAiContext} from '@/lib/master-ai/thawabet-server';
import MasterAiWorkspace from '@/components/master-dashboard/MasterAiWorkspace';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'AI Command Center · Master Dashboard'},robots:{index:false,follow:false}};
export default async function Page({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<{company?:string}>}){
 const {section}=await params;const query=await searchParams;const company=aiCompany(query.company??'alislah');
 if(!company||!aiSections.some(s=>s.slug===section))notFound();
 let actor;
 try{actor=await requireMasterOwner();if(company!=='alislah')await thawabetAiContext(undefined,company);}
 catch(e){if(e instanceof AccessError&&e.status===401)redirect('/login');if(e instanceof AccessError&&e.status===403)redirect('/admin');throw e;}
 return <MasterDashboard initialView="automation" initialScope={company} verifiedAccount={actor.user.email} grandMasterEligible={isConfiguredGrandMaster(actor.user.id)} embeddedPage={{bn:'এআই ও অটোমেশন',en:'AI & automation'}}><MasterAiWorkspace company={company} section={section as typeof aiSections[number]['slug']} /></MasterDashboard>;
}
