'use client';

import {useState} from 'react';
import {Cloud,MessageCircle,MessagesSquare,Unplug,Phone,MessageSquareText} from 'lucide-react';
import {companyLabels,type CompanyId} from '@/lib/companies/catalog';
import {signOut} from '@/lib/security/browser-session';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import {useStaffLanguage} from './StaffPreferences';
import StaffShell from './StaffShell';
import chat from './customer-chat.module.css';

const channels=[
 {id:'whatsapp',name:'WhatsApp',icon:MessageCircle,bn:'এই ওয়ার্কস্পেসে WhatsApp কাস্টমার ইনবক্সের সক্রিয় সংযোগ যাচাই হয়নি।',en:'No active WhatsApp customer inbox connection has been verified for this workspace.'},
 {id:'business',name:'WhatsApp Business API',icon:Cloud,bn:'পুরোনো Business API ইনবক্স ও রিপ্লাই বন্ধ। চালুর আগে এজেন্সি, Staff এবং Inquiry অনুযায়ী রাউটিং যাচাই করতে হবে।',en:'The legacy Business API inbox and reply paths are closed. Agency, Staff and inquiry routing must be verified before connecting.'},
 {id:'messenger',name:'Facebook Messenger',icon:MessagesSquare,bn:'পুরোনো Messenger ইনবক্স ও রিপ্লাই বন্ধ। চালুর আগে অনুমোদিত Page ও webhook সংযোগ যাচাই করতে হবে।',en:'The legacy Messenger inbox and reply paths are closed. The authorized Page and webhook must be verified before connecting.'},
 {id:'comments',name:'Facebook Page Comments',icon:MessageSquareText,bn:'Page grant ও feed অনুমতি যাচাই বাকি।',en:'Page grant and feed permissions require verification.'},
 {id:'calling',name:'WhatsApp ভয়েস কল',icon:Phone,bn:'Calling অনুমতি যাচাই বাকি।',en:'Calling permissions require verification.'},
] as const;

export default function CustomerChat({company,profile}:{company:CompanyId;profile:ManagementProfile}){
 const {language}=useStaffLanguage();
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const [selected,setSelected]=useState<(typeof channels)[number]['id']>('business');
 const channel=channels.find(item=>item.id===selected)!;
 const Icon=channel.icon;
 return <StaffShell company={company} profile={profile} onSignOut={()=>{void signOut();}}>
  <header className={chat.heading}>
   <div><p>{companyLabels[company]}</p><h1>{t('কাস্টমার চ্যাট','Customer Chat')}</h1></div>
  </header>
  <div className={chat.layout}>
   <section className={chat.channelPanel} aria-label={t('চ্যানেল','Channels')}>
    <h2>{t('চ্যানেল','Channels')}</h2>
    <div className={chat.channels} role="group" aria-label={t('চ্যানেল বাছুন','Choose a channel')}>
     {channels.filter(item=>item.id!=='whatsapp').map(({id,name,icon:ChannelIcon})=><button type="button" key={id} aria-pressed={selected===id} onClick={()=>setSelected(id)}>
      <ChannelIcon size={19} aria-hidden="true"/><span><strong>{name}</strong><small>{t('সংযোগ প্রস্তুত নয়','Connection unavailable')}</small></span>
     </button>)}
    </div>
   </section>
   <section className={chat.empty} aria-live="polite">
    <header><Icon size={22} aria-hidden="true"/><h2>{channel.name}</h2></header>
    <div className={chat.status}>
     <span className={chat.icon}><Unplug size={27} aria-hidden="true"/></span>
     <h3>{t('চ্যানেলের সংযোগ প্রয়োজন','Channel setup required')}</h3>
     <p>{channel[language]}</p>
     <small>{t('সংযোগ ও Staff অনুমতি যাচাই হলে কথোপকথন ও রিপ্লাই পাওয়া যাবে।','Conversations and replies become available after the connection and Staff access are verified.')}</small>
    </div>
   </section>
  </div>
 </StaffShell>;
}
