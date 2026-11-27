'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {workflowHref} from '@/lib/master-dashboard/alislah-workflow-navigation';
import {Download, FileText, Plus, Printer, RefreshCw, Settings} from 'lucide-react';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import {evidenceHref, paymentSlipHref, saveWithDocument} from '@/lib/alislah-ksa-work/payment-slip';
import {readKsaWork, useKsaCommand, type KsaPassenger, type KsaSnapshot} from '@/lib/alislah-ksa-work/client';
import MasterRepresentativeForm, {type RepresentativeInput} from './MasterRepresentativeForm';
import MasterLedgerDialog from './MasterLedgerDialog';
import MasterKsaPaymentForm from './MasterKsaPaymentForm';
import MasterPassengerDetail, {type DetailMode} from './MasterPassengerDetail';
import css from './master-work-ledger.module.css';

type Translate = (en:string,bn:string)=>string;
type View = 'progress' | 'bills';
type Editor = 'newRepresentative' | 'rates' | null;
type Overlay = 'report' | 'payment' | 'iqamaRecords' | 'passenger' | null;
const isWorking = (p:KsaPassenger) => p.working && !p.left;
const matches = (p:KsaPassenger, filter:string) => {
  switch(filter){
    case 'awaiting':return !p.received && !p.left;
    case 'received':return p.received;
    case 'working':return isWorking(p);
    case 'iqamaPending':return !p.iqamaIssued && !p.left;
    case 'kafalaPending':return !p.completed && !p.left;
    case 'completed':return p.completed;
    case 'left':return p.left;
    default:return true;
  }
};

function statusName(key:string,t:Translate) {
  const labels:Record<string,[string,string]>={
    all:['All statuses','সকল অবস্থা'],awaiting:['Awaiting arrival','রিসিভ বাকি'],received:['Received','রিসিভ হয়েছে'],
    working:['In work now','এখন কাজে আছেন'],iqamaPending:['Iqama pending','ইকামা বাকি'],kafalaPending:['Kafala pending','কাফালা বাকি'],
    completed:['Kafala complete','কাফালা সম্পন্ন'],left:['Left independently','নিজ দায়িত্বে চলে গেছেন'],
    assign:['Flight assignment','ফ্লাইটের দায়িত্ব'],receive:['Received','রিসিভ হয়েছে'],work:['Placed in work','কাজে দেওয়া হয়েছে'],
    kafala:['Kafala confirmed','কাফালা নিশ্চিত'],iqama:['Iqama saved','ইকামা সংরক্ষিত'],leave:['Left independently','নিজ দায়িত্বে চলে গেছেন'],
    assistance:['Passenger assistance','যাত্রীকে সহায়তা'],
  };
  return labels[key] ? t(...labels[key]) : key;
}

function Status({done,yes,no}:{done:boolean;yes:string;no:string}){
  return <span className={done?css.good:css.waiting}>{done?yes:no}</span>;
}

export default function MasterWorkLedger({inWorkflow = false}: {inWorkflow?: boolean} = {}){
  const {language}=useMasterLanguage();
  const t:Translate=(en,bn)=>language==='en'?en:bn;
  const locale=language==='en'?'en-US':'bn-BD';
  const amount=(value:number)=>Number(value).toLocaleString(locale,{maximumFractionDigits:2});
  const cash=(value:number)=>amount(value)+' '+t('BDT','টাকা');
  const params=useSearchParams(),requested=params.get('rep'),requestedSupplier=params.get('supplier');
  const [selection,setSelection]=useState({requested, name:requested??''});
  const choice=selection.requested===requested ? selection.name : requested??'';
  const [snapshot,setSnapshot]=useState<KsaSnapshot|null>(null);
  const [readError,setReadError]=useState('');
  const [feedback,setFeedback]=useState('');
  const [problem,setProblem]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [editor,setEditor]=useState<Editor>(null);
  const [overlay,setOverlay]=useState<Overlay>(null);
  const [paymentBusy,setPaymentBusy]=useState(false);
  const [fromRecords,setFromRecords]=useState(false);
  const [view,setView]=useState<View>('progress');
  const [detailKey,setDetailKey]=useState<string|null>(null);
  const [detailMode,setDetailMode]=useState<DetailMode>('details');
  const [search,setSearch]=useState('');
  const [office,setOffice]=useState('');
  const [filter,setFilter]=useState('all');
  const [exporting,setExporting]=useState(false);
  const ledgerHeading=useRef<HTMLHeadingElement>(null);
  const generation=useRef(0);
  const mutation=useRef(false);
  const report=useRef<HTMLDivElement>(null);
  const command=useKsaCommand();
  const loadLedger=useCallback(()=>{
    const id=++generation.current;
    return readKsaWork().then(data=>{
      if(id===generation.current){setSnapshot(data);setReadError('');}
    },cause=>{
      if(id===generation.current)setReadError(cause instanceof Error?cause.message:'Ledger unavailable.');
    }).finally(()=>{if(id===generation.current)setLoading(false);});
  },[]);
  const refresh=useCallback(()=>{
    setLoading(true);
    return loadLedger();
  },[loadLedger]);
  const invalidateLedger=useCallback(()=>{generation.current++;},[]);
  useEffect(()=>{
    void loadLedger();
    window.addEventListener('focus',refresh);
    return()=>{invalidateLedger();window.removeEventListener('focus',refresh);};
  },[loadLedger,refresh,invalidateLedger]);
  const representatives=snapshot?.representatives??[];
  const rep=choice?representatives.find(r=>r.name.toUpperCase()===choice.toUpperCase()):representatives[0];
  const passengers=snapshot?.passengers.filter(p=>p.representative===rep?.name)??[];
  const payments=snapshot?.payments.filter(p=>p.representative===rep?.name)??[];
  const offices=[...new Set(passengers.map(p=>p.office).filter((v):v is string=>Boolean(v)))].sort();
  const term=search.trim().toLowerCase();
  const visible=passengers.filter(p=>(!term||[p.name,p.passportNo,p.iqama,p.staff,p.office].some(v=>v?.toLowerCase().includes(term)))&&(!office||p.office===office)&&matches(p,filter));
  const detail=passengers.find(p=>p.key===detailKey);
  const blocked=Boolean(readError)||loading||busy;
  function rememberRepresentative(name:string) {
    setSelection({requested,name});
    if (inWorkflow) window.history.replaceState(null, '', workflowHref('work', name, requestedSupplier));
  }
  function selectRepresentative(name:string){rememberRepresentative(name);setEditor(null);setOverlay(null);setDetailKey(null);setOffice('');setSearch('');setFilter('all');setFeedback('');setProblem('');}
  function openOverlay(next:Overlay){setOverlay(next);setEditor(null);setProblem('');setFromRecords(false);}
  function showDetail(p:KsaPassenger,mode:DetailMode){setFromRecords(overlay==='iqamaRecords');setDetailMode(mode);setDetailKey(p.key);setOverlay('passenger');setProblem('');}
  function closeOverlay(){setOverlay(null);setDetailKey(null);setFromRecords(false);}

  async function perform(write:()=>Promise<void>){
    if(mutation.current||readError||loading)throw Error(t('Refresh the ledger before saving.','সংরক্ষণের আগে রিফ্রেশ করুন।'));
    mutation.current=true;setBusy(true);setProblem('');setFeedback('');
    try{await write();setFeedback(t('Saved.','সংরক্ষিত হয়েছে।'));await refresh();}
    finally{mutation.current=false;setBusy(false);}
  }
  const submit=(action:string,input:Record<string,unknown>)=>perform(()=>command(action,input));
  function rowAction(key:string,p:KsaPassenger){void submit(key,{key:p.key,revision:p.revision}).catch(e=>setProblem(e instanceof Error?e.message:'Save failed.'));}
  async function saveRepresentative(input:RepresentativeInput){
    if(editor==='rates'&&rep) await submit('rep_rates',{...input,revision:rep.revision});
    else await submit('rep_add',input);
    rememberRepresentative(input.name);setEditor(null);
  }
  function printReport(){
    if(!report.current)return;
    const win=window.open('','_blank','width=1100,height=780');
    if(!win){setProblem(t('Allow the print window to open.','প্রিন্ট উইন্ডো খুলতে দিন।'));return;}
    win.opener=null;
    win.document.title=t('KSA Work Expense','সৌদি কাজের হিসাব');
    win.document.body.appendChild(win.document.importNode(report.current,true));
    win.focus();win.print();
  }
  async function downloadReport(){
    if(!report.current||!rep||exporting)return;
    setExporting(true);setProblem('');
    try {
      const {toPng}=await import('html-to-image');
      const url=await toPng(report.current,{backgroundColor:'#fff',pixelRatio:1.5});
      const link=document.createElement('a');link.download='KSA-'+rep.name.replace(/[^\p{Letter}\p{Number}-]/gu,'_')+'.png';link.href=url;link.click();
    } catch {setProblem(t('PNG could not be created. Use Print to save a PDF.','PNG তৈরি হয়নি। প্রিন্ট থেকে PDF সংরক্ষণ করুন।'));}
    finally{setExporting(false);}
  }
  function billTable(rows:KsaPassenger[],print=false){
    const style=print?{borderCollapse:'collapse' as const,width:'100%',textAlign:'left' as const}:undefined;
    return <table className={css.table} style={style} cellPadding={print?5:undefined} border={print?1:undefined}>
      <thead><tr><th>{t('Passenger','যাত্রী')}</th><th>{t('Passport','পাসপোর্ট')}</th><th>{t('Work bill','কাজের বিল')}</th><th>{t('Kafala bill','কাফালার বিল')}</th><th>{t('Total (BDT)','মোট (টাকা)')}</th></tr></thead>
      <tbody>{rows.map(p=><tr key={p.key}><td>{p.name}</td><td>{p.passportNo}</td><td>{amount(p.workCost)}</td><td>{amount(p.kafalaCost)}</td><td>{amount(p.totalBill)}</td></tr>)}</tbody></table>;
  }
  function paymentHistory(){return !payments.length?<p>{t('No payment recorded.','এখনও পেমেন্ট নেই।')}</p>:<div className={css.tableWrap}><table className={css.table}><thead><tr>{[t('Date','তারিখ'),t('Amount','অঙ্ক'),t('Method','মাধ্যম'),t('Note','নোট'),t('Slip','স্লিপ')].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{payments.map((p,i)=><tr key={i}><td>{p.date}</td><td>{cash(p.amount)}</td><td>{p.method||'—'}</td><td>{p.note||'—'}</td><td>{p.slipPath?<a target="_blank" rel="noopener noreferrer" href={paymentSlipHref(p.slipPath)}>{t('View slip','স্লিপ দেখুন')}</a>:'—'}</td></tr>)}</tbody></table></div>;}
  return <div className={css.ledger}>
    <div className={css.heading}><h2 ref={ledgerHeading} tabIndex={-1}>{t('KSA Work Expense Ledger','সৌদির কাজের খরচের হিসাব')}</h2>
      <div className={css.actions}><button className={css.button} disabled={loading||busy} onClick={()=>void refresh()}><RefreshCw size={16}/>{t('Refresh','রিফ্রেশ')}</button>
      <Link className={css.button} href={inWorkflow ? workflowHref('workflow', rep?.name, requestedSupplier) + '#flight-ticket' : '/admin/companies/alislah/workflow'}>{t('Flight / Ticket','ফ্লাইট / টিকিট')}</Link>
      <button className={css.button} disabled={blocked} onClick={()=>{setEditor(editor==='newRepresentative'?null:'newRepresentative');setDetailKey(null);}}><Plus size={16}/>{t('Representative','প্রতিনিধি')}</button>
      {rep&&<button className={css.button} disabled={blocked} onClick={()=>{setEditor(editor==='rates'?null:'rates');setDetailKey(null);}}><Settings size={16}/>{t('Rates','রেট')}</button>}</div>
    </div>
    {loading&&!snapshot&&<p role="status">{t('Loading ledger…','হিসাব লোড হচ্ছে…')}</p>}
    {readError&&<p role="alert" className={css.error}>{readError}</p>}
    {problem&&overlay!=='report'&&<p role="alert" className={css.error}>{problem}</p>}
    {feedback&&<p role="status">{feedback}</p>}
    {!!representatives.length&&<div className={css.switches} role="group" aria-label={t('Representatives','প্রতিনিধি')}>{representatives.map(r=><button key={r.name} type="button" className={css.rep} aria-pressed={r.name===rep?.name} onClick={()=>selectRepresentative(r.name)}><strong>{r.name} · {amount(r.total)}</strong><span>{t('Work','কাজ')} {amount(r.workRate)} · {t('Kafala','কাফালা')} {amount(r.kafalaRate)}</span></button>)}</div>}
    {(editor==='rates'&&rep||editor==='newRepresentative')&&<MasterRepresentativeForm key={editor+String(rep?.name)+String(rep?.revision)} existing={editor==='rates'} initial={editor==='rates'&&rep?{name:rep.name,workRate:rep.workRate,kafalaRate:rep.kafalaRate,whatsapp:rep.whatsapp,whatsappConsent:rep.whatsappConsent}:undefined} onSave={saveRepresentative} onCancel={()=>setEditor(null)}/>}
    {snapshot&&!rep&&<p role="status">{representatives.length?
      t('The requested representative is unavailable. Select a representative to open their ledger.','নির্বাচিত প্রতিনিধি পাওয়া যায়নি। হিসাব দেখতে তালিকা থেকে প্রতিনিধি বেছে নিন।'):
      t('Add your first Saudi representative.','প্রথম সৌদি প্রতিনিধি যোগ করুন।')}</p>}
    {snapshot&&rep&&<>
      <div className={css.panel}>
        <h3>{t('Ticket and arrival notices','টিকিট ও আগমনের বার্তা')} · {rep.name}</h3>
        {rep.whatsapp&&rep.whatsappConsent ? <p>{rep.whatsapp} · {t('Consent recorded','সম্মতি সংরক্ষিত')}{rep.whatsappConsentAt && <> · {new Intl.DateTimeFormat(locale,{timeZone:'Asia/Dhaka',dateStyle:'medium'}).format(new Date(rep.whatsappConsentAt))}</>}</p>
          : <p>{t('Contact setup pending. Add the verified WhatsApp number and consent in Rates.','যোগাযোগ সেটআপ বাকি। রেটের ফর্মে যাচাই করা WhatsApp নম্বর ও সম্মতি দিন।')}</p>}
      </div>
      <div className={css.stats}>{[
        [t('Assigned','অ্যাসাইন হয়েছে'),amount(rep.total)], [t('In work now','এখন কাজে আছেন'),amount(passengers.filter(isWorking).length)], [t('Kafala complete','কাফালা সম্পন্ন'),amount(rep.kafalaCount)],
        [t('Total bill','মোট বিল'),cash(rep.bill)], [t('Total paid','মোট পেমেন্ট'),cash(rep.paid)], [t('Net due','বকেয়া'),cash(rep.due)]
      ].map(([label,value])=><div className={css.stat} key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
      <div className={css.heading}><div className={css.actions} role="group" aria-label={t('View','তালিকা')}>
        <button className={css.tab} aria-pressed={view==='progress'} onClick={()=>setView('progress')}>{t('Passenger progress','যাত্রীর অগ্রগতি')}</button>
        <button className={css.tab} aria-pressed={view==='bills'} onClick={()=>setView('bills')}>{t('Bills & payments','বিল ও পেমেন্ট')}</button>
      </div><div className={css.actions}>
        <button className={css.button} aria-haspopup="dialog" onClick={()=>openOverlay('iqamaRecords')}>{t('Iqama records','ইকামা রেকর্ড')}</button>
        <button className={css.button} aria-haspopup="dialog" onClick={()=>openOverlay('report')}><FileText size={15}/>{t('Report','রিপোর্ট')}</button>
        <button className={css.primary} disabled={blocked||rep.due<=0} aria-haspopup="dialog" onClick={()=>openOverlay('payment')}>{t('Pay','পেমেন্ট')} · {rep.name}</button>
      </div></div>
      <div className={css.toolbar}><label>{t('Search passengers','যাত্রী খুঁজুন')}<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder={t('Name, passport or Iqama','নাম, পাসপোর্ট বা ইকামা')}/></label>
        <label>{t('Office','অফিস')}<select value={office} onChange={e=>setOffice(e.target.value)}><option value="">{t('All offices','সকল অফিস')}</option>{offices.map(o=><option key={o}>{o}</option>)}</select></label>
        <label>{t('Status','অবস্থা')}<select value={filter} onChange={e=>setFilter(e.target.value)}>{['all','awaiting','received','working','iqamaPending','kafalaPending','completed','left'].map(k=><option key={k} value={k}>{statusName(k,t)}</option>)}</select></label>
      </div>
      <section className={css.panel}><h3>{view==='progress'?t('Passenger progress','যাত্রীর অগ্রগতি'):t('Passenger bills','যাত্রীর বিল')} · {rep.name} ({amount(visible.length)})</h3>
      {!visible.length?<p>{t('No passengers match this selection.','এই নির্বাচনে কোনো যাত্রী নেই।')}</p>:<div className={css.tableWrap}>{view==='bills'?billTable(visible):<table className={css.table}>
        <thead><tr>{[t('Passenger / passport','যাত্রী / পাসপোর্ট'),t('Staff / office','স্টাফ / অফিস'),t('Airport receipt','বিমানবন্দরে রিসিভ'),t('Work now','বর্তমান কাজ'),t('Iqama','ইকামা'),t('Kafala','কাফালা'),t('Next step','করণীয়')].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{visible.map(p=><tr key={p.key}><td><strong>{p.name}</strong><small>{p.passportNo}</small></td><td>{p.staff||'—'}<small>{p.office||'—'}</small></td>
          <td><Status done={p.received} yes={t('Received','রিসিভ হয়েছে')} no={t('Awaiting arrival','রিসিভ বাকি')}/></td>
          <td><Status done={isWorking(p)} yes={t('In work','কাজে আছেন')} no={p.left?t('Left independently','নিজ দায়িত্বে'):t('Pending','কাজ বাকি')}/></td>
          <td><Status done={p.iqamaIssued} yes={t('Issued','হয়েছে')} no={p.iqama?t('Check number','নম্বর যাচাই করুন'):t('Pending','বাকি')}/>{p.iqama&&<small>{p.iqama}</small>}</td>
          <td><Status done={p.completed} yes={t('Complete','সম্পন্ন')} no={p.left?t('Closed','বন্ধ'):t('Pending','বাকি')}/>{p.legacyKafalaUnbilled&&<small>{t('Previously confirmed · no historical Kafala bill','আগেই নিশ্চিত · পুরোনো কাফালার বিল নেই')}</small>}</td>
          <td><div className={css.actions}>
          {!p.received&&!p.left&&<button className={css.button} disabled={blocked} onClick={()=>rowAction('receive',p)}>{t('Mark received','রিসিভ নিশ্চিত')}</button>}
          {p.received&&!p.working&&!p.left&&<button className={css.button} disabled={blocked} onClick={()=>rowAction('work',p)}>{t('Place in work','কাজে দেওয়া হয়েছে')}</button>}
          {p.iqamaIssued&&!p.left&&!p.completed&&<button className={css.button} aria-haspopup="dialog" disabled={blocked} onClick={()=>showDetail(p,'kafala')}>{t('Confirm Kafala','কাফালা নিশ্চিত')}</button>}
          {!p.iqamaIssued&&<button className={css.button} aria-haspopup="dialog" disabled={blocked} onClick={()=>showDetail(p,'iqama')}>{t('Record Iqama','ইকামা যুক্ত করুন')}</button>}
          <button className={css.button} aria-haspopup="dialog" onClick={()=>showDetail(p,'details')}>{t('Details','বিস্তারিত')}</button>
          </div></td></tr>)}</tbody></table>}</div>}
      </section>
      {overlay && (overlay!=='passenger'||detail) && <MasterLedgerDialog title={overlay==='report'?t('Report','রিপোর্ট'):overlay==='payment'?t('Pay','পেমেন্ট'):
        overlay==='iqamaRecords'?t('Iqama records','ইকামা রেকর্ড'):detailMode==='iqama'?t('Record Iqama','ইকামা যুক্ত করুন'):detailMode==='kafala'?t('Confirm Kafala','কাফালা নিশ্চিত'):t('Passenger details','যাত্রীর বিস্তারিত')}
        fallbackFocus={ledgerHeading} closeLabel={t('Close','বন্ধ করুন')} busy={busy||paymentBusy||exporting} wide={overlay==='report'||overlay==='iqamaRecords'} onClose={closeOverlay}>
        {readError&&<p className={css.error} role="alert">{readError}</p>}
        {overlay==='payment'&&<MasterKsaPaymentForm key={rep.name} rep={rep} onBusyChange={setPaymentBusy} onCancel={closeOverlay} onSaved={()=>{
          closeOverlay();setView('bills');setFeedback(t('Payment recorded.','পেমেন্ট সংরক্ষিত হয়েছে।'));void refresh();
        }}/>}
        {overlay==='report'&&<>
          <h3>{rep.name}</h3>
          <div className={css.stats}>{[[t('Total bill','মোট বিল'),rep.bill],[t('Paid','পেমেন্ট'),rep.paid],[t('Due','বকেয়া'),rep.due]].map(([label,value])=><div key={label} className={css.stat}><small>{label}</small><strong>{cash(Number(value))}</strong></div>)}</div>
          <h3>{t('Passenger bills','যাত্রীর বিল')}</h3><div className={css.tableWrap}>{billTable(passengers)}</div>
          <h3>{t('Payment history','পেমেন্টের ইতিহাস')}</h3>{paymentHistory()}
          {problem&&<p role="alert" className={css.error}>{problem}</p>}
          <div className={css.modalActions}><button className={css.button} disabled={loading||exporting} onClick={()=>void downloadReport()}><Download size={15}/>{exporting?t('Preparing PNG…','PNG তৈরি হচ্ছে…'):'PNG'}</button>
            <button className={css.primary} disabled={loading} onClick={printReport}><Printer size={15}/>{t('Print','প্রিন্ট')}</button></div>
        </>}
        {overlay==='iqamaRecords'&&<><h3>{rep.name}</h3>{!passengers.length?<p>{t('No assigned passengers.','কোনো যাত্রী অ্যাসাইন করা হয়নি।')}</p>:
          <ul className={css.recordsList}>{passengers.map(p=><li key={p.key}>
            <div><strong>{p.name}</strong><small>{p.passportNo}</small></div>
            <div><Status done={p.iqamaIssued} yes={t('Issued','হয়েছে')} no={t('Pending','বাকি')}/>{p.iqama&&<small>{p.iqama}</small>}
              {snapshot.evidence.filter(doc=>doc.key===p.key&&doc.kind==='iqama').map(doc=><a key={doc.id} target="_blank" rel="noopener noreferrer" href={evidenceHref('iqama',doc.path)}>{doc.name}</a>)}
            </div><button type="button" className={css.button} disabled={blocked} onClick={()=>showDetail(p,'iqama')}>{p.iqamaIssued?t('Update Iqama','ইকামা আপডেট'):t('Record Iqama','ইকামা যুক্ত করুন')}</button></li>)}</ul>}</>}
        {overlay==='passenger'&&detail&&<>
          {fromRecords&&<button type="button" className={css.back} disabled={blocked} onClick={()=>setOverlay('iqamaRecords')}>{t('Back to Iqama records','ইকামা রেকর্ডে ফিরুন')}</button>}
          <MasterPassengerDetail key={detail.key} mode={detailMode} onModeChange={setDetailMode} p={detail} snapshot={snapshot} t={t} cash={cash}
            busy={blocked} submit={submit} actionName={action=>statusName(action,t)} submitFile={(kind,requestId,file,input)=>perform(()=>saveWithDocument(kind,requestId,file,input))}/>
        </>}
      </MasterLedgerDialog>}
      {view==='bills'&&<section className={css.panel}><h3>{t('Payment history','পেমেন্টের ইতিহাস')} · {rep.name}</h3>
        {paymentHistory()}
      </section>}
      <div aria-hidden="true" style={{position:'fixed',left:-16000,top:0,pointerEvents:'none'}}><div ref={report} style={{width:980,background:'white',color:'#17233e',fontFamily:'system-ui,sans-serif',padding:25}}>
        <h2>AL ISLAH · {t('KSA work statement','সৌদি কাজের হিসাব')}</h2><p>{rep.name}</p>
        {billTable(passengers,true)}<p>{t('Total bill','মোট বিল')} {cash(rep.bill)} · {t('Paid','পেমেন্ট')} {cash(rep.paid)} · {t('Due','বকেয়া')} {cash(rep.due)}</p>
        <h3>{t('Payments','পেমেন্ট')}</h3>{payments.map((p,i)=><div key={i}>{p.date} · {cash(p.amount)} · {p.method} · {p.note}</div>)}
      </div></div>
    </>}
  </div>;
}
