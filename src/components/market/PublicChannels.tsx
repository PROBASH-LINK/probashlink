'use client';

import {createContext, useContext} from 'react';
import {WhatsAppMark} from './MarketIcons';
import {officialFacebookUrl, officialWhatsAppUrl} from '@/lib/branding/public-channels';

export const OfficialPhoneContext = createContext<string | null>(null);

export function PublicPhoneProvider({value,children}:{value:string|null;children:React.ReactNode}) {
  return <OfficialPhoneContext.Provider value={value}>{children}</OfficialPhoneContext.Provider>;
}

export function useOfficialConversation(topic?:string) {
  const phone=useContext(OfficialPhoneContext);
  return phone ? officialWhatsAppUrl(phone,topic) : null;
}

export function PublicSocialLinks({bn=false}:{bn?:boolean}) {
  const phone = useContext(OfficialPhoneContext);
  return <span className="aurora-social">
    <a href={officialFacebookUrl} target="_blank" rel="noopener noreferrer" aria-label="PROBASH LINK Facebook">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 22v-9h3l.5-3H14V8.4c0-1 .3-1.7 1.8-1.7h1.9V4a22 22 0 0 0-2.6-.2c-2.6 0-4.3 1.6-4.3 4.5V10H8v3h2.8v9z"/></svg>
    </a>
    {phone&&<a href={officialWhatsAppUrl(phone)} target="_blank" rel="noopener noreferrer" aria-label={bn?'PROBASH LINK-এর WhatsApp খুলুন':'Open PROBASH LINK WhatsApp'}><WhatsAppMark size={19}/></a>}
  </span>;
}

export function FloatingContact({bn=false,contactHref='/contact',message}:{bn?:boolean;contactHref?:string;message?:string}) {
  const phone=useContext(OfficialPhoneContext);
  return <a className="aurora-contact" href={phone?officialWhatsAppUrl(phone,message):contactHref}
    target={phone?'_blank':undefined} rel={phone?'noopener noreferrer':undefined}
    aria-label={phone?'PROBASH LINK WhatsApp':bn?'যোগাযোগের তথ্য':'Contact information'}>
    {phone?<WhatsAppMark size={23}/>:<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 4h16v13H9l-5 4z"/><path d="M8 9h8m-8 4h5"/></svg>}
  </a>;
}

export function OfficialContactAction({bn, topic, statusInquiry=false}: {bn:boolean; topic?:string; statusInquiry?:boolean}) {
  const phone = useContext(OfficialPhoneContext);
  if (!phone) return <p role="status">{bn?'অফিসিয়াল WhatsApp নম্বর নিশ্চিত হওয়ার অপেক্ষায় আছে।':'The official WhatsApp contact number is awaiting confirmation.'}</p>;
  const greeting = statusInquiry
    ? (bn ? 'PROBASH LINK, আমার আবেদনের বর্তমান অবস্থা জানতে চাই।' : 'Hello PROBASH LINK, I would like an update on my application.')
    : (bn ? 'PROBASH LINK, আমি আবেদন সম্পর্কে জানতে চাই।' : 'Hello PROBASH LINK, I would like application information.');
  return <a className="mk-btn aurora-apply" href={officialWhatsAppUrl(phone, [greeting, topic].filter(Boolean).join(' '))}
    target="_blank" rel="noopener noreferrer"><WhatsAppMark size={18}/>{bn?'WhatsApp-এ যোগাযোগ করুন':'Continue on WhatsApp'}</a>;
}
