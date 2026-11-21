import {notFound} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import {customerChatStaff} from '@/lib/lead-routing/customer-chat-staff';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import CustomerChat from '@/components/staff-dashboard/CustomerChat';

export const dynamic='force-dynamic';
export const metadata={title:'Customer Chat',robots:{index:false,follow:false}};

export default async function Page({params}:{params:Promise<{company:string;staffSlug:string}>}){
 const {company,staffSlug}=await params;
 if(!isCompanyId(company))notFound();
 const profile=await customerChatStaff(company);
 if(!profile)return <AccessUnavailable/>;
 if(profile.username!==staffSlug)notFound();
 return <CustomerChat company={company} profile={profile}/>;
}
