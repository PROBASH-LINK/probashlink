import {notFound,redirect} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import {customerChatStaff} from '@/lib/lead-routing/customer-chat-staff';
import {staffCustomerChatHref} from '@/lib/lead-routing/customer-chat-path';
import AccessUnavailable from '@/components/auth/AccessUnavailable';

export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false}};

export default async function Page({params,searchParams}:{
 params:Promise<{company:string}>;
 searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
 const {company}=await params;
 if(!isCompanyId(company))notFound();
 const profile=await customerChatStaff(company,true);
 if(!profile)return <AccessUnavailable/>;
 const path=staffCustomerChatHref(company,profile.username);
 if(!path)notFound();
 const query=new URLSearchParams();
 for(const [name,value] of Object.entries(await searchParams)){
  for(const item of Array.isArray(value)?value:[value]){
   if(item!==undefined)query.append(name,item);
  }
 }
 redirect(query.size?path+'?'+query.toString():path);
}
