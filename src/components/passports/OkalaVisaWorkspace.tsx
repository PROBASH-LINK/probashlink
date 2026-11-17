'use client';
import {useCallback,useEffect,useId,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Building2,BriefcaseBusiness,BadgeCheck,CalendarDays,UserRound,Plus,Trash2,FileText,History,RotateCcw,Pencil,X,Download,LoaderCircle,ChevronDown} from 'lucide-react';
import {useCompanyAdminLanguage} from '@/components/company-admin/CompanyAdminPreferences';
import {VISA_MAX_BYTES,MANPOWER_STATUSES,MANPOWER_IMMEDIATE_STATUSES,manpowerStatusLabel,manpowerDocumentUrl,activeVisaRecords,checkedOkalaWorkspace,checkedPassportChoice,checkedOkalaUpload,checkedManpowerUpload,dhakaDay,visaDaysLeft,visaExpiry,nextDhakaMidnightDelay,validOkalaDate,okalaDocumentUrl,type OkalaWorkspace,type OkalaGroup,type OkalaMember,type VisaRecord,type ManpowerRow,type ManpowerStatus,type ManpowerImmediateStatus,type ManpowerUploadBody,type PassportChoice,type PassportIdentity,type OkalaDocument,type OkalaUploadBody} from './OkalaVisaClient';
import w from './connected-workflow.module.css';
import {workflowStatusTone} from './workflow-status-colors';
import s from './OkalaVisaWorkspace.module.css';
import modal from '@/components/workflow/workflow-dialog.module.css';
import {normalizeOkalaUnitPrice,okalaTotalMinorUnits,formatOkalaMoney,okalaPriceHasBeenSet} from '@/lib/okala-visa/pricing';
import {companies} from '@/lib/companies/catalog';
import {checkedSupplierSnapshot,type VisaSupplier} from '@/lib/visa-suppliers/model';
import {workflowHref} from '@/lib/master-dashboard/alislah-workflow-navigation';
import {medicalValidity} from '@/lib/okala-visa/medical-validity';
type Props={country:string;send?:typeof fetch;storageOrigin?:string;renderLegacyManpower?:(initiallyOpen:boolean)=>ReactNode};
type View={kind:'group';group:OkalaGroup|null;newId:string}|{kind:'member';group:OkalaGroup;member:OkalaMember|null}|{kind:'visa';group:OkalaGroup;member:OkalaMember}|{kind:'details'|'visa-zero';visa:VisaRecord}|{kind:'manpower-details'|'manpower-done';row:ManpowerRow}|{kind:'archive';entity:'group'|'member';id:string;revision:number;name:string};
const transport:typeof fetch=(u,i)=>fetch(u,i);
const eventName='probashlink:takamol-workflow-updated';
const emptyGroup={identity:'',office:'',provider:'',profession:'',visaNumber:'',sponsor:'',capacity:1};
const newestGroups=(groups:OkalaGroup[])=>[...groups].sort((a,b)=>(b.serial??0)-(a.serial??0));
const statusActions=[{value:'ready',label:'Ready'},{value:'send',label:'Sent'},{value:'submit',label:'Submit'},{value:'visa issue',label:'Visa Issue'}] as const;
type ListStatus=typeof statusActions[number]['value'];
type MemberEntryMode='registered'|'processing-only';
const samePassenger=(a:PassportIdentity,b:PassportIdentity)=>a.source==='processing-only'?b.source==='processing-only'&&a.processingPassportId===b.processingPassportId:b.source!=='processing-only'&&a.passportId===b.passportId;
const statusLabel=(value:string)=>statusActions.find(action=>action.value===value)?.label??value;
export function okalaStatusMenuPosition(anchor:{left:number;top:number;bottom:number},menu:{width:number;height:number},viewport:{width:number;height:number}){
 const pad=8,gap=6,below=viewport.height-anchor.bottom-pad,above=anchor.top-pad;
 const placement=below<menu.height+gap&&above>below?'above':'below';
 const top=placement==='above'?anchor.top-menu.height-gap:anchor.bottom+gap;
 return{left:Math.max(pad,Math.min(anchor.left,viewport.width-menu.width-pad)),top:Math.max(pad,Math.min(top,viewport.height-menu.height-pad)),placement};
}

const errorText=(e:unknown,bn:boolean)=>{
 const message=e instanceof Error?e.message:'';
 const labels:Record<string,[string,string]>={
  INVALID_OKALA_DATE:['সঠিক তারিখ দিন। জন্মতারিখ ও মেডিকেল তারিখ ভবিষ্যতের হতে পারবে না।','Enter valid dates. Birth and medical dates cannot be in the future.'],
  OKALA_CAPACITY_EXCEEDED:['গ্রুপের সব আসন পূর্ণ।','The group has no available seats.'],OKALA_DUPLICATE_PASSPORT:['এই পাসপোর্ট ইতিমধ্যে যুক্ত আছে।','This passport is already assigned to a group.'],OKALA_CHANGED:['তথ্য বদলেছে। ফর্ম বন্ধ করে আবার খুলুন।','The record changed. Close and reopen the form.'],PASSPORT_NOT_FOUND:['পাসপোর্ট পাওয়া যায়নি।','Passport not found.'],INVALID_VISA_PDF:['সঠিক PDF ফাইল দিন।','Choose a valid PDF file.'],FILE_TOO_LARGE:['সর্বোচ্চ ১০ MB ফাইল দিন।','Choose a file up to 10 MB.'],INVALID_VISA_DATE:['সঠিক ইস্যুর তারিখ দিন।','Select a valid issue date.'],UPLOAD_INCOMPLETE:['ফাইল আপলোড সম্পূর্ণ হয়নি। আবার চেষ্টা করুন।','The upload did not finish. Try again.']};
 return labels[message]?.[bn?0:1]??(bn?'সংরক্ষণ নিশ্চিত হয়নি। আবার দেখুন দিয়ে বর্তমান তথ্য মিলিয়ে নিন।':'The change was not confirmed. Refresh and check the current record.');
};
const loadErrorText=(e:unknown,bn:boolean)=>{
 const message=e instanceof Error?e.message:'';
 if(message==='OKALA_NOT_ENABLED')return bn?'ওকালা, ভিসা ও ম্যানপাওয়ার সেবা এখন চালু নেই। প্রশাসকের সঙ্গে যোগাযোগ করুন।':'The OKALA, VISA and MANPOWER service is not enabled. Contact an administrator.';
 if(['SIGN_IN_REQUIRED','INVALID_SESSION'].includes(message))return bn?'এই তথ্য দেখতে আবার লগইন করুন।':'Sign in again to view this information.';
 if(message==='AUTH_UNAVAILABLE')return bn?'লগইন যাচাই করা যাচ্ছে না, তাই তথ্য লোড করা যায়নি। আবার দেখুন দিয়ে চেষ্টা করুন।':'Sign-in could not be verified, so the information could not be loaded. Refresh to try again.';
 if(['ACCESS_DENIED','RESOURCE_ACCESS_DENIED','MEDICAL_PAYMENT_ACCESS_DENIED','MASTER_ACCESS_DENIED','PREVIEW_OWNER_REQUIRED'].includes(message))return bn?'এই তথ্য দেখার অনুমতি নেই। প্রশাসকের সঙ্গে যোগাযোগ করুন।':'You do not have permission to view this information. Contact an administrator.';
 if(message==='ACCOUNT_SETUP_REQUIRED')return bn?'এই তথ্য দেখতে আগে অ্যাকাউন্ট সেটআপ সম্পূর্ণ করুন।':'Complete your account setup to view this information.';
 if(['ORGANIZATION_REQUIRED','ORGANIZATION_INACTIVE'].includes(message))return bn?'প্রতিষ্ঠানের প্রবেশাধিকার সক্রিয় নেই, তাই তথ্য লোড করা যায়নি। প্রশাসকের সঙ্গে যোগাযোগ করুন।':'Organization access is not active, so the information could not be loaded. Contact an administrator.';
 return bn?'তথ্য লোড করা যায়নি। আবার দেখুন দিয়ে চেষ্টা করুন।':'The information could not be loaded. Refresh to try again.';
};
export function okalaGroupHasIssuedVisa(group:OkalaGroup,visas:VisaRecord[]=[]){return group.hasIssuedVisa===true||group.members.some(member=>member.issued)||visas.some(visa=>visa.group.id===group.id);}
export function MedicalValidity({medicalDate,today,bn}:{medicalDate:string|null;today:string;bn:boolean}){
 const validity=medicalValidity(medicalDate,today);
 if(!validity)return <span>—</span>;
 const days=bn?'দিন':'days',number=(value:number)=>value.toLocaleString(bn?'bn-BD':'en-GB');
 return <div className={s.medicalValidity} data-expired={validity.expired}>
  <span className={s.medicalCountdown} aria-label={`${number(validity.firstDays)} ${days} + ${number(validity.extraDays)} ${days}`}>
   <span data-active={validity.firstDays>0}>{number(validity.firstDays)} {days}</span><b aria-hidden="true">+</b><span data-active={validity.firstDays===0&&validity.extraDays>0}>{number(validity.extraDays)} {days}</span>
  </span>
  <small>{validity.expired&&<strong>{bn?'মেয়াদ শেষ':'Expired'} · </strong>}<time dateTime={validity.expiryDate}>{validity.expiryDate}</time></small>
 </div>;
}
export function useVisaToday(){const[today,setToday]=useState(dhakaDay);useEffect(()=>{let timer:ReturnType<typeof setTimeout>;const update=()=>{setToday(dhakaDay());clearTimeout(timer);timer=setTimeout(update,nextDhakaMidnightDelay());};const visible=()=>{if(document.visibilityState==='visible')update();};update();window.addEventListener('focus',update);document.addEventListener('visibilitychange',visible);return()=>{clearTimeout(timer);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',visible);};},[]);return today;}
function Field({label,children,required=false}:{label:string;children:ReactNode;required?:boolean}){return <label className={s.field}><span>{label}{required&&<em> *</em>}</span>{children}</label>;}
function ProcessingIdentity({row,bn}:{row:PassportIdentity;bn:boolean}){return row.source==='processing-only'?<div className={s.processingIdentity}><span>{bn?'শুধু প্রসেসিং':'Processing-only'}</span><small>{bn?'প্রেরক অফিস':'Source office'}: {row.sourceOffice}</small></div>:null;}
function Documents({items,country,bn}:{items:OkalaDocument[];country:string;bn:boolean}){return items.length?<ul className={s.documents}>{items.map(d=><li key={d.id}><FileText size={16}/><span className={w.preserveCase}>{d.name}<small>{Math.ceil(d.size/1024)} KB</small></span><a href={okalaDocumentUrl(d.id,country)} target="_blank" rel="noopener noreferrer">{bn?'খুলুন':'Open'}</a></li>)}</ul>:<p className={s.empty}>{bn?'কোনো কাগজপত্র নেই।':'No documents yet.'}</p>;}
function DocumentsEditor({items,country,bn,passenger,busy,canEdit,onUpload}:{items:OkalaDocument[];country:string;bn:boolean;passenger:boolean;busy:boolean;canEdit:boolean;onUpload:(file:File,label?:string)=>void}){return <><Documents items={items} country={country} bn={bn}/>{canEdit&&(passenger?([['পাসপোর্ট কপি','Passport copy'],['মেডিকেল রিপোর্ট','Medical report'],['তাকামুল সনদ','Takamol certificate']]):[['কাগজপত্র যোগ করুন','Add document']]).map(([b,e])=><Field key={e} label={bn?b:e}><input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" disabled={busy||items.length>=10} onChange={event=>{const file=event.target.files?.[0];if(file)onUpload(file,passenger?e:undefined);event.target.value='';}}/></Field>)}</>;}
export function VisaTable({records,country,bn,today,busy=false,onDetails,onTransfer}:{records:VisaRecord[];country:string;bn:boolean;today:string;busy?:boolean;onDetails:(v:VisaRecord)=>void;onTransfer?:(v:VisaRecord)=>Promise<boolean>}){
 const t=(b:string,e:string)=>bn?b:e;
 const headings=['SL',t('যাত্রীর নাম','Passenger name'),t('পাসপোর্ট নম্বর','Passport number'),t('স্টাফ','Staff'),t('অবস্থা','Status'),t('ওকালা আইডি','OKALA ID'),t('ভিসা নম্বর','Visa number'),t('ভিসা প্রোভাইডার','Visa provider'),t('প্রসেসিং অফিস','Processing office'),t('স্পনসর','Sponsor'),t('পেশা','Profession'),t('বাকি','Remaining'),t('ভিসা কপি','Visa copy'),t('কাজ','Action')];
 const rows=records.map((visa,index)=>{
  const serial=(index+1).toLocaleString(bn?'bn-BD':'en-GB'),expired=today>visa.expiryDate;
  const statusBadge=<span key="status" className={`${w.status} ${w.workflowStatus}`} data-tone={workflowStatusTone(visa.zeroVisa?'Expired':visa.status)}>{visa.zeroVisa?t('জিরো ভিসা','Zero visa'):visa.status}</span>;
  const remainingBadge=<span key="remaining" className={`${expired?s.expired:w.status} ${w.workflowStatus}`} data-tone={workflowStatusTone(visa.zeroVisa||expired?'Expired':'Valid')}>{visa.zeroVisa?t('ব্যবহারযোগ্য নয়','Not usable'):expired?t('মেয়াদ শেষ','Expired'):`${(visaDaysLeft(visa.expiryDate,today)??0).toLocaleString(bn?'bn-BD':'en-GB')} ${t('দিন','days')}`}</span>;
  const metadata=[visa.group.identity,visa.group.visaNumber,visa.group.provider,visa.group.office,visa.group.sponsor,visa.group.profession].map((value,index)=>({label:headings[index+5],value:value||'—'}));
  const documentUrl=okalaDocumentUrl(visa.documentId,country),showDetails=()=>onDetails(visa);
  const cells:ReactNode[]=[serial,<div key="name"><strong>{visa.name}</strong><ProcessingIdentity row={visa} bn={bn}/></div>,visa.passportNo,visa.staff||'—',statusBadge,...metadata.map((field,index)=>index===0?<strong key="identity">{field.value}</strong>:field.value),remainingBadge,<a key="copy" href={documentUrl} target="_blank" rel="noopener noreferrer">{t('PDF খুলুন','Open PDF')}</a>,<div key="details" className={s.actions}><button type="button" disabled={busy} onClick={showDetails}>{t('বিস্তারিত','Details')}</button>{visa.source==='processing-only'&&!visa.zeroVisa&&onTransfer&&<button type="button" disabled={busy} onClick={()=>void onTransfer(visa)}>{t('ম্যানপাওয়ারে পাঠান','Send to Manpower')}</button>}</div>];
  return{visa,serial,statusBadge,remainingBadge,metadata,documentUrl,showDetails,cells};
 });
 return <>
  <div className={`${s.tableWrap} ${s.visaWrap}`}><table className={s.visaTable} role="table" aria-label={t('ভিসা যাত্রীর তালিকা','Visa passenger list')}><thead className={w.workflowTableHead} data-workflow-header="visa"><tr>{headings.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.visa.issuanceId}>{row.cells.map((cell,column)=><td key={headings[column]}>{cell}</td>)}</tr>)}</tbody></table></div>
  <div className={s.visaCards} aria-label={t('ভিসা যাত্রী','Visa passengers')}>{rows.map(row=><article className={s.visaPassengerCard} key={row.visa.issuanceId}>
   <header className={s.visaCardHeader}><div className={s.visaCardTopline}><span className={s.visaCardSerial}>SL <b>{row.serial}</b></span>{row.statusBadge}</div><h3>{row.visa.name}</h3><div className={s.visaCardPassport}><span>{t('পাসপোর্ট','Passport')}</span><strong>{row.visa.passportNo}</strong></div><ProcessingIdentity row={row.visa} bn={bn}/></header>
   <div className={s.visaCardSummary}><div><span>{headings[3]}</span><strong>{row.visa.staff||'—'}</strong></div><div><span>{headings[11]}</span>{row.remainingBadge}</div></div>
   <dl className={s.visaCardMetadata}>{row.metadata.map((field,index)=><div key={field.label} className={index>=4?s.visaCardWideField:undefined}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
   <footer className={s.visaCardActions}><a href={row.documentUrl} target="_blank" rel="noopener noreferrer" aria-label={`${t('ভিসা PDF খুলুন','Open visa PDF')} — ${row.visa.name}`}><FileText size={15} aria-hidden="true"/>{t('PDF খুলুন','Open PDF')}</a><button type="button" disabled={busy} onClick={row.showDetails} aria-label={`${t('যাত্রীর বিস্তারিত','Passenger details')} — ${row.visa.name}`}><UserRound size={15} aria-hidden="true"/>{t('বিস্তারিত','Details')}</button>{row.visa.source==='processing-only'&&!row.visa.zeroVisa&&onTransfer&&<button type="button" className={s.transferAction} disabled={busy} onClick={()=>void onTransfer(row.visa)}>{t('ম্যানপাওয়ারে পাঠান','Send to Manpower')}</button>}</footer>
  </article>)}</div>
 </>;
}
export function ManpowerTable({records,country,bn,today,busy=false,onDetails,onStatusChange,onDone}:{records:ManpowerRow[];country:string;bn:boolean;today:string;busy?:boolean;onDetails:(row:ManpowerRow)=>void;onStatusChange?:(row:ManpowerRow,status:ManpowerImmediateStatus)=>Promise<boolean>;onDone?:(row:ManpowerRow)=>void}){
 const t=(b:string,e:string)=>bn?b:e;
 const menuId=useId(),menuRef=useRef<HTMLDivElement>(null),triggerRef=useRef<HTMLButtonElement|null>(null),savingRef=useRef(false),openingDone=useRef(false);
 const[active,setActive]=useState<ManpowerRow|null>(null),[saving,setSaving]=useState(false);
 const closeMenu=useCallback((restoreFocus=false)=>{const menu=menuRef.current;if(menu?.matches(':popover-open'))menu.hidePopover();setActive(null);if(restoreFocus)triggerRef.current?.focus({preventScroll:true});},[]);
 const activeId=active?.id,activeRevision=active?.revision,editable=!!onStatusChange;
 useLayoutEffect(()=>{
  const menu=menuRef.current,anchor=triggerRef.current;if(!activeId||!editable||!menu||!anchor)return;
  const position=()=>{
   const rect=anchor.getBoundingClientRect();
   if(!anchor.isConnected||!anchor.getClientRects().length||rect.bottom<0||rect.top>window.innerHeight||rect.right<0||rect.left>window.innerWidth){closeMenu();return;}
   const placement=okalaStatusMenuPosition(rect,menu.getBoundingClientRect(),{width:window.innerWidth,height:window.innerHeight});
   menu.style.left=`${placement.left}px`;menu.style.top=`${placement.top}px`;menu.dataset.placement=placement.placement;
  };
  if(!menu.matches(':popover-open'))menu.showPopover();position();menu.querySelector<HTMLButtonElement>('button[aria-checked="true"]')?.focus({preventScroll:true});
  window.addEventListener('resize',position);window.addEventListener('scroll',position,true);
  return()=>{window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true);};
 },[activeId,activeRevision,editable,closeMenu]);
 function openStatus(record:ManpowerRow,anchor:HTMLButtonElement){if(!onStatusChange||busy||savingRef.current)return;openingDone.current=false;triggerRef.current=anchor;setActive(record);}
 async function chooseStatus(status:ManpowerStatus){
  if(!active||!onStatusChange||busy||savingRef.current)return;
  if(status==='Done'){if(onDone&&!openingDone.current){openingDone.current=true;const selected=active;closeMenu(true);onDone(selected);}return;}
  if(manpowerStatusLabel(active.status)===status){closeMenu(true);return;}
  savingRef.current=true;setSaving(true);const selected=active;closeMenu(true);
  try{await onStatusChange(selected,status);}finally{savingRef.current=false;setSaving(false);}
 }
 const headings=['SL',t('যাত্রীর নাম','Passenger name'),t('পাসপোর্ট নম্বর','Passport number'),t('স্টাফ','Staff'),t('অবস্থা','Status'),t('ভিসা নম্বর','Visa number'),t('ওকালা আইডি','OKALA ID'),t('ভিসা প্রোভাইডার','Visa provider'),t('প্রসেসিং অফিস','Processing office'),t('স্পনসর','Sponsor'),t('পেশা','Profession'),t('বাকি','Remaining'),'EC COPY',t('কাজ','Action')];
 const rows=records.map((record,index)=>{
  const visa=record.visa,serial=(index+1).toLocaleString(bn?'bn-BD':'en-GB'),expired=!!visa&&today>visa.expiryDate;
  const label=manpowerStatusLabel(record.status),tone=workflowStatusTone(label==='Not Ready'?'Pending':label);
  const statusBadge=onStatusChange?<button key="status" type="button" className={`${w.status} ${w.workflowStatus} ${s.manpowerStatusButton}`} data-tone={tone} disabled={busy||saving} aria-label={`${record.name}: ${label} — ${t('অবস্থা পরিবর্তন','Change status')}`} aria-haspopup="menu" aria-expanded={active?.id===record.id} aria-controls={menuId} popoverTarget={menuId} popoverTargetAction="show" onClick={e=>openStatus(record,e.currentTarget)} onDoubleClick={e=>openStatus(record,e.currentTarget)} onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();openStatus(record,e.currentTarget);}}}>{label}<ChevronDown size={12} aria-hidden="true"/></button>:<span key="status" className={`${w.status} ${w.workflowStatus}`} data-tone={tone}>{label}</span>;
  const remainingBadge=visa?<span key="remaining" className={`${expired?s.expired:w.status} ${w.workflowStatus}`} data-tone={workflowStatusTone(visa.zeroVisa||expired?'Expired':'Valid')}>{visa.zeroVisa?t('জিরো ভিসা','Zero visa'):expired?t('মেয়াদ শেষ','Expired'):`${(visaDaysLeft(visa.expiryDate,today)??0).toLocaleString(bn?'bn-BD':'en-GB')} ${t('দিন','days')}`}</span>:<span>—</span>;
  const metadata=[visa?.group.visaNumber,visa?.group.identity,visa?.group.provider,visa?.group.office,visa?.group.sponsor,visa?.group.profession].map((value,index)=>({label:headings[index+5],value:value||'—'}));
  const showDetails=()=>onDetails(record),ecUrl=record.ecDocument?manpowerDocumentUrl(record.ecDocument.id,country,record.source):null;
  const cells:ReactNode[]=[serial,<div key="name"><strong>{record.name}</strong><ProcessingIdentity row={record} bn={bn}/></div>,record.passportNo,record.staff||'—',statusBadge,...metadata.map((field,index)=>index===1?<strong key="identity">{field.value}</strong>:field.value),remainingBadge,ecUrl?<a key="ec" href={ecUrl} target="_blank" rel="noopener noreferrer" aria-label={`${t('EC PDF খুলুন','Open EC PDF')} — ${record.name}`}>{t('PDF খুলুন','Open PDF')}</a>:<span key="ec" title={t('EC কপি আপলোড করা হয়নি','EC copy not uploaded')}>—</span>,<button key="details" type="button" disabled={busy||saving} onClick={showDetails}>{t('বিস্তারিত','Details')}</button>];
  return{record,serial,statusBadge,remainingBadge,metadata,showDetails,ecUrl,cells};
 });
 return <>
  <div className={`${s.tableWrap} ${s.visaWrap}`}><table className={s.visaTable} role="table" aria-label={t('ম্যানপাওয়ার যাত্রীর তালিকা','Manpower passenger list')}><thead className={w.workflowTableHead} data-workflow-header="manpower"><tr>{headings.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.record.id}>{row.cells.map((cell,column)=><td key={headings[column]}>{cell}</td>)}</tr>)}</tbody></table></div>
  <div className={s.visaCards} aria-label={t('ম্যানপাওয়ার যাত্রী','Manpower passengers')}>{rows.map(row=><article className={s.visaPassengerCard} key={row.record.id}>
   <header className={s.visaCardHeader}><div className={s.visaCardTopline}><span className={s.visaCardSerial}>SL <b>{row.serial}</b></span>{row.statusBadge}</div><h3>{row.record.name}</h3><div className={s.visaCardPassport}><span>{t('পাসপোর্ট','Passport')}</span><strong>{row.record.passportNo}</strong></div><ProcessingIdentity row={row.record} bn={bn}/></header>
   <div className={s.visaCardSummary}><div><span>{headings[3]}</span><strong>{row.record.staff||'—'}</strong></div><div><span>{headings[11]}</span>{row.remainingBadge}</div></div>
   <dl className={s.visaCardMetadata}>{row.metadata.map((field,index)=><div key={field.label} className={index>=4?s.visaCardWideField:undefined}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
   <footer className={`${s.visaCardActions} ${s.manpowerCardActions}`} data-has-ec={!!row.ecUrl}>{row.ecUrl?<a href={row.ecUrl} target="_blank" rel="noopener noreferrer" aria-label={`${t('EC PDF খুলুন','Open EC PDF')} — ${row.record.name}`}><FileText size={15} aria-hidden="true"/><span className={s.ecActionLabel}><small>EC COPY</small><strong>{t('PDF খুলুন','Open PDF')}</strong></span></a>:<p className={s.manpowerEc}><FileText size={15} aria-hidden="true"/><span>EC COPY</span><span>{t('আপলোড হয়নি','Not uploaded')}</span></p>}<button type="button" disabled={busy||saving} onClick={row.showDetails} aria-label={`${t('যাত্রীর বিস্তারিত','Passenger details')} — ${row.record.name}`}><UserRound size={15} aria-hidden="true"/>{t('বিস্তারিত','Details')}</button></footer>
  </article>)}</div>
  {onStatusChange&&<div id={menuId} ref={menuRef} popover="auto" className={`${s.statusActions} ${s.manpowerStatusActions}`} role="menu" aria-label={active?`${active.name} — ${t('ম্যানপাওয়ারের অবস্থা','Manpower status')}`:t('ম্যানপাওয়ারের অবস্থা','Manpower status')} onToggle={e=>{if(e.newState==='closed'&&!e.currentTarget.matches(':popover-open'))setActive(null);}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)&&e.relatedTarget!==triggerRef.current)closeMenu();}} onKeyDown={e=>{
   if(e.key==='Escape'){e.preventDefault();closeMenu(true);return;}
   if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
   e.preventDefault();const buttons=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')),index=buttons.indexOf(document.activeElement as HTMLButtonElement);
   const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:e.key==='ArrowUp'?(index-1+buttons.length)%buttons.length:(index+1)%buttons.length;buttons[next]?.focus();
  }}>{active&&MANPOWER_STATUSES.map(status=><button key={status} type="button" role="menuitemradio" data-action={status} aria-checked={manpowerStatusLabel(active.status)===status} disabled={busy||saving||status==='Done'&&!onDone} onClick={()=>void chooseStatus(status)}>{status}</button>)}</div>}
 </>;
}
export default function OkalaVisaWorkspace({country,send=transport,storageOrigin=process.env.NEXT_PUBLIC_SUPABASE_URL??'',renderLegacyManpower}:Props){
 const {language}=useCompanyAdminLanguage(),bn=language==='bn',t=(b:string,e:string)=>bn?b:e,today=useVisaToday();
 const[data,setData]=useState<OkalaWorkspace|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState<string|null>(null),[view,setView]=useState<View|null>(null),[formError,setFormError]=useState(''),[lookup,setLookup]=useState<PassportChoice|null>(null),[passportNo,setPassportNo]=useState(''),[inline,setInline]=useState<{id:string;revision:number}|null>(null),[issueDate,setIssueDate]=useState(''),[visaFile,setVisaFile]=useState<File|null>(null);
 const[memberMedicalDate,setMemberMedicalDate]=useState('');
 const[memberEntryMode,setMemberEntryMode]=useState<MemberEntryMode>('registered');
 const[suppliers,setSuppliers]=useState<VisaSupplier[]>([]),[supplierId,setSupplierId]=useState(''),[supplierName,setSupplierName]=useState(''),[supplierError,setSupplierError]=useState('');
 const supplierRetry=useRef<{name:string;id:string}|null>(null),zeroRetry=useRef<{key:string;id:string}|null>(null);
 const[groupPrice,setGroupPrice]=useState(''),[groupCapacity,setGroupCapacity]=useState(1),[groupZeroCount,setGroupZeroCount]=useState(0);
 const[manpowerOpen,setManpowerOpen]=useState(false),[manpowerError,setManpowerError]=useState('');
 const[visaError,setVisaError]=useState('');
 const[ecFile,setEcFile]=useState<File|null>(null),ecUploadRetry=useRef<{key:string;requestId:string}|null>(null);
 const[downloadingGroups,setDownloadingGroups]=useState<Set<string>>(()=>new Set()),[downloadError,setDownloadError]=useState(''),activeDownloads=useRef(new Set<string>());
 const groupPointer=useRef('mouse'),statusPopover=useRef<HTMLDivElement>(null),statusTrigger=useRef<HTMLButtonElement|null>(null);
 const dialog=useRef<HTMLDialogElement>(null),visaSection=useRef<HTMLDetailsElement>(null),controllers=useRef(new Set<AbortController>()),working=useRef(false),alive=useRef(true),loaded=useRef(false),uploadRetry=useRef<{key:string;requestId:string}|null>(null);
 useEffect(()=>{alive.current=true;const active=controllers.current;return()=>{alive.current=false;for(const c of active)c.abort();};},[]);
 const request=useCallback(async(url:string,body?:Record<string,unknown>)=>{const c=new AbortController();controllers.current.add(c);try{const response=await send(url,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:c.signal,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const value:unknown=await response.json();if(c.signal.aborted||!alive.current)throw new DOMException('Aborted','AbortError');if(!response.ok)throw Error(value&&typeof value==='object'&&'error'in value&&typeof value.error==='string'?value.error:'OKALA_UNAVAILABLE');return value;}finally{controllers.current.delete(c);}},[send]);
  const load=useCallback(async()=>{if(working.current)return;working.current=true;setBusy(true);setError('');try{const result=checkedOkalaWorkspace(await request('/api/okala-visa?'+new URLSearchParams({country})),country);setData(result);loaded.current=true;setSelected(old=>result.groups.some(g=>g.id===old)?old:newestGroups(result.groups)[0]?.id??null);}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError')){setError(loadErrorText(e,bn));setData(null);loaded.current=false;}}finally{working.current=false;if(alive.current)setBusy(false);}},[country,request,bn]);
 const loadSuppliers=useCallback(async()=>{if(country!=='Saudi Arabia')return;try{const snapshot=checkedSupplierSnapshot(await request('/api/visa-suppliers?country='+encodeURIComponent(country)));setSuppliers(snapshot.suppliers);setSupplierError('');}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setSupplierError(bn?'সরবরাহকারীর তালিকা লোড হয়নি।':'Supplier list could not be loaded.');}},[country,request,bn]);
 const newSupplierForm=view?.kind==='group'&&!view.group&&country==='Saudi Arabia';
 useEffect(()=>{if(!newSupplierForm)return;const refresh=()=>void loadSuppliers();window.addEventListener('focus',refresh);return()=>window.removeEventListener('focus',refresh);},[newSupplierForm,loadSuppliers]);
 useEffect(()=>{const refresh=()=>{if(loaded.current)void load();};window.addEventListener(eventName,refresh);window.addEventListener('probashlink:visa-suppliers-updated',refresh);return()=>{window.removeEventListener(eventName,refresh);window.removeEventListener('probashlink:visa-suppliers-updated',refresh);};},[load]);
 useEffect(()=>{const refresh=()=>{if(loaded.current&&!view&&document.visibilityState==='visible')void load();};window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[load,view]);
 useEffect(()=>{if(view&&!dialog.current?.open)dialog.current?.showModal();if(!view&&dialog.current?.open)dialog.current.close();},[view]);
 const activeStatusId=inline?.id;
 useLayoutEffect(()=>{
  const menu=statusPopover.current,anchor=statusTrigger.current;if(!activeStatusId||!data?.canEdit||!menu||!anchor)return;
  const position=()=>{
   const rect=anchor.getBoundingClientRect();
   if(!anchor.isConnected||rect.bottom<0||rect.top>window.innerHeight||rect.right<0||rect.left>window.innerWidth){menu.hidePopover();setInline(null);return;}
   const placement=okalaStatusMenuPosition(rect,menu.getBoundingClientRect(),{width:window.innerWidth,height:window.innerHeight});
   menu.style.left=`${placement.left}px`;menu.style.top=`${placement.top}px`;menu.dataset.placement=placement.placement;
  };
  if(!menu.matches(':popover-open'))menu.showPopover();position();menu.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true});
  window.addEventListener('resize',position);window.addEventListener('scroll',position,true);
  return()=>{window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true);if(menu.matches(':popover-open'))menu.hidePopover();};
 },[activeStatusId,data?.canEdit]);
 const group=data?.groups.find(g=>g.id===selected)??null;
 const findGroup=(id:string)=>data?.groups.find(g=>g.id===id)??data?.archivedGroups?.find(g=>g.id===id);
 const issuedGroup=(g:OkalaGroup)=>okalaGroupHasIssuedVisa(g,data?.visas);
 const currentFormGroup=view?.kind==='group'&&view.group?(findGroup(view.group.id)??view.group):null;
 const groupLocked=!!currentFormGroup;
 const formGroup=groupLocked?currentFormGroup:view?.kind==='group'?view.group:null;
 const groupPriceLocked=!!formGroup&&okalaPriceHasBeenSet(formGroup.extras?.perVisaPrice);
 const archiveLocked=view?.kind==='archive'&&view.entity==='group'&&!!findGroup(view.id)&&issuedGroup(findGroup(view.id)!);
 const issuedNotice=t('ভিসা ইস্যু হয়েছে—এই গ্রুপ সরানো যাবে না।','A visa has been issued; this group cannot be archived.');
 const groupLockedNotice=groupPriceLocked?t('প্রতি ভিসার দাম সেভ করা হয়েছে। শুধু ইস্যু হয়নি এমন জিরো ভিসার সংখ্যা পরিবর্তন করা যাবে।','Per visa price is saved. Only the unused zero visa count can be changed.'):t('প্রতি ভিসার দাম একবার লেখা যাবে; সেভ করার পর দামটি লক হবে।','Per visa price can be entered once; it locks after saving.');
 function open(next:View){if(busy||next.kind==='archive'&&next.entity==='group'&&findGroup(next.id)&&issuedGroup(findGroup(next.id)!))return;setFormError('');setLookup(null);setPassportNo(next.kind==='member'?next.member?.passportNo??'':'');setIssueDate('');setVisaFile(null);setEcFile(null);uploadRetry.current=null;ecUploadRetry.current=null;if(next.kind==='group'){if(!next.group)void loadSuppliers();setSupplierId(next.group?.supplierId??'');setSupplierName('');setSupplierError('');supplierRetry.current=null;setGroupPrice(next.group?.extras?.perVisaPrice??'');setGroupCapacity(next.group?.capacity??1);setGroupZeroCount(next.group?.zeroVisaCount??0);}if(next.kind==='member'){setMemberMedicalDate(next.member?.medicalDate??'');setMemberEntryMode(next.member?.source==='processing-only'?'processing-only':'registered');}setView(next);}
 function editGroup(g:OkalaGroup){if(!data?.canEdit||busy)return;setSelected(g.id);setInline(null);open({kind:'group',group:g,newId:''});}
 async function downloadGroupList(id:string){
  if(!data)return;
  const owner=data.groups.find(item=>item.id===id);
  if(!owner||owner.archived||busy||activeDownloads.current.has(id))return;
  const company=companies[data.companyId],companyLabel=company.license&&!company.name.toUpperCase().includes(company.license.toUpperCase())?`${company.name} ${company.license}`:company.name;
  activeDownloads.current.add(id);setDownloadingGroups(new Set(activeDownloads.current));setDownloadError('');
  try{
   const{downloadOkalaGroupListImage}=await import('@/lib/okala-visa/group-list-image');
   if(!alive.current)return;
   await downloadOkalaGroupListImage(owner,data.visas,companyLabel);
  }catch{
   if(alive.current)setDownloadError(t(`ওকালা ${owner.identity}-এর PNG তৈরি হয়নি। আবার ডাউনলোড করুন।`,`The PNG for OKALA ${owner.identity} could not be created. Try downloading again.`));
  }finally{
   activeDownloads.current.delete(id);if(alive.current)setDownloadingGroups(new Set(activeDownloads.current));
  }
 }
 function cardDate(value:string|null|undefined){return value&&validOkalaDate(value)?new Date(`${value}T00:00:00Z`).toLocaleDateString(bn?'bn-BD':'en-GB',{day:'numeric',month:'short',year:'2-digit',timeZone:'Asia/Dhaka'}):'—';}
 function close(){if(working.current)return;setView(null);setFormError('');}
 function apply(value:unknown){const result=checkedOkalaWorkspace(value,country);setData(result);loaded.current=true;setSelected(old=>result.groups.some(g=>g.id===old)?old:newestGroups(result.groups)[0]?.id??null);return result;}
 async function transferProcessingManpower(visa:VisaRecord){
  if(working.current||busy||!data?.canEdit||visa.source!=='processing-only'||visa.zeroVisa)return false;
  const current=activeVisaRecords(data).find(item=>item.issuanceId===visa.issuanceId);
  if(!current||!samePassenger(current,visa)||current.id!==visa.id||current.revision!==visa.revision){setVisaError(t('তথ্য বদলেছে। আবার দেখুন দিয়ে বর্তমান তালিকা মিলিয়ে নিন।','The record changed. Refresh and check the current list.'));return false;}
  working.current=true;setBusy(true);setVisaError('');setFormError('');
  try{
   const updated=checkedOkalaWorkspace(await request('/api/processing-manpower/transfer',{country,issuanceId:visa.issuanceId,processingPassportId:visa.processingPassportId,memberId:visa.id,revision:visa.revision}),country);
   const transferred=updated.manpower?.some(row=>samePassenger(row,visa)&&row.visa?.issuanceId===visa.issuanceId);
   if(!transferred||activeVisaRecords(updated).some(row=>row.issuanceId===visa.issuanceId))throw Error('OKALA_INVALID_RESPONSE');
   apply(updated);setManpowerOpen(true);if(view?.kind==='details'&&view.visa.issuanceId===visa.issuanceId)setView(null);window.dispatchEvent(new Event(eventName));return true;
  }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError')){const message=t('ম্যানপাওয়ারে স্থানান্তর নিশ্চিত হয়নি। আবার দেখুন দিয়ে বর্তমান তালিকা মিলিয়ে নিন।','The transfer to Manpower was not confirmed. Refresh and check the current list.');setVisaError(message);if(view?.kind==='details')setFormError(message);}return false;}
  finally{working.current=false;if(alive.current)setBusy(false);}
 }
 async function saveManpowerStatus(row:ManpowerRow,status:ManpowerImmediateStatus){
  if(working.current||!data?.canEdit||!MANPOWER_IMMEDIATE_STATUSES.includes(status))return false;
  const current=data.manpower?.find(item=>item.id===row.id);
  if(!current||!samePassenger(current,row)||current.revision!==row.revision){setManpowerError(t('তথ্য বদলেছে। আবার দেখুন দিয়ে বর্তমান অবস্থা মিলিয়ে নিন।','The record changed. Refresh and check the current status.'));return false;}
  if(manpowerStatusLabel(current.status)===status)return true;
  working.current=true;setBusy(true);setManpowerError('');
  try{
   if(row.source==='processing-only')await request('/api/processing-manpower/status',{country,recordId:row.id,processingPassportId:row.processingPassportId,revision:row.revision,status});
   else await request('/api/workflow-records',{action:'update',id:row.id,country,revision:row.revision,status,reportDate:null});
   const updated=apply(await request('/api/okala-visa?'+new URLSearchParams({country}))),saved=updated.manpower?.find(item=>item.id===row.id&&samePassenger(item,row));
   if(!saved||saved.status!==status||saved.revision<=row.revision)throw Error('WORKFLOW_CHANGED');
   window.dispatchEvent(new Event(eventName));return true;
  }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setManpowerError(e instanceof Error&&e.message==='WORKFLOW_CHANGED'?t('তথ্য বদলেছে। আবার দেখুন দিয়ে বর্তমান অবস্থা মিলিয়ে নিন।','The record changed. Refresh and check the current status.'):errorText(e,bn));return false;}
  finally{working.current=false;if(alive.current)setBusy(false);}
 }
 function startManpowerDone(row:ManpowerRow){
  if(working.current||busy||!data?.canEdit||view)return;
  const current=data.manpower?.find(item=>item.id===row.id);
  if(!current||!samePassenger(current,row)||current.revision!==row.revision){setManpowerError(t('তথ্য বদলেছে। আবার দেখুন দিয়ে বর্তমান অবস্থা মিলিয়ে নিন।','The record changed. Refresh and check the current status.'));return;}
  setManpowerError('');open({kind:'manpower-done',row:current});
 }
 async function uploadManpowerEc(){
  if(view?.kind!=='manpower-done'||working.current||!data?.canEdit||!ecFile)return false;
  const row=view.row,current=data.manpower?.find(item=>item.id===row.id),file=ecFile;
  if(!current||!samePassenger(current,row)||current.revision!==row.revision){setFormError(t('তথ্য বদলেছে। ফর্ম বন্ধ করে আবার খুলুন।','The record changed. Close and reopen the form.'));return false;}
  if(file.size<8||file.size>VISA_MAX_BYTES){setFormError(t('সঠিক PDF ফাইল দিন, সর্বোচ্চ ১০ MB।','Choose a valid PDF up to 10 MB.'));return false;}
  if((file.type&&file.type!=='application/pdf')||!file.name.toLowerCase().endsWith('.pdf')||file.name.length>200||/[\/\\\r\n\0]/.test(file.name)){setFormError(errorText(Error('INVALID_VISA_PDF'),bn));return false;}
  working.current=true;setBusy(true);setFormError('');
  try{
   const bytes=await file.arrayBuffer(),sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),value=>value.toString(16).padStart(2,'0')).join('');
   const key=JSON.stringify([country,row.id,row.source??'registered',row.passportId,row.processingPassportId??null,row.revision,file.name,file.size,sha256]);
   if(ecUploadRetry.current?.key!==key)ecUploadRetry.current={key,requestId:crypto.randomUUID()};
   const common={country,requestId:ecUploadRetry.current.requestId,revision:row.revision,name:file.name,mime:'application/pdf' as const,size:file.size,sha256};
   let body:ManpowerUploadBody;
   if(row.source==='processing-only'){
    if(typeof row.id!=='string')throw Error('OKALA_INVALID_RESPONSE');
    body={...common,recordId:row.id,passportId:null,processingPassportId:row.processingPassportId};
   }else{
    if(typeof row.id!=='number')throw Error('OKALA_INVALID_RESPONSE');
    body={...common,recordId:row.id,passportId:row.passportId};
   }
   const endpoint=row.source==='processing-only'?'/api/processing-manpower':'/api/manpower';
   const prepared=checkedManpowerUpload(await request(`${endpoint}/prepare`,body),body,storageOrigin);
   if(!prepared.alreadyUploaded){const controller=new AbortController();controllers.current.add(controller);try{const response=await send(prepared.uploadUrl!,{method:'PUT',headers:{'Content-Type':'application/pdf','x-upsert':'false'},body:file,credentials:'omit',redirect:'error',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(90000)])});if(!response.ok)throw Error('UPLOAD_INCOMPLETE');}finally{controllers.current.delete(controller);}}
   const updated=checkedOkalaWorkspace(await request(`${endpoint}/commit`,{country,requestId:body.requestId}),country),completed=updated.manpower?.find(item=>item.id===row.id&&samePassenger(item,row)),document=completed?.ecDocument;
   if(!completed||completed.passportNo!==row.passportNo||completed.status!=='Done'||completed.revision<=row.revision||!document||document.id!==prepared.documentId||document.name!==body.name||document.mime!==body.mime||document.size!==body.size||document.sha256!==body.sha256)throw Error('OKALA_INVALID_RESPONSE');
   apply(updated);ecUploadRetry.current=null;setEcFile(null);setView(null);window.dispatchEvent(new Event(eventName));return true;
  }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setFormError(errorText(e,bn));return false;}
  finally{working.current=false;if(alive.current)setBusy(false);}
 }
 async function command(action:string,body:Record<string,unknown>,finish=true){if(working.current||!data?.canEdit)return false;if(action==='group_archive'&&typeof body.id==='string'&&findGroup(body.id)&&issuedGroup(findGroup(body.id)!)){setFormError(issuedNotice);return false;}working.current=true;setBusy(true);setFormError('');setError('');try{apply(await request('/api/okala-visa',{action,country,data:body}));if(action==='group_save')window.dispatchEvent(new Event('probashlink:visa-suppliers-updated'));if(finish)setView(null);setInline(null);return true;}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setFormError(errorText(e,bn));return false;}finally{working.current=false;if(alive.current)setBusy(false);}}
 async function findPassport(){if(working.current||!data?.canEdit)return;const normalized=passportNo.trim().toUpperCase();if(!/^[A-Z0-9]{4,32}$/.test(normalized)){setFormError(t('সঠিক পাসপোর্ট নম্বর দিন।','Enter a valid passport number.'));return;}working.current=true;setBusy(true);setLookup(null);setFormError('');try{const result=await request('/api/okala-visa?'+new URLSearchParams({country,passportNo:normalized}));if(!result)throw Error('PASSPORT_NOT_FOUND');setLookup(checkedPassportChoice(result,normalized));setPassportNo(normalized);}catch(e){setFormError(errorText(e,bn));}finally{working.current=false;if(alive.current)setBusy(false);}}
 function chooseMemberMode(mode:MemberEntryMode){if(busy||memberEntryMode===mode)return;setMemberEntryMode(mode);setLookup(null);setPassportNo('');setMemberMedicalDate('');setFormError('');}
 async function addSupplier(){
  const name=supplierName.trim();if(!name||working.current)return;
  working.current=true;setBusy(true);setSupplierError('');
  if(supplierRetry.current?.name!==name)supplierRetry.current={name,id:crypto.randomUUID()};
  try{const snapshot=checkedSupplierSnapshot(await request('/api/visa-suppliers',{country,requestId:supplierRetry.current.id,action:'supplier_add',data:{name}}));const added=snapshot.suppliers.find(item=>item.name.toLocaleLowerCase()===name.toLocaleLowerCase());if(!added)throw Error('INVALID_OKALA_RESPONSE');setSuppliers(snapshot.suppliers);setSupplierId(added.id);setSupplierName('');supplierRetry.current=null;window.dispatchEvent(new Event('probashlink:visa-suppliers-updated'));}
  catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setSupplierError(t('সরবরাহকারী যোগ নিশ্চিত হয়নি। একই নাম রেখে আবার চেষ্টা করুন।','Supplier creation was not confirmed. Retry with the same name.'));}
  finally{working.current=false;if(alive.current)setBusy(false);}
 }
 async function saveGroup(form:HTMLFormElement){
  if(view?.kind!=='group')return;
  const fields=new FormData(form),body:Record<string,unknown>={id:formGroup?.id??view.newId,...(formGroup?{revision:view.group?.revision??formGroup.revision}:{})};
  for(const key of ['identity','office','provider','profession','visaNumber','sponsor'] as const)body[key]=groupLocked&&formGroup?formGroup[key]:String(fields.get(key)??'').trim();
  body.capacity=groupLocked&&formGroup?formGroup.capacity:Number(fields.get('capacity'));body.extras={...formGroup?.extras};body.zeroVisaCount=formGroup?groupZeroCount:0;
  if(!formGroup&&country==='Saudi Arabia'){const chosen=suppliers.find(item=>item.id===supplierId);if(!chosen){setFormError(t('ভিসা সরবরাহকারী বাছুন।','Select a visa supplier.'));return;}body.provider=chosen.name;(body.extras as Record<string,string>).visaSupplierId=chosen.id;}
  if(!groupPriceLocked){try{const price=normalizeOkalaUnitPrice(fields.get('perVisaPrice'));if(price===null)delete (body.extras as Record<string,string>).perVisaPrice;else (body.extras as Record<string,string>).perVisaPrice=price;}catch{setFormError(t('প্রতি ভিসার সঠিক দাম দিন: শূন্য বা বেশি, সর্বোচ্চ ২ দশমিক।','Enter a valid per-visa price: zero or more, with at most 2 decimal places.'));return;}}
  if(!Number.isInteger(body.capacity)||Number(body.capacity)<1||Number(body.capacity)>24||formGroup&&Number(body.capacity)<formGroup.usedSlots){setFormError(t('আসনসংখ্যা ১–২৪ দিন; যুক্ত যাত্রীর সংখ্যার কম নয়।','Use 1–24 seats, at least the number of assigned passengers.'));return;}
  if(!Number.isInteger(body.zeroVisaCount)||Number(body.zeroVisaCount)<0||Number(body.zeroVisaCount)>Number(body.capacity)){setFormError(t('জিরো ভিসার সংখ্যা শূন্য থেকে আসনসংখ্যার মধ্যে দিন।','Zero visa count must be between zero and the person count.'));return;}
  await command('group_save',body);
 }
 async function saveMember(form:HTMLFormElement){
  if(view?.kind!=='member'||!view.member&&memberEntryMode==='registered'&&!lookup)return;
  const f=new FormData(form);let action:string,body:Record<string,unknown>;
  if(view.member){action='member_update';body={id:view.member.id,revision:view.member.revision,status:view.member.status};}
  else if(memberEntryMode==='processing-only'){
   const name=String(f.get('name')??'').trim(),normalized=passportNo.trim().toUpperCase(),sourceOffice=String(f.get('sourceOffice')??'').trim();
   if(!name||!sourceOffice||!/^[A-Z0-9]{4,32}$/.test(normalized)){setFormError(t('যাত্রীর নাম, সঠিক পাসপোর্ট নম্বর ও প্রেরক অফিস দিন।','Enter the passenger name, a valid passport number and the source office.'));return;}
   action='processing_member_add';body={groupId:view.group.id,name,passportNo:normalized,sourceOffice,status:'ready'};
   for(const key of ['dateOfBirth','passportExpiry','takamolTrade'])body[key]=String(f.get(key)??'').trim()||null;
   if(['dateOfBirth','passportExpiry'].some(key=>body[key]!==null&&!validOkalaDate(body[key]))||typeof body.dateOfBirth==='string'&&body.dateOfBirth>today){setFormError(t('জন্মতারিখ ও পাসপোর্টের মেয়াদের সঠিক তারিখ দিন।','Enter valid birth and passport expiry dates.'));return;}
  }else{action='member_add';body={groupId:view.group.id,passportId:lookup!.passportId,status:'ready'};}
  // Identity and optional passport metadata stay unchanged when editing a saved member.
  for(const key of ['medicalDate','applicationNo','notes'] as const)body[key]=f.has(key)?String(f.get(key)??'').trim()||null:view.member?.[key]??null;
  await command(action,body);
 }
 function canChangeStatus(member:OkalaMember,owner:OkalaGroup){return !!data?.canEdit&&!working.current&&!busy&&!owner.archived&&!member.archived&&!member.issued&&!data.visas.some(visa=>visa.id===member.id);}
 function openStatus(member:OkalaMember,owner:OkalaGroup,anchor:HTMLButtonElement){if(!canChangeStatus(member,owner))return;statusTrigger.current=anchor;setFormError('');setInline({id:member.id,revision:member.revision});}
 async function saveStatus(member:OkalaMember,owner:OkalaGroup,status:ListStatus){
  if(!canChangeStatus(member,owner)||!inline||inline.id!==member.id)return;
  if(inline.revision!==member.revision){setInline(null);setFormError(errorText(Error('OKALA_CHANGED'),bn));return;}
  if(status==='visa issue'){setInline(null);open({kind:'visa',member,group:owner});return;}
  if(status===member.status){setInline(null);return;}
  const saved=await command('member_update',{id:member.id,revision:inline.revision,status,medicalDate:member.medicalDate,applicationNo:member.applicationNo,notes:member.notes},false);
  if(!saved){setInline(null);await load();}
 }
 async function upload(file:File,owner:OkalaGroup,member:OkalaMember|null,kind:'visa'|'group'|'passenger',date:string|null,label?:string){
  if(working.current||!data?.canEdit)return false;
  if(kind==='group'&&issuedGroup(findGroup(owner.id)??owner)){setFormError(t('ভিসা ইস্যু হওয়া গ্রুপে কাগজপত্র পরিবর্তন করা যাবে না।','Documents cannot be changed after a visa has been issued.'));return false;}
  if(!file.size||file.size>VISA_MAX_BYTES){setFormError(errorText(Error('FILE_TOO_LARGE'),bn));return false;}
  const allowed=['application/pdf','image/jpeg','image/png','image/webp'];const mime=file.type||(/\.pdf$/i.test(file.name)?'application/pdf':'');if(!allowed.includes(mime)||kind==='visa'&&(mime!=='application/pdf'||!file.name.toLowerCase().endsWith('.pdf'))){setFormError(errorText(Error('INVALID_VISA_PDF'),bn));return false;}
  if(kind==='visa'&&(!validOkalaDate(date)||date>today)){setFormError(errorText(Error('INVALID_VISA_DATE'),bn));return false;}
  working.current=true;setBusy(true);setFormError('');
  try{
   const bytes=await file.arrayBuffer(),sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
   const storedName=label?`${label} · ${file.name}`.slice(0,200):file.name;const key=JSON.stringify([country,owner.id,member?.id??null,kind,date,mime,storedName,file.size,sha256]);if(uploadRetry.current?.key!==key)uploadRetry.current={key,requestId:crypto.randomUUID()};
   const body:OkalaUploadBody={country,requestId:uploadRetry.current.requestId,groupId:owner.id,memberId:member?.id??null,kind,name:storedName,mime,size:file.size,sha256,issueDate:date};
   const prepared=checkedOkalaUpload(await request('/api/okala-visa/prepare',body),body,storageOrigin);
   if(!prepared.alreadyUploaded){const c=new AbortController();controllers.current.add(c);try{const result=await send(prepared.uploadUrl!,{method:'PUT',headers:{'Content-Type':mime,'x-upsert':'false'},body:file,credentials:'omit',redirect:'error',signal:AbortSignal.any([c.signal,AbortSignal.timeout(90000)])});if(!result.ok)throw Error('UPLOAD_INCOMPLETE');}finally{controllers.current.delete(c);}}
   const value=await request('/api/okala-visa/commit',{country,requestId:body.requestId});const updated=apply(value);
   if(kind==='visa'){if(!updated.visas.some(v=>v.id===member?.id&&v.issueDate===date&&v.documentId===prepared.documentId))throw Error('OKALA_INVALID_RESPONSE');setView(null);if(visaSection.current)visaSection.current.open=true;}else if(view?.kind==='group'){const fresh=updated.groups.find(g=>g.id===owner.id);if(fresh)setView({...view,group:fresh});}else if(view?.kind==='member'){const fresh=updated.groups.find(g=>g.id===owner.id),person=fresh?.members.find(m=>m.id===member?.id);if(fresh&&person)setView({...view,group:fresh,member:person});}
   uploadRetry.current=null;if(kind==='visa')window.dispatchEvent(new Event('probashlink:visa-suppliers-updated'));return true;
  }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setFormError(errorText(e,bn));return false;}finally{working.current=false;if(alive.current)setBusy(false);}
 }

 async function confirmVisaZero(visa:VisaRecord,note:string){
  if(working.current||!data?.canEdit||visa.zeroVisa)return;
  working.current=true;setBusy(true);setFormError('');
  const key=JSON.stringify([visa.issuanceId,note]);if(zeroRetry.current?.key!==key)zeroRetry.current={key,id:crypto.randomUUID()};
  try{checkedSupplierSnapshot(await request('/api/visa-suppliers',{country,requestId:zeroRetry.current.id,action:'issued_zero',data:{issuanceId:visa.issuanceId,note}}));apply(await request('/api/okala-visa?'+new URLSearchParams({country})));setView(null);zeroRetry.current=null;window.dispatchEvent(new Event('probashlink:visa-suppliers-updated'));}
  catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setFormError(errorText(e,bn));}
  finally{working.current=false;if(alive.current)setBusy(false);}
 }
 function detailsContent(v:VisaRecord){const fields:[[string,string],string|null][]=[[["যাত্রী","Passenger"],v.name],[["পাসপোর্ট","Passport"],v.passportNo],[["স্টাফ","Staff"],v.staff],[["ওকালা আইডি","OKALA ID"],v.group.identity],[["ইস্যুর তারিখ","Issue date"],v.issueDate],[["মেয়াদ শেষ","Expiry date"],v.expiryDate],[["বাকি","Remaining"],`${(visaDaysLeft(v.expiryDate,today)??0).toLocaleString(bn?'bn-BD':'en-GB')} ${t('দিন','days')}`],[["ভিসা নম্বর","Visa number"],v.group.visaNumber],[["প্রসেসিং অফিস","Processing office"],v.group.office],[["প্রোভাইডার","Provider"],v.group.provider],[["স্পনসর","Sponsor"],v.group.sponsor],[["পেশা","Profession"],v.group.profession],[["জন্মতারিখ","Date of birth"],v.dateOfBirth],[["তাকামুল পেশা","Takamol trade"],v.takamolTrade],[["মেডিকেল তারিখ","Medical date"],v.medicalDate],[["মেডিকেলের মেয়াদ","Medical expiry"],v.medicalExpiry],[["আবেদন নম্বর","Application number"],v.applicationNo],[["পাসপোর্টের মেয়াদ","Passport expiry"],v.passportExpiry],[["নোট","Notes"],v.notes]];return <>{v.zeroVisa&&<p className={s.error}>{t('জিরো ভিসা — এই ভিসা ব্যবহারযোগ্য নয়।','Zero visa — this visa is not usable.')}</p>}<ProcessingIdentity row={v} bn={bn}/><div className={s.detailGrid}>{fields.map(([names,value])=><div key={names[1]}><small>{names[bn?0:1]}</small><strong>{value||'—'}</strong></div>)}</div><h3>{t('ভিসা কপি','Visa copy')}</h3><a className={s.pdfLink} href={okalaDocumentUrl(v.documentId,country)} target="_blank" rel="noopener noreferrer">{t('PDF খুলুন','Open PDF')}</a><h3>{t('যাত্রীর কাগজপত্র','Passenger documents')}</h3><Documents items={v.documents.filter(d=>d.id!==v.documentId)} country={country} bn={bn}/></>;}
 function manpowerDetailsContent(row:ManpowerRow){
  const fields=[[t('যাত্রী','Passenger'),row.name],[t('পাসপোর্ট','Passport'),row.passportNo],[t('স্টাফ','Staff'),row.staff],[t('অবস্থা','Status'),manpowerStatusLabel(row.status)]];
  return <>{!row.visa&&<ProcessingIdentity row={row} bn={bn}/>}{row.visa?<><p className={s.context}>{t('ম্যানপাওয়ারের অবস্থা','Manpower status')}: {manpowerStatusLabel(row.status)}</p>{detailsContent(row.visa)}</>:<div className={s.detailGrid}>{fields.map(([label,value])=><div key={label}><small>{label}</small><strong>{value||'—'}</strong></div>)}</div>}<h3>EC COPY</h3>{row.ecDocument?<a className={s.pdfLink} href={manpowerDocumentUrl(row.ecDocument.id,country,row.source)} target="_blank" rel="noopener noreferrer" aria-label={`${t('EC PDF খুলুন','Open EC PDF')} — ${row.name}`}>{t('EC PDF খুলুন','Open EC PDF')}</a>:<p className={s.context}>{t('EC কপি আপলোড করা হয়নি।','EC copy not uploaded.')}</p>}</>;
 }
 const activeVisas=data?activeVisaRecords(data):[];
 const groupTotal=(()=>{try{const price=normalizeOkalaUnitPrice(groupPriceLocked?formGroup?.extras?.perVisaPrice:groupPrice);return price===null?'—':formatOkalaMoney(okalaTotalMinorUnits(price,groupCapacity,formGroup?groupZeroCount:0),bn);}catch{return '—';}})();
 const loading=<>{busy&&<p className={w.message} role="status">{t('লোড হচ্ছে…','Loading…')}</p>}{error&&<p className={s.error} role="alert">{error}<button type="button" disabled={busy} onClick={()=>void load()}>{t('আবার দেখুন','Refresh')}</button></p>}</>;
 return <>
 <details className={w.section} onToggle={e=>{if(e.currentTarget.open&&!loaded.current&&!working.current)void load();}}>
  <summary><strong>OKALA<small>AL ISLAH</small></strong><span>{data?data.groups.length.toLocaleString(bn?'bn-BD':'en-GB'):'—'}</span></summary>{loading}
  {data&&<div className={s.content}><div className={s.toolbar}>{data.canEdit&&<button type="button" disabled={busy} onClick={()=>open({kind:'group',group:null,newId:crypto.randomUUID()})}><Plus size={14}/>{t('নতুন ওকালা','New Okala')}</button>}</div>
   {data.canEdit&&<p id="okala-card-edit-help" className={s.srOnly}>{t('এডিট করতে কার্ডে ডাবল-ক্লিক করুন, কিবোর্ডে Enter চাপুন অথবা নির্বাচিত কার্ডে আবার ট্যাপ করুন।','To edit, double-click a card, press Enter, or tap an already selected card.')}</p>}
   <div className={s.groups}>{newestGroups(data.groups).map(g=><article key={g.id} className={s.group} data-active={g.id===selected}><button type="button" className={s.groupOpen} aria-pressed={g.id===selected} aria-haspopup={data.canEdit?'dialog':undefined} aria-describedby={data.canEdit?'okala-card-edit-help':undefined} onPointerDown={e=>{groupPointer.current=e.pointerType;}} onClick={e=>{setSelected(g.id);setInline(null);setFormError('');if(data.canEdit&&(e.detail===0||groupPointer.current==='touch'&&g.id===selected))editGroup(g);}} onDoubleClick={()=>editGroup(g)}><span><Building2 size={13}/><strong title={g.office}>{g.office}</strong><b>{g.usedSlots}/{g.capacity}</b></span><span><BadgeCheck size={13}/><span className={s.groupText} title={g.provider}>{g.provider||'—'}</span></span><span><BriefcaseBusiness size={13}/><span className={s.groupText} title={g.profession}>{g.profession}</span></span><span className={s.groupSponsor}><UserRound size={13}/><span className={s.groupText} title={g.sponsor}>{g.sponsor||'—'}</span></span><span className={s.groupDate}><CalendarDays size={13} aria-label={t('প্রথম ভিসা ইস্যুর তারিখ','First visa issue date')}/><time dateTime={g.firstVisaIssueDate??undefined}>{cardDate(g.firstVisaIssueDate)}</time><em className={s.groupSerial} aria-label={`${t('গ্রুপ ক্রম','Group number')} ${g.serial??'—'}`}>#{g.serial??'—'}</em></span></button><button type="button" className={s.groupDownload} aria-label={`${t('যাত্রীর তালিকা PNG ডাউনলোড করুন','Download passenger list PNG')} — ${g.identity}`} title={`${t('যাত্রীর তালিকা PNG ডাউনলোড করুন','Download passenger list PNG')} — ${g.identity}`} aria-busy={downloadingGroups.has(g.id)} disabled={busy||downloadingGroups.has(g.id)} onPointerDown={e=>e.stopPropagation()} onDoubleClick={e=>{e.preventDefault();e.stopPropagation();}} onClick={e=>{e.preventDefault();e.stopPropagation();if(e.detail>1)return;void downloadGroupList(g.id);}}>{downloadingGroups.has(g.id)?<LoaderCircle className={s.downloadSpinner} size={13} aria-hidden="true"/>:<Download size={13} aria-hidden="true"/>}</button>{data.canEdit&&g.id===selected&&!issuedGroup(g)&&<button type="button" className={s.groupDelete} aria-label={`${t('গ্রুপ সরান','Archive group')} ${g.identity}`} disabled={busy} onClick={()=>open({kind:'archive',entity:'group',id:g.id,revision:g.revision,name:g.identity})}><Trash2 size={13}/></button>}</article>)}</div>
   {downloadError&&<p className={s.error} role="alert">{downloadError}</p>}
   {!data.groups.length&&<p className={s.empty}>{t('এখনো ওকালা গ্রুপ নেই।','No Okala groups yet.')}</p>}
   {group&&<div className={s.register}><header><h2>{t('পাসপোর্ট তালিকা','Passport list')}</h2><div>{group.supplierId&&<a className={s.supplierAccount} href={workflowHref('visa',null,group.supplierId)}>{t('ভিসার খাতা','Visa account')} →</a>}{data.canEdit&&<><button disabled={busy||group.usedSlots>=group.capacity} type="button" onClick={()=>open({kind:'member',group,member:null})}><Plus size={13}/>{t('যাত্রী যোগ করুন','Add passenger')}</button></>}</div></header>
    <div className={s.tableWrap}><table className={s.ledger}><thead className={w.workflowTableHead} data-workflow-header="okala"><tr>{['SL',t('যাত্রী','Candidate'),t('পাসপোর্ট','Passport'),t('স্টাফ','Staff'),t('মেডিকেল তারিখ','Medical date'),t('মেয়াদ','Validity'),t('তাকামুল','Takamol'),t('অফিস','Office'),t('অবস্থা','Status'),t('কাজ','Actions')].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{group.members.filter(m=>!m.archived&&!m.issued).map((m,i)=><tr key={m.id}><td>{i+1}</td><td><strong>{m.name}</strong><ProcessingIdentity row={m} bn={bn}/></td><td>{m.passportNo}</td><td>{m.staff||'—'}</td><td>{m.medicalDate||'—'}</td><td><MedicalValidity medicalDate={m.medicalDate} today={today} bn={bn}/></td><td>{m.takamolTrade||'—'}</td><td>{group.office}</td><td><div className={s.statusControl}><button type="button" disabled={!data.canEdit||busy} className={`${s.statusButton} ${w.workflowStatus}`} data-tone={workflowStatusTone(m.status)} aria-label={`${m.name}: ${statusLabel(m.status)} — ${t('অবস্থা পরিবর্তন','Change status')}`} aria-expanded={data.canEdit&&inline?.id===m.id} aria-controls={`okala-status-${m.id}`} popoverTarget={`okala-status-${m.id}`} popoverTargetAction="show" onClick={e=>openStatus(m,group,e.currentTarget)} onDoubleClick={e=>openStatus(m,group,e.currentTarget)}>{statusLabel(m.status)}</button>{data.canEdit&&<div id={`okala-status-${m.id}`} ref={inline?.id===m.id?statusPopover:undefined} popover="auto" className={s.statusActions} data-open={inline?.id===m.id} role="group" aria-label={`${m.name} ${t('অবস্থা বাছাই করুন','Choose status')}`} aria-busy={busy} onToggle={e=>{if(e.newState==='closed')setInline(current=>current?.id===m.id?null:current);}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.currentTarget.hidePopover();setInline(null);statusTrigger.current?.focus({preventScroll:true});}}}>{inline?.id===m.id&&statusActions.map(action=><button key={action.value} type="button" data-action={action.value} aria-pressed={action.value===m.status} disabled={busy} onClick={()=>void saveStatus(m,group,action.value)}>{action.label}</button>)}</div>}</div></td><td>{data.canEdit&&<div className={s.actions}><button type="button" aria-label={`${t('এডিট','Edit')} ${m.name}`} disabled={busy} onClick={()=>open({kind:'member',group,member:m})}><Pencil size={14}/></button><button type="button" aria-label={`${t('সরান','Archive')} ${m.name}`} disabled={busy} onClick={()=>open({kind:'archive',entity:'member',id:m.id,revision:m.revision,name:m.name})}><Trash2 size={14}/></button></div>}</td></tr>)}</tbody></table></div>
    {!group.members.some(m=>!m.archived&&!m.issued)&&<p className={s.empty}>{t('ওকালায় অপেক্ষমাণ যাত্রী নেই।','No passengers remain in Okala.')}</p>}
    <footer>{t('যুক্ত','Assigned')} {group.usedSlots}/{group.capacity} · {t('খালি','Available')} {group.capacity-group.usedSlots}</footer>
   </div>}
   {formError&&!view&&<p className={s.error} role="alert">{formError}</p>}
   {group&&<details className={s.history}><summary><History size={14}/>{t('ইতিহাস ও সরানো যাত্রী','History and archived passengers')}</summary>{group.members.filter(m=>m.archived).map(m=><div className={s.archiveRow} key={m.id}><span>{m.name} · {m.passportNo}</span>{data.canEdit&&<button disabled={busy} type="button" onClick={()=>void command('member_restore',{id:m.id,revision:m.revision},false)}><RotateCcw size={13}/>{t('ফিরিয়ে আনুন','Restore')}</button>}</div>)}{group.history.map(h=><div key={h.id} className={s.archiveRow}><span>{h.label||h.action}</span><time>{new Date(h.createdAt).toLocaleString(bn?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka'})}</time></div>)}</details>}
   {!!data.archivedGroups?.length&&<details className={s.history}><summary><History size={14}/>{t('সরানো গ্রুপ','Archived groups')}</summary>{data.archivedGroups.map(g=><div className={s.archiveRow} key={g.id}><span>{g.identity} · {g.office}</span>{data.canEdit&&<button type="button" disabled={busy} onClick={()=>void command('group_restore',{id:g.id,revision:g.revision},false)}><RotateCcw size={13}/>{t('ফিরিয়ে আনুন','Restore')}</button>}</div>)}</details>}
  </div>}
 </details>
 <details ref={visaSection} className={w.section} onToggle={e=>{if(e.currentTarget.open&&!loaded.current&&!working.current)void load();}}><summary><strong>VISA<small>AL ISLAH</small></strong><span>{data?activeVisas.length.toLocaleString(bn?'bn-BD':'en-GB'):'—'}</span></summary>{loading}{visaError&&<p className={s.error} role="alert">{visaError}<button type="button" disabled={busy} onClick={()=>{setVisaError('');void load();}}>{t('আবার দেখুন','Refresh')}</button></p>}{data&&(activeVisas.length?<VisaTable records={activeVisas} country={country} bn={bn} today={today} busy={busy} onTransfer={data.canEdit?transferProcessingManpower:undefined} onDetails={visa=>open({kind:'details',visa})}/>:<p className={s.empty}>{t('সক্রিয় ভিসা তালিকায় কোনো যাত্রী নেই।','No passengers in the active Visa list.')}</p>)}</details>
 {data?.manpower===undefined&&data&&renderLegacyManpower?renderLegacyManpower(manpowerOpen):(renderLegacyManpower||data?.manpower!==undefined)&&<details className={w.section} open={manpowerOpen} onToggle={e=>{setManpowerOpen(e.currentTarget.open);if(e.currentTarget.open&&!loaded.current&&!working.current)void load();}}><summary><strong>MANPOWER<small>AL ISLAH</small></strong><span>{data?.manpower?data.manpower.length.toLocaleString(bn?'bn-BD':'en-GB'):'—'}</span></summary>{loading}{manpowerError&&<p className={s.error} role="alert">{manpowerError}<button type="button" disabled={busy} onClick={()=>{setManpowerError('');void load();}}>{t('আবার দেখুন','Refresh')}</button></p>}{data?.manpower&&(data.manpower.length?<ManpowerTable records={data.manpower} country={country} bn={bn} today={today} busy={busy} onDetails={row=>open({kind:'manpower-details',row})} onStatusChange={data.canEdit?saveManpowerStatus:undefined} onDone={data.canEdit?startManpowerDone:undefined}/>:<p className={s.empty}>{t('ম্যানপাওয়ারে এখনো কোনো যাত্রী নেই।','No Manpower records yet.')}</p>)}</details>}
 <dialog ref={dialog} className={`${modal.dialog} ${s.entryDialog}`} onCancel={e=>{e.preventDefault();close();}}><header className={modal.header}><h2>{view?.kind==='group'?(view.group?t('ভিসা / ওকালার মূল তথ্য','Visa / Okala information'):t('নতুন ওকালা','New Okala')):view?.kind==='member'?t('যাত্রীর তথ্য','Passenger information'):view?.kind==='visa'?t('ভিসা ইস্যু','Visa issue'):view?.kind==='visa-zero'?t('জিরো ভিসা নিশ্চিত করুন','Confirm zero visa'):view?.kind==='details'?t('VISA · যাত্রীর তথ্য','VISA · Passenger details'):view?.kind==='manpower-details'?t('MANPOWER · যাত্রীর তথ্য','MANPOWER · Passenger details'):view?.kind==='manpower-done'?t('ম্যানপাওয়ার সম্পন্ন করুন','Complete Manpower'):t('সরানোর নিশ্চিতকরণ','Confirm archive')}</h2><button type="button" className={modal.close} disabled={busy} aria-label={t('বন্ধ করুন','Close')} onClick={close}><X size={18}/></button></header>
 {view?.kind==='group'&&<form key={`${formGroup?.id??view.newId}:${groupLocked?formGroup?.revision:'editable'}`} onSubmit={e=>{e.preventDefault();void saveGroup(e.currentTarget);}}><div className={modal.body}>{groupLocked&&<p className={modal.notice}>{groupLockedNotice}</p>}<div className={s.formGrid}>{([['office','প্রসেসিং অফিস','Processing office'],['provider','ভিসা প্রোভাইডার','Visa provider'],['visaNumber','ভিসা নম্বর','Visa number'],['identity','ওকালা আইডি','OKALA ID'],['sponsor','স্পনসর','Sponsor'],['profession','পেশা','Profession']] as const).map(([name,b,e])=><Field key={name} label={t(b,e)} required>{name==='provider'&&!groupLocked&&country==='Saudi Arabia'?<><select name="provider" aria-label={t('ভিসা প্রোভাইডার','Visa provider')} required value={supplierId} onChange={e=>setSupplierId(e.target.value)} disabled={busy||!data?.canEdit}><option value="">{t('সরবরাহকারী বাছুন','Select supplier')}</option>{suppliers.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select><span className={s.supplierAdd}><input value={supplierName} onChange={e=>setSupplierName(e.target.value)} placeholder={t('নতুন সরবরাহকারীর নাম','New supplier name')} aria-label={t('নতুন সরবরাহকারীর নাম','New supplier name')} maxLength={160} disabled={busy}/><button type="button" disabled={busy||!supplierName.trim()} onClick={()=>void addSupplier()}>{t('যোগ করুন','Add')}</button></span>{supplierError&&<small role="alert" className={s.error}>{supplierError}<button type="button" disabled={busy} onClick={()=>void loadSuppliers()}>{t('আবার দেখুন','Retry')}</button></small>}</>:<input name={name} defaultValue={(formGroup??emptyGroup)[name]} required maxLength={200} disabled={busy||!data?.canEdit||groupLocked}/>}</Field>)}<Field label={t('প্রতি ভিসার দাম (৳)','Per visa price (BDT)')}><input name="perVisaPrice" type="text" inputMode="decimal" autoComplete="off" maxLength={40} placeholder={bn?'০.০০':'0.00'} value={groupPriceLocked?formGroup?.extras?.perVisaPrice??'':groupPrice} onChange={e=>{setGroupPrice(e.target.value);setFormError('');}} disabled={busy||!data?.canEdit||groupPriceLocked}/></Field><Field label={t('আসনসংখ্যা','Person count')} required><select name="capacity" value={groupCapacity} onChange={e=>{setGroupCapacity(Number(e.target.value));setGroupZeroCount(0);setFormError('');}} required disabled={busy||!data?.canEdit||groupLocked}>{Array.from({length:24},(_,index)=>index+1).map(count=><option key={count} value={count} disabled={count<Math.max(1,formGroup?.usedSlots??1)}>{count.toLocaleString(bn?'bn-BD':'en-GB')}</option>)}</select></Field><div className={s.zeroVisaField}><Field label={t('ইস্যু হয়নি এমন জিরো ভিসা','Unused zero visa count')}><select name="zeroVisaCount" value={groupZeroCount} disabled={busy||!data?.canEdit||!formGroup} onChange={e=>{setGroupZeroCount(Number(e.target.value));setFormError('');}}>{Array.from({length:groupCapacity+1},(_,count)=><option key={count} value={count}>{count.toLocaleString(bn?'bn-BD':'en-GB')}</option>)}</select></Field><small>{t('ইস্যু হওয়া ভিসা: যাত্রীর বিস্তারিত → জিরো ভিসা।','Issued visa: Passenger details → Zero visa.')}</small></div><div className={s.groupTotal}><Field label={t('মোট মূল্য (৳)','Total price (BDT)')}><input type="text" readOnly value={groupTotal}/></Field></div></div>{formGroup&&<details className={s.history}><summary>{t('গ্রুপের কাগজপত্র','Group documents')}</summary><DocumentsEditor items={formGroup.documents} country={country} bn={bn} passenger={false} busy={busy} canEdit={!!data?.canEdit&&!issuedGroup(formGroup)} onUpload={file=>void upload(file,formGroup!,null,'group',null)}/></details>}{formError&&<p role="alert" className={s.error}>{formError}</p>}</div><footer className={modal.footer}><button type="button" disabled={busy} onClick={close}>{t('বাতিল','Cancel')}</button>{data?.canEdit&&<button type="submit" disabled={busy}>{busy?t('সেভ হচ্ছে…','Saving…'):t('সেভ করুন','Save')}</button>}</footer></form>}
 {view?.kind==='member'&&<form key={view.member?.id??'new-member'} onSubmit={e=>{e.preventDefault();void saveMember(e.currentTarget);}}>
   <div className={modal.body}>
    <p className={s.context}>{view.group.identity} · {view.group.visaNumber} · {view.group.usedSlots}/{view.group.capacity}</p>
    <div className={s.memberGroupContext}><span>{t('প্রসেসিং অফিস','Processing office')}<strong>{view.group.office}</strong></span><span>{t('পেশা','Profession')}<strong>{view.group.profession}</strong></span></div>
    {!view.member&&<>
     <div className={s.memberMode} role="group" aria-label={t('পাসপোর্ট যোগ করার ধরন','Passport entry type')}>
      <button type="button" aria-pressed={memberEntryMode==='registered'} disabled={busy} onClick={()=>chooseMemberMode('registered')}>{t('তালিকায় থাকা পাসপোর্ট','Existing passport')}</button>
      <button type="button" aria-pressed={memberEntryMode==='processing-only'} disabled={busy} onClick={()=>chooseMemberMode('processing-only')}>{t('শুধু প্রসেসিংয়ের পাসপোর্ট','Processing-only passport')}</button>
     </div>
     {memberEntryMode==='registered'?<div className={s.lookup}><Field label={t('পাসপোর্ট নম্বর','Passport number')} required><input value={passportNo} maxLength={32} onChange={e=>{setPassportNo(e.target.value);setLookup(null);}} disabled={busy} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void findPassport();}}}/></Field><button type="button" disabled={busy} onClick={()=>void findPassport()}>{t('খুঁজুন','Find')}</button></div>:<>
      <p className={s.processingNote}>{t('বাইরের অফিসের যাত্রী—শুধু প্রসেসিং কাজের জন্য। নিয়মিত পাসপোর্ট তালিকায় যোগ হবে না।','A passenger from another office, for processing only. This will not add a regular Passport List record.')}</p>
      <div className={s.formGrid}>
       <div className={s.wideField}><Field label={t('যাত্রীর নাম','Passenger name')} required><input name="name" required maxLength={200} autoComplete="off" disabled={busy||!data?.canEdit}/></Field></div>
       <Field label={t('পাসপোর্ট নম্বর','Passport number')} required><input name="passportNo" required minLength={4} maxLength={32} pattern="[A-Za-z0-9]{4,32}" autoCapitalize="characters" autoComplete="off" spellCheck={false} value={passportNo} onChange={e=>setPassportNo(e.target.value.toUpperCase())} disabled={busy||!data?.canEdit}/></Field>
       <Field label={t('প্রেরক অফিসের নাম','Source office name')} required><input name="sourceOffice" required maxLength={200} autoComplete="off" disabled={busy||!data?.canEdit}/><small>{t('যে অফিস থেকে পাসপোর্টটি এসেছে।','The office that supplied this passport.')}</small></Field>
      </div>
     </>}
    </>}
    {(view.member||lookup||memberEntryMode==='processing-only')&&<>
     {(view.member||lookup)&&<div className={modal.identity}><strong>{view.member?.name??lookup?.name}</strong><p className={modal.passport}><span>{t('পাসপোর্ট','Passport')}</span><b>{view.member?.passportNo??lookup?.passportNo}</b></p><p>{t('স্টাফ','Staff')}: {view.member?.staff??lookup?.staff??'—'}</p>{view.member&&<ProcessingIdentity row={view.member} bn={bn}/>}</div>}
     <div className={s.formGrid} key={memberEntryMode}>
      {!view.member&&memberEntryMode==='processing-only'?<>
       <Field label={t('জন্মতারিখ (ঐচ্ছিক)','Date of birth (optional)')}><input name="dateOfBirth" type="date" min="1900-01-01" max={today} disabled={busy}/></Field>
       <Field label={t('পাসপোর্টের মেয়াদ (ঐচ্ছিক)','Passport expiry (optional)')}><input name="passportExpiry" type="date" min="1900-01-01" disabled={busy}/></Field>
       <Field label={t('তাকামুল পেশা (ঐচ্ছিক)','Takamol trade (optional)')}><input name="takamolTrade" maxLength={200} disabled={busy}/></Field>
      </>:<>
       <Field label={t('জন্মতারিখ','Date of birth')}><input value={view.member?.dateOfBirth??lookup?.dateOfBirth??''} readOnly/></Field>
       <Field label={t('তাকামুল পেশা','Takamol trade')}><input value={view.member?.takamolTrade??lookup?.takamolTrade??''} readOnly/></Field>
       <Field label={t('পাসপোর্টের মেয়াদ','Passport expiry')}><input value={view.member?.passportExpiry??lookup?.passportExpiry??''} readOnly/></Field>
      </>}
      <div className={s.medicalDateField}><Field label={t('মেডিকেল তারিখ','Medical date')}><input name="medicalDate" type="date" max={today} value={memberMedicalDate} onChange={e=>setMemberMedicalDate(e.target.value)} disabled={busy}/></Field>{memberMedicalDate&&<div className={s.medicalDatePreview} role="status"><span>{t('মেয়াদ','Validity')}</span><MedicalValidity medicalDate={memberMedicalDate} today={today} bn={bn}/></div>}</div>
      <Field label={t('আবেদন নম্বর','Application number')}><input name="applicationNo" maxLength={100} defaultValue={view.member?.applicationNo??''} disabled={busy}/></Field>
      <Field label={t('নোট','Notes')}><textarea name="notes" maxLength={2000} defaultValue={view.member?.notes??''} disabled={busy}/></Field>
     </div>
    </>}
    {view.member&&<details className={s.history}><summary>{t('যাত্রীর কাগজপত্র','Passenger documents')}</summary><DocumentsEditor items={view.member.documents} country={country} bn={bn} passenger busy={busy} canEdit={!!data?.canEdit} onUpload={(file,label)=>void upload(file,view.group,view.member,'passenger',null,label)}/></details>}
    {formError&&<p role="alert" className={s.error}>{formError}</p>}
   </div>
   <footer className={modal.footer}><button type="button" disabled={busy} onClick={close}>{t('বাতিল','Cancel')}</button><button type="submit" disabled={busy||!data?.canEdit||!view.member&&memberEntryMode==='registered'&&!lookup}>{busy?t('সেভ হচ্ছে…','Saving…'):t('সেভ করুন','Save')}</button></footer>
  </form>}
 {view?.kind==='visa'&&<form onSubmit={e=>{e.preventDefault();if(visaFile)void upload(visaFile,view.group,view.member,'visa',issueDate);}}><div className={modal.body}><div className={modal.identity}><strong>{view.member.name}</strong><p className={modal.passport}><span>{t('পাসপোর্ট','Passport')}</span><b>{view.member.passportNo}</b></p><p>{t('ওকালা আইডি','OKALA ID')}: {view.group.identity}</p><ProcessingIdentity row={view.member} bn={bn}/></div>{country==='Saudi Arabia'&&<div className={s.context}><strong>{view.group.provider}</strong><p>{t('এই ভিসার বিল','Bill for this visa')}: {(()=>{try{const price=normalizeOkalaUnitPrice(view.group.extras?.perVisaPrice);return price===null?t('রেট সেভ হলে যোগ হবে','Added when the rate is saved'):formatOkalaMoney(okalaTotalMinorUnits(price,1,0),bn);}catch{return t('রেট সেভ হলে যোগ হবে','Added when the rate is saved');}})()}</p></div>}<label className={modal.dateField}><span className={modal.fieldTitle}><span aria-hidden="true" className={modal.calendarIcon}>▦</span>{t('ইস্যুর তারিখ','Issue date')} <em className={s.required}>*</em></span><input type="date" max={today} required value={issueDate} disabled={busy} onChange={e=>setIssueDate(e.target.value)}/></label><Field label={t('ভিসা কপি PDF','Visa copy PDF')} required><input type="file" accept=".pdf,application/pdf" required disabled={busy} onChange={e=>{setVisaFile(e.target.files?.[0]??null);setFormError('');}}/><small>{t('PDF · সর্বোচ্চ ১০ MB','PDF · Max 10 MB')}</small></Field>{validOkalaDate(issueDate)&&<p className={s.context}>{t('মেয়াদ শেষ','Expiry')}: {visaExpiry(issueDate)}</p>}{formError&&<p role="alert" className={s.error}>{formError}</p>}</div><footer className={modal.footer}><button type="button" disabled={busy} onClick={close}>{t('বাতিল','Cancel')}</button><button type="submit" disabled={busy||!visaFile||!issueDate}>{busy?t('সেভ হচ্ছে…','Saving…'):t('সেভ করে VISA-তে নিন','Save & move to VISA')}</button></footer></form>}
 {view?.kind==='details'&&<><div className={modal.body}>{detailsContent(view.visa)}</div><footer className={modal.footer}><button type="button" disabled={busy} onClick={close}>{t('বন্ধ করুন','Close')}</button>{country==='Saudi Arabia'&&data?.canEdit&&!view.visa.zeroVisa&&findGroup(view.visa.groupId)?.supplierId&&<button type="button" disabled={busy} onClick={()=>open({kind:'visa-zero',visa:view.visa})}>{t('জিরো ভিসা','Zero visa')}</button>}</footer></>}
 {view?.kind==='visa-zero'&&<form onSubmit={e=>{e.preventDefault();void confirmVisaZero(view.visa,String(new FormData(e.currentTarget).get('note')??'').trim());}}><div className={modal.body}><div className={modal.identity}><strong>{view.visa.name}</strong><p className={modal.passport}><span>{t('পাসপোর্ট','Passport')}</span><b>{view.visa.passportNo}</b></p></div><p className={modal.notice}>{t('এই ভিসা ব্যবহারযোগ্য নয় হিসেবে চিহ্নিত হবে। ভিসার বিল বাদ যাবে; দেওয়া টাকা বদলাবে না।','This visa will be marked unusable. Its bill will be deducted; Paid will not change.')}</p><Field label={t('নোট (ইচ্ছামতো)','Note (optional)')}><textarea name="note" maxLength={1000} disabled={busy}/></Field>{formError&&<p className={s.error} role="alert">{formError}</p>}</div><footer className={modal.footer}><button type="button" disabled={busy} onClick={close}>{t('বাতিল','Cancel')}</button><button type="submit" disabled={busy}>{busy?t('সেভ হচ্ছে…','Saving…'):t('জিরো নিশ্চিত করুন','Confirm zero')}</button></footer></form>}
 {view?.kind==='manpower-details'&&<><div className={modal.body}>{manpowerDetailsContent(view.row)}</div><footer className={modal.footer}><button type="button" disabled={busy} onClick={close}>{t('বন্ধ করুন','Close')}</button>{country==='Saudi Arabia'&&data?.canEdit&&view.row.visa&&!view.row.visa.zeroVisa&&findGroup(view.row.visa.groupId)?.supplierId&&<button type="button" disabled={busy} onClick={()=>{if(view.row.visa)open({kind:'visa-zero',visa:view.row.visa});}}>{t('জিরো ভিসা','Zero visa')}</button>}</footer></>}
 {view?.kind==='manpower-done'&&<form onSubmit={e=>{e.preventDefault();void uploadManpowerEc();}}><div className={modal.body}><div className={modal.identity}><strong>{view.row.name}</strong><p className={modal.passport}><span>{t('পাসপোর্ট','Passport')}</span><b>{view.row.passportNo}</b></p>{view.row.staff&&<p>{t('স্টাফ','Staff')}: {view.row.staff}</p>}<ProcessingIdentity row={view.row} bn={bn}/></div><p className={modal.notice}>{t('EC PDF জমা দিয়ে ম্যানপাওয়ার সম্পন্ন করুন।','Upload the EC PDF to complete Manpower.')}</p>{view.row.ecDocument&&<a className={s.pdfLink} href={manpowerDocumentUrl(view.row.ecDocument.id,country,view.row.source)} target="_blank" rel="noopener noreferrer">{t('বর্তমান EC PDF খুলুন','Open current EC PDF')}</a>}<Field label="EC COPY PDF" required><input type="file" accept=".pdf,application/pdf" required disabled={busy||!data?.canEdit} onChange={e=>{setEcFile(e.target.files?.[0]??null);setFormError('');}}/><small>{t('PDF · সর্বোচ্চ ১০ MB','PDF · Max 10 MB')}</small></Field>{formError&&<p role="alert" className={s.error}>{formError}</p>}</div><footer className={modal.footer}><button type="button" disabled={busy} onClick={close}>{t('বাতিল','Cancel')}</button><button type="submit" disabled={busy||!data?.canEdit||!ecFile}>{busy?t('সেভ হচ্ছে…','Saving…'):t('সেভ করে সম্পন্ন করুন','Save & mark Done')}</button></footer></form>}
 {view?.kind==='archive'&&<><div className={modal.body}><div className={modal.identity}><strong>{view.name}</strong></div>{archiveLocked&&<p className={modal.notice}>{issuedNotice}</p>}<p>{t('সক্রিয় তালিকা থেকে সরাবেন? ইতিহাস থেকে ফিরিয়ে আনা যাবে।','Remove from the active list? It can be restored from history.')}</p>{formError&&<p role="alert" className={s.error}>{formError}</p>}</div><footer className={modal.footer}><button disabled={busy} type="button" onClick={close}>{t('বাতিল','Cancel')}</button><button type="button" disabled={busy||archiveLocked} className={s.danger} onClick={()=>void command(`${view.entity}_archive`,{id:view.id,revision:view.revision})}>{t('সরান','Archive')}</button></footer></>}
 </dialog>
 </>;
}
