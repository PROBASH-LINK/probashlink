'use client';

import {useState} from 'react';
import {Cloud,MessageCircle,MessagesSquare,Unplug,Phone,MessageSquareText} from 'lucide-react';
import {companyLabels,type CompanyId} from '@/lib/companies/catalog';
import {signOut} from '@/lib/security/browser-session';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import {useStaffLanguage} from './StaffPreferences';
import StaffShell from './StaffShell';
import OfficialMetaInteractions from './OfficialMetaInteractions';
import OfficialMetaHistory from './OfficialMetaHistory';
import chat from './customer-chat.module.css';

const channels=[
 {id:'whatsapp',name:'WhatsApp',icon:MessageCircle,bn:'এই ওয়ার্কস্পেসে WhatsApp কাস্টমার ইনবক্সের সক্রিয় সংযোগ যাচাই হয়নি।',en:'No active WhatsApp customer inbox connection has been verified for this workspace.'},
 {id:'business',name:'WhatsApp Business API',icon:Cloud,bn:'অফিসিয়াল নম্বরের App–WABA grant, Cloud API যোগ্যতা এবং Staff রাউটিং যাচাই বাকি।',en:'The official number requires a verified App–WABA grant, Cloud API eligibility and Staff routing.'},
 {id:'messenger',name:'Facebook Messenger',icon:MessagesSquare,bn:'Page grant, pages_messaging এবং Messenger webhook যাচাই বাকি।',en:'Page grant, pages_messaging and the Messenger webhook require verification.'},
 {id:'comments',name:'Facebook Page Comments',icon:MessageSquareText,bn:'Page grant ও feed অনুমতি যাচাই বাকি।',en:'Page grant and feed permissions require verification.'},
 {id:'calling',name:'WhatsApp ভয়েস কল',icon:Phone,bn:'Calling অনুমতি যাচাই বাকি।',en:'Calling permissions require verification.'},
] as const;

type ChannelId=(typeof channels)[number]['id'];

export default function CustomerChat({company,profile,enabledChannels,mock=false,replyEnabled=false}:{company:CompanyId;profile:ManagementProfile;enabledChannels:readonly ChannelId[];mock?:boolean;replyEnabled?:boolean}){
 const {language}=useStaffLanguage();
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const [selected,setSelected]=useState<(typeof channels)[number]['id']>(mock?'business':enabledChannels[0]??'business');
 const channel=channels.find(item=>item.id===selected)!;
 const Icon=channel.icon;
 const active=enabledChannels.includes(selected);
 return <StaffShell company={company} profile={profile} onSignOut={()=>{void signOut();}}>
  <div className={chat.app}>
   <h1 className={chat.srOnly}>{companyLabels[company]} · {t('কাস্টমার চ্যাট','Customer Chat')}</h1>
   <div className={chat.layout}>
    <nav className={chat.rail} aria-label={t('চ্যানেল','Channels')}>
     <h2 className={chat.srOnly}>{t('চ্যানেল','Channels')}</h2>
     <div className={chat.channels} role="group" aria-label={t('চ্যানেল বাছুন','Choose a channel')}>
      {channels.filter(item=>!mock||item.id!=='whatsapp').map(({id,name,icon:ChannelIcon})=>{
       const label=mock&&id==='business'?t('সমন্বিত ইনবক্স','Unified inbox'):name;
       const state=mock?'mock':enabledChannels.includes(id)?'ready':'off';
       return <button type="button" key={id} data-channel={id} data-state={state} aria-pressed={selected===id} title={label} onClick={()=>setSelected(id)}>
        <span className={chat.railIcon}><ChannelIcon size={20} aria-hidden="true"/><i aria-hidden="true"/></span>
        <span className={chat.railText}><strong>{label}</strong><small>{mock?t('মক চ্যানেল','Mock channel'):enabledChannels.includes(id) ? t('স্টাফ ইনবক্স','Staff inbox') : t('সংযোগ প্রয়োজন','Connection required')}</small></span>
       </button>;})}
     </div>
    </nav>
    <section className={chat.main} aria-live="polite">
     <header className={chat.mainHeader}><Icon size={18} aria-hidden="true"/><h2>{mock&&selected==='business'?t('WhatsApp ও Messenger ইনবক্স','WhatsApp and Messenger inbox'):channel.name}</h2>{mock&&<strong className={chat.mockBadge}>{t('লোকাল মক · সব মেসেজ পরীক্ষার','LOCAL MOCK · test messages only')}</strong>}</header>
     {active && (selected==='comments'||selected==='calling')
       ? <OfficialMetaInteractions key={selected} surface={selected==='comments'?'comment':'call'} mock={mock} company={company} language={language}/>
       : active ? <OfficialMetaHistory mock={mock} replyEnabled={replyEnabled} staffName={profile.name} company={company} channel={mock&&selected==='business'?'all':selected==='business'?'whatsapp':'messenger'} language={language}/> : <div className={chat.status}>
      <span className={chat.icon}><Unplug size={27} aria-hidden="true"/></span>
      <h3>{t('চ্যানেলের সংযোগ প্রয়োজন','Channel setup required')}</h3>
      <p>{channel[language]}</p>
      <small>{t('সংযোগ ও Staff অনুমতি যাচাই হলে কথোপকথন ও রিপ্লাই পাওয়া যাবে।','Conversations and replies become available after the connection and Staff access are verified.')}</small>
     </div>}
    </section>
   </div>
  </div>
 </StaffShell>;
}
