import {notFound} from 'next/navigation';
import {headers} from 'next/headers';
import {isCompanyId} from '@/lib/companies/catalog';
import {customerChatStaff} from '@/lib/lead-routing/customer-chat-staff';
import {officialMetaMockToken} from '@/lib/lead-routing/official-meta-mock';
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
 const host=(await headers()).get('host');
 const mockToken=officialMetaMockToken();
 const mock=company==='mahmuda'&&(host==='localhost:3000'||host==='127.0.0.1:3000')&&Boolean(mockToken);
 const candidates=[
  ['business','whatsapp'],['messenger','messenger'],['comments','comment'],['calling','call'],
 ] as const;
 const configured=process.env.OFFICIAL_META_ENABLED_CHANNELS?.split(',')??[];
 const enabledChannels=candidates
  .filter(([,channel])=>mock || (process.env.VERCEL_ENV!=='preview' && !mockToken &&
    process.env.OFFICIAL_META_INBOX_ENABLED==='true' && configured.includes(channel)))
  .map(([id])=>id);
 const replyEnabled=mock || (process.env.VERCEL_ENV!=='preview' &&
   process.env.OFFICIAL_META_STAFF_REPLY_ENABLED==='true');
 return <CustomerChat mock={mock} company={company} profile={profile} enabledChannels={enabledChannels} replyEnabled={replyEnabled}/>;
}
