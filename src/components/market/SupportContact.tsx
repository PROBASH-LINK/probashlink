'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BriefcaseBusiness, Building2, Check, CircleAlert, Clipboard, ExternalLink, MapPin, MessageSquareText } from 'lucide-react';
import { matchesOffering } from './catalog';
import { usePublicCatalog } from './PublicCatalog';
import { MarketplaceInquiryForm } from './MarketplaceInquiryForm';
import { useMarketContact } from './MarketContactContext';
import { useMarket } from './navigation';
import { WhatsAppMark } from './MarketIcons';
import { PreviewLabel, SupportCrumb } from './SupportCommon';
import s from './support.module.css';

export default function SupportContact() {
  const { t, href, params, lang } = useMarket();
  const contact = useMarketContact();
  const { offerings, agencies, central, countries, works } = usePublicCatalog();
  const [copied, setCopied] = useState('');
  const [manual, setManual] = useState('');
  const [activeReceipt,setActiveReceipt] = useState<string|null>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const serviceId = params.get('service') || '';
  const service = offerings.find(row => row.id === serviceId) ?? offerings.find(row =>
    row.serviceId===serviceId && matchesOffering(row,{country:params.get('country') || undefined,
      work:params.get('work') || undefined,agency:params.get('agency') || undefined}));
  const countryId = params.get('country') || service?.country || '';
  const workId = params.get('work') || service?.work || '';
  const agencyId = params.get('agency') || (central ? '' : service?.agency) || '';
  const country = countries.find(c => c.id === countryId);
  const work = works.find(w => w.id === workId);
  const agency = agencies.find(a => a.id === agencyId);
  const selection = { country: countryId, work: workId, agency: agencyId };
  const valid = (!serviceId || Boolean(service && matchesOffering(service, selection))) &&
    (central ? (!countryId || Boolean(country)) && (!workId || Boolean(work)) && (!agencyId || Boolean(agency)) :
      !countryId && !workId && !agencyId || offerings.some(row => matchesOffering(row, selection)));
  const unknown = t('ক্যাটালগে পাওয়া যায়নি','Unavailable in the catalogue');
  const unspecified = t('নির্বাচন করা হয়নি','Not selected');
  const countryLabel = country?.[lang] || (countryId ? unknown : unspecified);
  const workLabel = work?.[lang] || (workId ? unknown : unspecified);
  const agencyLabel = agency?.name || (agencyId ? unknown : t('পছন্দ নির্দিষ্ট করিনি','No preference'));
  const inquiry = {country:countryId || null,work:workId || null,service:service?.serviceId || service?.id || null,agency:agencyId || null};
  const canSubmit = central && valid;
  const options = Array.from(new Map(offerings.filter(item=>!agencyId || item.agency===agencyId).map(item=>{
    const service = item.serviceId || item.id;
    const id = [item.country,item.work,service].join('/');
    return [id,{id,country:item.country,work:item.work,service,
      label:[countries.find(c=>c.id===item.country)?.[lang],item[lang]].filter(Boolean).join(' · ')}];
  })).values());
  const message = [
    t('PROBASH LINK, বিদেশে কাজের বিষয়ে তথ্য জানতে চাই।', 'Hello PROBASH LINK, I would like information about working abroad.'),
    t('দেশ', 'Country') + ': ' + countryLabel,
    t('কাজের ধরন', 'Work') + ': ' + workLabel,
    ...(service ? [t('সেবা', 'Service') + ': ' + service[lang]] : []),
    t('পছন্দের এজেন্সি', 'Preferred agency') + ': ' + agencyLabel,
    t('অনুগ্রহ করে পরবর্তী ধাপ জানাবেন।','Please let me know the next steps.'),
    ...(canSubmit && country && work ? [`PL-INQUIRY ${countryId} ${workId} ${inquiry.service || '-'} ${agencyId || '-'}`] : []),
  ].join('\n');
  const rows = [
    { icon: MapPin, label: t('দেশ','Country'), value: countryLabel },
    { icon: BriefcaseBusiness, label: t('কাজের ধরন','Type of work'), value: workLabel },
    { icon: Building2, label: t('এজেন্সি','Agency'), value: agencyLabel },
  ];
  const target = contact ? 'https://wa.me/' + contact.number + '?text=' + encodeURIComponent(message) : null;
  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(message);
      setManual('');
    } catch {
      messageRef.current?.focus();
      messageRef.current?.select();
      setManual(message);
    }
  }
  return <section className={s.contactPage}><div className="mk-wrap"><PreviewLabel/><SupportCrumb label={t('আলোচনা শুরু','Start a conversation')}/>
    <div className={`mk-card ${s.review}`}><div className={s.reviewHead}><div className={s.waWell}><WhatsAppMark size={37}/></div><h1>{t('আপনার নির্বাচিত তথ্য','Review your selections')}</h1>
      <p>{t('নির্বাচিত তথ্য দেখে ওয়েবসাইট থেকে অনুসন্ধান জমা দিন।','Review these details and submit an inquiry on the website.')}</p></div>
      <dl className={s.selection}>{rows.map(row => <div key={row.label}><row.icon size={23}/><div><dt>{row.label}</dt><dd>{row.value}</dd></div></div>)}</dl>
      {valid ? <>
        {canSubmit && <MarketplaceInquiryForm key={JSON.stringify(inquiry)} selection={inquiry} options={options} agencies={agencies.map(({id,name})=>({id,name}))} whatsappNumber={contact?.number} onReceiptChange={setActiveReceipt}/>}
        {!(canSubmit && activeReceipt) && <><div className={s.messagePreview}><label htmlFor="market-contact-message"><MessageSquareText size={21}/>{t('পাঠানোর বার্তার নমুনা','Message preview')}</label>
          <textarea id="market-contact-message" ref={messageRef} readOnly value={message} rows={service ? 7 : 6}/></div>
        {contact && <div className={s.recipient}><strong>{t('WhatsApp-এ যে অ্যাকাউন্টটি খুলবে', 'WhatsApp account that will open')}</strong>{contact.accountLabel && <span>{contact.accountLabel}</span>}<bdi dir="ltr">{contact.display}</bdi></div>}
        {!contact && <p className={s.setup} role="status"><CircleAlert size={20}/><span><strong>{t('সংযুক্ত নেই','Not connected')}</strong><br/>{t('WhatsApp ও Messenger এখন সংযুক্ত নেই।','WhatsApp and Messenger are currently disconnected.')}</span></p>}
        <div className={s.contactActions}>{target && <a href={target} target="_blank" rel="noopener noreferrer" className="mk-btn"><WhatsAppMark size={20}/>{t('WhatsApp খুলুন','Open WhatsApp')}<ExternalLink size={17}/></a>}
          <button type="button" className={target ? 'mk-btn secondary' : 'mk-btn'} onClick={copyMessage}>{copied === message ? <Check size={19}/> : <Clipboard size={19}/>}<span>{t('বার্তা কপি করুন','Copy message')}</span></button>
        </div>
        <div role="status" aria-live="polite" className={s.copyState}>{copied === message ? t('বার্তা কপি হয়েছে।','Message copied.') : manual === message ? t('বার্তাটি নির্বাচন করা হয়েছে। ডিভাইসের কপি অপশন ব্যবহার করুন।','Message selected. Use your device’s Copy command.') : ''}</div></>}
      </> : <div className={s.setup} role="alert"><CircleAlert size={22}/><div><strong>{t('এই নির্বাচনের সঙ্গে কোনো সেবা মেলেনি','No service matches these selections')}</strong><p>{t('দেশ, কাজ ও এজেন্সির এই সমন্বয়টি তালিকায় নেই। নিচে ফলাফলে ফিরে আপনার পছন্দ নিজেই পরিবর্তন করতে পারেন।','The catalogue has no matching combination. Return to the results to change your own selection.')}</p></div></div>}
      <Link href={href('/jobs', selection)} className={s.textLink}>{t('নির্বাচন পরিবর্তন করুন','Change selections')}<ArrowRight size={16}/></Link>
    </div>
  </div></section>;
}
