'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {isReadOnlyPreview} from '@/lib/supabase';
import {useEffect,useId,useRef,useState} from 'react';
import {ArrowLeft,ArrowUpRight,Bell,CheckCheck,ClipboardList,MessageCircle,RefreshCw,X} from 'lucide-react';
import {companyLabels,type CompanyId} from '@/lib/companies/catalog';
import {startReadMarkerSync} from '@/lib/live-chat/read-marker';
import {masterDestination} from '@/lib/master-dashboard/menu-routes';
import {useNotifications} from './useNotifications';
import InquiryNotifications from './InquiryNotifications';
import {markNotificationRead,validNotificationId} from './client';
import {notificationsChanged} from './events';
import css from './notifications.module.css';

type Language='bn'|'en';
type Props={company?:CompanyId;identity:string;language?:Language;preview?:boolean;master?:boolean;inquiryScope?:'staff'|'agency'};
const countLabel=(value:number|null,language:Language)=>value===null?'—':value.toLocaleString(language==='bn'?'bn-BD':'en-GB');

export function NotificationCenter({company,identity,language='bn',preview=false,master=false,inquiryScope,initialNotice,compact=false}:{initialNotice?:string;compact?:boolean}&Props){
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const [selectedCompany,setSelectedCompany]=useState<CompanyId|undefined>(company),[selectedNotice,setSelectedNotice]=useState<string|null>(initialNotice&&validNotificationId(initialNotice)?initialNotice:null),[page,setPage]=useState(0);
 const scope=company??selectedCompany;
 const query=useNotifications({company:scope,...(scope?{view:'notices' as const,notice:selectedNotice??undefined,page:selectedNotice?undefined:page}:{})},identity,!preview);
 const [readState,setReadState]=useState<{key:string;failed:boolean}|null>(null),retryRead=useRef<(()=>void)|null>(null);
 const notice=selectedNotice?query.data?.notices?.find(item=>item.id===selectedNotice):undefined;
 const through=query.data?.generatedAt,userId=query.data?.userId;
 const readKey=JSON.stringify([scope,notice?.id,through,userId]),readError=readState?.key===readKey&&readState.failed;
 useEffect(()=>{
  retryRead.current=null;
  if(preview||!scope||!notice?.unread||!through||!userId)return;
  const sync=startReadMarkerSync({canSend:()=>document.visibilityState==='visible'&&navigator.onLine,
   send:()=>markNotificationRead(scope,'notice',notice.id,through,userId),acknowledged:notificationsChanged,status:status=>setReadState({key:readKey,failed:status==='failed'})});
  retryRead.current=sync.retry;
  const recover=()=>{if(document.visibilityState==='visible')sync.retry();};
  window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
  return()=>{sync.dispose();retryRead.current=null;window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);};
 },[preview,scope,notice?.id,notice?.unread,through,userId,readKey]);
 const inbox=scope?scope==='alislah'?'/management/dashboard/whatsapp-chat':`/management/agencies/${scope}?module=leads`:null;
 const destination=(lead:boolean)=>{if(!inbox||!scope)return '#';const href=`${inbox}${lead?`${inbox.includes('?')?'&':'?'}view=leads&lead_view=all`:''}`;return master?masterDestination(href,scope):href;};
 const cards=[{key:'leads' as const,bn:'না-দেখা লিড',en:'Unseen leads',Icon:ClipboardList,href:destination(true)},{key:'messages' as const,bn:'না-পড়া চ্যাট',en:'Unread chats',Icon:MessageCircle,href:destination(false)},{key:'notices' as const,bn:'অপঠিত নোটিশ',en:'Unread notices',Icon:Bell}];
 return <div className={css.center} lang={language}>
  <div className={css.scope}><span>{scope?companyLabels[scope]:t('অনুমোদিত সব এজেন্সি','All permitted agencies')}</span><button type="button" disabled={preview||query.loading} onClick={query.refresh} aria-label={t('নোটিফিকেশন রিফ্রেশ করুন','Refresh notifications')}><RefreshCw size={17} className={query.loading?css.spin:''}/></button></div>
  {!company&&<label className={css.companyChoice}>{t('এজেন্সি','Agency')}<select value={scope??''} onChange={event=>{setSelectedCompany(event.target.value as CompanyId||undefined);setSelectedNotice(null);setPage(0);}}><option value="">{t('সব এজেন্সি','All agencies')}</option>{query.data?.companies.map(id=><option key={id} value={id}>{companyLabels[id]}</option>)}</select></label>}
  {preview?<p className={css.status}>{t('ডিজাইন প্রিভিউ—আসল নোটিফিকেশন লোড করা হচ্ছে না।','Design preview. Live notifications are not loaded.')}</p>:query.error?<p role="alert" className={css.error}>{query.error==='SIGN_IN_REQUIRED'?t('আবার লগইন করে নোটিফিকেশন দেখুন।','Sign in again to view notifications.'):query.error==='NOTIFICATIONS_DENIED'?t('এই এজেন্সির নোটিফিকেশন দেখার অনুমতি নেই।','You cannot view notifications for this agency.'):t('নোটিফিকেশন লোড হয়নি। এটি শূন্য সংখ্যা নয়।','Notifications could not be loaded. Counts are unavailable.')} <button type="button" onClick={query.refresh}>{t('আবার চেষ্টা','Retry')}</button></p>:null}
  {!preview && scope && inquiryScope && <InquiryNotifications company={scope} scope={inquiryScope} language={language} compact/>}
  {!compact&&<><div className={css.cards}>{cards.map(({key,bn,en,Icon,href})=>{const content=<><Icon size={21}/><strong>{countLabel(query.data?.counts[key]??null,language)}</strong><span>{t(bn,en)}</span></>;return href&&scope?<Link prefetch={false} key={key} href={href}>{content}<ArrowUpRight size={13}/></Link>:<button key={key} type="button" disabled={!scope||preview} onClick={()=>{setSelectedNotice(null);setPage(0);}}>{content}</button>;})}</div>
  <p className={css.hint}>{t('নতুন সুবিধা চালুর পর আসা লিড ও নোটিশ এখানে গণনা হয়। এক চ্যাটে একাধিক না-পড়া মেসেজ থাকলেও এখানে চ্যাটটি একবার গণনা হয়; চ্যাট ট্যাবে মেসেজের আসল সংখ্যা থাকে। লিডের “New” অবস্থার সংখ্যা আলাদা। সংশ্লিষ্ট লিড বা নোটিশ খুললে পড়ার তথ্য সিঙ্ক হয়।','Lead and notice badges count items received after this feature was enabled. Each unread conversation counts once here; Chats keeps the actual unread-message total. The lead “New” status total is separate. Opening the item syncs its read state.')}</p></>}
  {!scope?<p className={css.status}>{t('লিড, মেসেজ ও নোটিশ খুলতে একটি এজেন্সি বেছে নিন।','Choose an agency to open its leads, messages and notices.')}</p>:selectedNotice?<section className={css.detail} aria-label={t('নোটিশের বিস্তারিত','Notice detail')}><button type="button" className={css.back} onClick={()=>setSelectedNotice(null)}><ArrowLeft size={17}/>{t('সব নোটিশ','All notices')}</button>{notice?<><h2>{notice.title}</h2><time dateTime={notice.createdAt}>{new Date(notice.createdAt).toLocaleString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka'})}</time><p>{notice.message}</p>{!notice.unread&&<small className={css.read}><CheckCheck size={16}/>{t('পড়া হয়েছে','Read')}</small>}{readError&&<p role="status" className={css.error}>{t('পড়ার তথ্য সিঙ্ক হয়নি।','Read state could not be synced.')} <button type="button" onClick={()=>retryRead.current?.()}>{t('আবার সিঙ্ক করুন','Retry sync')}</button></p>}</>:<p role="status">{query.loading?t('নোটিশ আসছে…','Loading notice…'):query.error?'':t('নোটিশটি পাওয়া যায়নি বা এখন আর সক্রিয় নেই।','This notice is unavailable or no longer active.')}</p>}</section>:<section aria-label={t('অফিসের নোটিশ','Office notices')}><h2 className={css.sectionTitle}>{t('অফিসের নোটিশ','Office notices')}</h2>{!query.data&&query.loading?<p role="status" className={css.status}>{t('নোটিফিকেশন আসছে…','Loading notifications…')}</p>:query.data?.notices?.length?<div className={css.list}>{query.data.notices.map(item=><button type="button" key={item.id} onClick={()=>{setPage(0);setSelectedNotice(item.id);}}><span><strong>{item.title}</strong><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka',day:'numeric',month:'short',year:'numeric'})}</time></span>{item.unread?<b>{t('নতুন','New')}</b>:<CheckCheck size={17}/>}</button>)}</div>:query.data?<p className={css.status}>{t('এই এজেন্সির সক্রিয় নোটিশ নেই।','No active notices for this agency.')}</p>:null}{(page>0||query.data?.hasMore)&&<div className={css.pagination}><button type="button" disabled={page===0||query.loading} onClick={()=>setPage(value=>value-1)}>{t('আগের পাতা','Previous')}</button><span>{countLabel(page+1,language)}</span><button type="button" disabled={!query.data?.hasMore||query.loading} onClick={()=>setPage(value=>value+1)}>{t('পরের পাতা','Next')}</button></div>}</section>}
 </div>;
}

export default function NotificationBell({company,identity,language='bn',preview=false,master=false,inquiryScope,className='',popoverClassName}:Props&{className?:string;popoverClassName?:string}){
 const pathname=usePathname(),readOnly=preview||isReadOnlyPreview||pathname.startsWith('/upgrade-preview');
 const query=useNotifications({company},identity,!readOnly,inquiryScope);
 const dialog=useRef<HTMLDialogElement>(null),popover=useRef<HTMLDivElement>(null),popoverId=useId();
 const [open,setOpen]=useState(false);
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const title=t('নোটিফিকেশন','Notifications');
 const total=query.data?.counts.total??null;
 const inquiryLabel=query.inquiryUnread ? t('অপঠিত অনুসন্ধানের নোটিফিকেশন','Unread inquiry notifications') : '';
 useEffect(()=>{dialog.current?.close();popover.current?.hidePopover?.();},[identity,company,pathname]);
 function close(){if(popoverClassName)popover.current?.hidePopover?.();else dialog.current?.close();}
 const Heading=popoverClassName?'h2':'h1';
 const content=<><header className={css.header}><Heading>{title}{popoverClassName&&total!==null&&<small> · {countLabel(total,language)} {t('অপঠিত','unread')}</small>}</Heading><button type="button" onClick={close} aria-label={t('বন্ধ করুন','Close')}><X size={19}/></button></header>{open&&<NotificationCenter key={`${identity}:${company??'all'}`} company={company} identity={identity} language={language} preview={readOnly} master={master} inquiryScope={inquiryScope} compact={!!popoverClassName}/>}</>;
 return <>
  <button type="button" id={master?'master-notification-trigger':undefined} className={`${className} ${css.bell}`} aria-haspopup="dialog" aria-label={`${title}${total===null?'':` · ${countLabel(total,language)}`}${inquiryLabel?' · '+inquiryLabel:''}`} title={inquiryLabel||t('লিড, মেসেজ ও নোটিশ','Leads, messages and notices')} popoverTarget={popoverClassName?popoverId:undefined} onClick={popoverClassName?undefined:()=>{setOpen(true);dialog.current?.showModal();}}>
   <Bell size={19}/>{query.inquiryUnread&&<span className={css.inquiryDot} aria-hidden="true"/>}{total!==null&&total>0&&<span className={css.badge}>{total>99?'99+':countLabel(total,language)}</span>}{query.error&&<span className={css.unavailable} aria-label={t('সংখ্যা পাওয়া যায়নি','Count unavailable')}>!</span>}
  </button>
  {popoverClassName?<div id={popoverId} ref={popover} role="dialog" popover="auto" className={`${popoverClassName} ${css.popover}`} aria-label={title} onToggle={event=>setOpen(event.newState==='open')}>{content}</div>:
   <dialog className={css.dialog} ref={dialog} onClose={()=>setOpen(false)} onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}} aria-label={title}>{content}</dialog>}
 </>;
}
