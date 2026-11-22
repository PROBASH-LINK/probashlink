'use client';

import {useState} from 'react';
import {Unplug,Phone} from 'lucide-react';
import type {ComponentType} from 'react';
import StaffDirectory from './StaffDirectory';
import {channelName} from './chat-copy';
import {companyLabels,type CompanyId} from '@/lib/companies/catalog';
import {signOut} from '@/lib/security/browser-session';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import {useStaffLanguage} from './StaffPreferences';
import StaffShell from './StaffShell';
import OfficialMetaInteractions from './OfficialMetaInteractions';
import OfficialMetaHistory from './OfficialMetaHistory';
import chat from './customer-chat.module.css';

/* Presentation-only brand glyphs (official silhouettes) so the rail reads at a glance. */
type IconProps={size?:number;'aria-hidden'?:boolean|'true'};
const glyph=(d:string,viewBox='0 0 24 24')=>function BrandGlyph({size=22}:IconProps){
 return <svg width={size} height={size} viewBox={viewBox} fill="currentColor" aria-hidden="true"><path d={d}/></svg>;
};
const WhatsAppGlyph=glyph('M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z');
const MessengerGlyph=glyph('M.001 11.639C.001 4.949 5.241 0 12.001 0S24 4.95 24 11.639c0 6.689-5.24 11.638-12 11.638-1.21 0-2.38-.16-3.47-.46a.96.96 0 00-.64.05l-2.39 1.05a.96.96 0 01-1.35-.85l-.07-2.14a.97.97 0 00-.32-.68A11.39 11.389 0 01.002 11.64zm8.32-2.19l-3.52 5.6c-.35.53.32 1.139.82.75l3.79-2.87c.26-.2.6-.2.87 0l2.8 2.1c.84.63 2.04.4 2.6-.48l3.52-5.6c.35-.53-.32-1.13-.82-.75l-3.79 2.87c-.25.2-.6.2-.86 0l-2.8-2.1a1.8 1.8 0 00-2.61.48z');
const FacebookGlyph=glyph('M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z');
const WhatsAppCallGlyph=({size=22}:IconProps)=><span className={chat.glyphStack}><WhatsAppGlyph size={size}/><Phone size={Math.round(size*.5)} strokeWidth={2.6} aria-hidden="true"/></span>;
const GroupGlyph=glyph('M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 .5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5ZM9 13c-3.6 0-7 1.9-7 4.6V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.4C16 14.9 12.6 13 9 13Zm7.6.3c1.9.6 3.9 1.9 3.9 4.3V20a1 1 0 0 1-1 1h-1.6v-3.4c0-1.7-.5-3.1-1.3-4.3Z');

const channels=[
 {id:'business',name:'WhatsApp Cloud API',icon:WhatsAppGlyph as ComponentType<IconProps>,bn:'পুরোনো বিজনেস API ইনবক্স ও রিপ্লাই বন্ধ। চালুর আগে এজেন্সি, স্টাফ এবং অনুসন্ধান অনুযায়ী রাউটিং যাচাই করতে হবে।',en:'The legacy Business API inbox and reply paths are closed. Agency, Staff and inquiry routing must be verified before connecting.'},
 {id:'messenger',name:'Messenger',icon:MessengerGlyph as ComponentType<IconProps>,bn:'পুরোনো মেসেঞ্জার ইনবক্স ও রিপ্লাই বন্ধ। চালুর আগে অনুমোদিত পেজ ও webhook সংযোগ যাচাই করতে হবে।',en:'The legacy Messenger inbox and reply paths are closed. The authorized Page and webhook must be verified before connecting.'},
 {id:'group',name:'Staff Group',icon:GroupGlyph as ComponentType<IconProps>,bn:'স্টাফ গ্রুপ',en:'Staff Group'},
 {id:'comments',name:'Page Comments',icon:FacebookGlyph as ComponentType<IconProps>,bn:'পেজ grant ও feed অনুমতি যাচাই বাকি।',en:'Page grant and feed permissions require verification.'},
 {id:'calling',name:'WhatsApp API Calling',icon:WhatsAppCallGlyph as ComponentType<IconProps>,bn:'কলিং অনুমতি যাচাই বাকি।',en:'Calling permissions require verification.'},
 {id:'whatsapp',name:'WhatsApp',icon:WhatsAppGlyph as ComponentType<IconProps>,bn:'এই ওয়ার্কস্পেসে হোয়াটসঅ্যাপ কাস্টমার ইনবক্সের সক্রিয় সংযোগ যাচাই হয়নি।',en:'No active WhatsApp customer inbox connection has been verified for this workspace.'},
] as const;

type ChannelId=(typeof channels)[number]['id'];

export default function CustomerChat({company,profile,enabledChannels,mock=false,replyEnabled=false}:{company:CompanyId;profile:ManagementProfile;enabledChannels:readonly ChannelId[];mock?:boolean;replyEnabled?:boolean}){
 const {language}=useStaffLanguage();
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const [selected,setSelected]=useState<(typeof channels)[number]['id']>(mock?'business':enabledChannels[0]??'business');
 const channel=channels.find(item=>item.id===selected)!;
 const active=enabledChannels.includes(selected);
 return <StaffShell company={company} profile={profile} onSignOut={()=>{void signOut();}}>
  <div className={chat.app} data-mock={mock||undefined}>
   <div className={chat.layout}>
    <nav className={chat.rail} aria-label={t('চ্যানেল','Channels')}>
     <div className={chat.channels} role="group" aria-label={t('চ্যানেল বাছুন','Choose a channel')}>
      {channels.filter(item=>item.id!=='whatsapp').map(({id,name,icon:ChannelIcon})=>{
       const label=channelName(id,language)??name;
       const ready=mock||enabledChannels.includes(id)||id==='group';
       const state=mock?t('মক চ্যানেল','Mock channel'):ready ? t('স্টাফ ইনবক্স','Staff inbox') : t('সংযোগ প্রস্তুত নয়','Connection unavailable');
       return <button type="button" key={id} data-channel={id} data-ready={ready||undefined} aria-pressed={selected===id} title={`${label} · ${state}`} onClick={()=>setSelected(id)}>
        <span className={chat.railIcon}><ChannelIcon size={28}/></span>
        <span className={chat.railText}><strong>{label}</strong><small>{state}</small></span>
       </button>;
      })}
     </div>
    </nav>
    <section className={chat.stage} data-channel={selected} aria-live="polite">
     {selected==='group'
       ? <StaffDirectory company={company} language={language} mock={mock} staffName={profile.name} onBack={()=>setSelected(enabledChannels[0]??'business')}/>
       : active && (selected==='comments'||selected==='calling')
       ? <OfficialMetaInteractions key={selected} surface={selected==='comments'?'comment':'call'} mock={mock} company={company} language={language}/>
       : active ? <OfficialMetaHistory mock={mock} staffName={profile.name} company={company} channel={selected==='business'?'whatsapp':'messenger'} language={language} replyEnabled={replyEnabled}/> : <div className={chat.status}>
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
