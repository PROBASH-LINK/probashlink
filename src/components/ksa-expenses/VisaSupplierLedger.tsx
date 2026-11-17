'use client';

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {workflowHref} from '@/lib/master-dashboard/alislah-workflow-navigation';
import {ArrowDownLeft,ArrowUpRight,CheckCircle2,FileText,Plus,RefreshCw,Wallet} from 'lucide-react';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import MasterLedgerDialog from './MasterLedgerDialog';
import {ledgerToday,parseSupplierMoney,readVisaSuppliers,supplierTotals,useVisaSupplierCommand,visaSupplierError,VISA_SUPPLIERS_UPDATED,type VisaSupplierEntry,type VisaSupplierSnapshot,type VisaSupplierAction} from '@/lib/visa-suppliers/client';
import css from './visa-supplier-ledger.module.css';

type Filter='all'|'bill'|'payment'|'zero_credit';
type Modal={kind:'supplier'|'payment'}|{kind:'detail'|'zero';entryId:string}|null;
export default function VisaSupplierLedger({inWorkflow=false}:{inWorkflow?:boolean}={}){
  const {language}=useMasterLanguage(),bn=language==='bn';
  const t=(en:string,bengali:string)=>bn?bengali:en;
  const params=useSearchParams(),requested=params.get('supplier'),requestedRep=params.get('rep');
  const [selection,setSelection]=useState({requested,id:requested??''});
  const selected=selection.requested===requested?selection.id:requested??'';
  const [snapshot,setSnapshot]=useState<VisaSupplierSnapshot|null>(null);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [readError,setReadError]=useState<unknown>(null),[error,setError]=useState<unknown>(null),[saved,setSaved]=useState(false);
  const [filter,setFilter]=useState<Filter>('all'),[search,setSearch]=useState(''),[modal,setModal]=useState<Modal>(null);
  const [amount,setAmount]=useState('');
  const generation=useRef(0),mutation=useRef(false),heading=useRef<HTMLHeadingElement>(null);
  const command=useVisaSupplierCommand();
  const load=useCallback(()=>{
    const current=++generation.current;
    return readVisaSuppliers().then(data=>{if(current===generation.current){setSnapshot(data);setReadError(null);}},cause=>{if(current===generation.current)setReadError(cause);}).finally(()=>{if(current===generation.current)setLoading(false);});
  },[setSnapshot,setReadError,setLoading]);
  const refresh=useCallback(()=>{setLoading(true);return load();},[load,setLoading]);
  const invalidate=useCallback(()=>{generation.current++;},[]);
  useEffect(()=>{void load();const onRefresh=()=>{if(!mutation.current)void refresh();};window.addEventListener('focus',onRefresh);window.addEventListener(VISA_SUPPLIERS_UPDATED,onRefresh);return()=>{invalidate();window.removeEventListener('focus',onRefresh);window.removeEventListener(VISA_SUPPLIERS_UPDATED,onRefresh);};},[load,refresh,invalidate]);
  const suppliers=snapshot?.suppliers??[];
  const supplier=suppliers.find(item=>item.id===selected)||suppliers.find(item=>item.id===requested||item.name.toLowerCase()===requested?.toLowerCase())||suppliers[0];
  const own=(snapshot?.entries??[]).filter(entry=>entry.supplierId===supplier?.id);
  const totals=supplierTotals(snapshot?.entries??[],supplier?.id??'');
  const credited=new Set(own.filter(entry=>entry.type==='zero_credit').map(entry=>entry.originalBillId));
  const term=search.trim().toLocaleLowerCase();
  const visible=own.filter(entry=>(filter==='all'||entry.type===filter)&&(!term||[entry.name,entry.passportNo,entry.note].some(value=>value?.toLocaleLowerCase().includes(term))));
  const activeEntry=modal&&'entryId'in modal?own.find(entry=>entry.id===modal.entryId):undefined;
  const pending=(snapshot?.pendingRates??[]).filter(item=>item.supplierId===supplier?.id);
  const issuedCount=totals.issued+pending.reduce((sum,item)=>sum+item.issuedCount,0);
  const blocked=loading||busy||Boolean(readError);
  const money=(minor:number)=>new Intl.NumberFormat(bn?'bn-BD':'en-BD',{maximumFractionDigits:2}).format(minor/100);
  const count=(value:number)=>new Intl.NumberFormat(bn?'bn-BD':'en-BD').format(value);
  const date=(value:string)=>new Intl.DateTimeFormat(bn?'bn-BD':'en-GB',{dateStyle:'medium',timeZone:'Asia/Dhaka'}).format(new Date(value+'T00:00:00Z'));
  const label=(kind:VisaSupplierEntry['type'])=>kind==='bill'?t('Visa bill','ভিসার বিল'):kind==='payment'?t('Payment','পেমেন্ট'):t('Zero adjustment','জিরো সমন্বয়');
  const method=(value:string|null)=>({bank:t('Bank transfer','ব্যাংক ট্রান্সফার'),cash:t('Cash','নগদ'),mobile:t('Mobile banking','মোবাইল ব্যাংকিং'),other:t('Other','অন্যান্য')}[value??'']??value??'—');
  function selectSupplier(id:string){
    setSelection({requested,id});
    if(inWorkflow)window.history.replaceState(null,'',workflowHref('visa',requestedRep,id));
  }
  function open(next:Modal){setModal(next);setError(null);setSaved(false);setAmount('');}
  function close(){if(!mutation.current){setModal(null);setError(null);}}
  async function save(action:VisaSupplierAction,data:Record<string,unknown>){
    if(mutation.current||blocked)return;
    mutation.current=true;generation.current++;setBusy(true);setError(null);setSaved(false);
    try{
      const next=await command(action,data);setSnapshot(next);setReadError(null);
      if(action==='supplier_add'){const match=next.suppliers.find(item=>item.name.toLocaleLowerCase()===String(data.name).trim().toLocaleLowerCase());if(match)selectSupplier(match.id);}
      setModal(null);setSaved(true);
    }catch(cause){setError(cause);}finally{mutation.current=false;setBusy(false);}
  }
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!modal)return;const form=new FormData(event.currentTarget);
    if(modal.kind==='supplier'){void save('supplier_add',{name:String(form.get('name')??'').trim()});return;}
    if(modal.kind==='payment'&&supplier){const amountMinor=parseSupplierMoney(amount);if(amountMinor===null||amountMinor<=0){setError(Error('amount'));return;}void save('payment_add',{supplierId:supplier.id,amountMinor,date:String(form.get('date')),method:String(form.get('method')),note:String(form.get('note')??'').trim()});return;}
    if(modal.kind==='zero'&&activeEntry?.issuanceId)void save('issued_zero',{issuanceId:activeEntry.issuanceId,note:String(form.get('note')??'').trim()});
  }
  const modalTitle=modal?.kind==='supplier'?t('New visa supplier','নতুন ভিসা সরবরাহকারী'):modal?.kind==='payment'?t('Record payment','পেমেন্ট লিখুন'):modal?.kind==='zero'?t('Confirm zero visa','জিরো ভিসা নিশ্চিত করুন'):t('Entry details','এন্ট্রির বিস্তারিত');
  const paymentMinor=parseSupplierMoney(amount)??0,afterPayment=totals.balance-paymentMinor;
  return <div className={css.ledger}>
    <header className={css.heading}><div><p>{t('ACCOUNTS / KSA','হিসাব / সৌদি আরব')}</p><h2 ref={heading} tabIndex={-1}>{t('Visa Expense Ledger','ভিসা খরচের খাতা')}</h2></div><div className={css.actions}>
      <button type="button" disabled={loading||busy} onClick={()=>void refresh()} aria-label={t('Refresh ledger','হিসাব রিফ্রেশ')}><RefreshCw size={16}/></button>
      <Link href={workflowHref('workflow',requestedRep,inWorkflow?supplier?.id:null)}>{t('Workflow','ওয়ার্কফ্লো')}</Link>
      <button type="button" disabled={blocked} onClick={()=>open({kind:'supplier'})}><Plus size={16}/>{t('Supplier','সরবরাহকারী')}</button>
      <button type="button" className={css.primary} disabled={blocked||!supplier} onClick={()=>open({kind:'payment'})}><Wallet size={16}/>{t('Record payment','পেমেন্ট লিখুন')}</button>
    </div></header>
    {loading&&!snapshot&&<p role="status" className={css.empty}>{t('Loading accounts…','হিসাব লোড হচ্ছে…')}</p>}
    {readError!==null&&<p role="alert" className={css.error}>{visaSupplierError(readError,bn)}</p>}
    {saved&&<p role="status" className={css.saved}><CheckCircle2 size={16}/>{t('Saved.','সংরক্ষিত হয়েছে।')}</p>}
    {!!suppliers.length&&<div className={css.suppliers} role="group" aria-label={t('Visa suppliers','ভিসা সরবরাহকারী')}>{suppliers.map(item=><button type="button" key={item.id} aria-pressed={supplier?.id===item.id} disabled={busy} onClick={()=>{selectSupplier(item.id);setFilter('all');setSearch('');setSaved(false);setError(null);}}><strong>{item.name}</strong><small>{t('Visa supplier','ভিসা সরবরাহকারী')}</small></button>)}</div>}
    {snapshot&&!suppliers.length&&<p className={css.empty}>{t('Add your first visa supplier.','প্রথম ভিসা সরবরাহকারী যোগ করুন।')}</p>}
    {supplier&&<>
      <div className={css.stats}>
        <article><span>{t('Net bill','নিট বিল')}<ArrowUpRight size={18}/></span><strong>{money(totals.net)} <small>{t('BDT','টাকা')}</small></strong><p>{count(issuedCount)} {t('active issued visas','সক্রিয় ইস্যু ভিসা')}</p></article>
        <article><span>{t('Paid','দেওয়া টাকা')}<ArrowDownLeft size={18}/></span><strong>{money(totals.paid)} <small>{t('BDT','টাকা')}</small></strong><p>{count(own.filter(entry=>entry.type==='payment').length)} {t('payments','পেমেন্ট')}</p></article>
        <article className={totals.balance<0?css.advance:css.due}><span>{totals.balance<0?t('Advance','অগ্রিম'):t('Due','বকেয়া')}<Wallet size={18}/></span><strong>{money(Math.abs(totals.balance))} <small>{t('BDT','টাকা')}</small></strong><p>{totals.balance<0?t('Available with supplier','সরবরাহকারীর কাছে জমা'):totals.balance===0?t('Account settled','হিসাব মিটেছে'):t('Balance to pay','পরিশোধ বাকি')}</p></article>
      </div>
      <p className={css.note}><CheckCircle2 size={15}/>{t('Visa account · Work and Kafala accounts are separate.','ভিসার খাতা · কাজ ও কাফালার হিসাব আলাদা।')}</p>
      {!!pending.length&&<p className={css.pending}>{t('OKALA rate needed','ওকালার রেট বাকি')}: {pending.map(item=>item.identity).join(', ')} <Link href={workflowHref('workflow',requestedRep,inWorkflow?supplier?.id:null)}>{t('Open Workflow','ওয়ার্কফ্লো খুলুন')} →</Link></p>}
      <section className={css.records} aria-labelledby="visa-supplier-records"><div className={css.recordHeading}><h3 id="visa-supplier-records">{t('Bills & payments','বিল ও পেমেন্ট')}</h3><label className={css.search}><span className={css.srOnly}>{t('Search entries','এন্ট্রি খুঁজুন')}</span><input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder={t('Name or passport','নাম বা পাসপোর্ট')}/></label></div>
        <div className={css.filters} role="group" aria-label={t('Entry type','এন্ট্রির ধরন')}>{(['all','bill','payment','zero_credit'] as Filter[]).map(value=><button type="button" key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value==='all'?t('All','সব'):value==='bill'?t('Bills','বিল'):value==='payment'?t('Payments','পেমেন্ট'):t('Adjustments','সমন্বয়')}</button>)}</div>
        {!visible.length?<div className={css.empty}><FileText size={28}/><strong>{own.length?t('No matching entries','কোনো মিল পাওয়া যায়নি'):t('No entries yet','এখনও কোনো এন্ট্রি নেই')}</strong><span>{t('Confirmed visa bills and payments appear here.','নিশ্চিত ভিসার বিল ও পেমেন্ট এখানে দেখা যাবে।')}</span></div>:<div className={css.tableWrap}><table className={css.table}><thead><tr><th>{t('Passenger / Entry','যাত্রী / এন্ট্রি')}</th><th>{t('Date','তারিখ')}</th><th>{t('Type','ধরন')}</th><th>{t('Amount','টাকা')}</th><th><span className={css.srOnly}>{t('Actions','অপশন')}</span></th></tr></thead><tbody>{visible.map(entry=><tr key={entry.id}><td><strong>{entry.name??supplier.name}</strong><small>{entry.passportNo??method(entry.method)}</small></td><td>{date(entry.date)}</td><td><span className={`${css.pill} ${entry.type==='bill'?css.bill:entry.type==='payment'?css.payment:css.credit}`}>{label(entry.type)}</span>{entry.type==='bill'&&credited.has(entry.id)&&<small>{t('Adjusted','সমন্বিত')}</small>}</td><td className={css.amount}>{entry.type==='bill'?'+':'−'}{money(entry.amountMinor)}</td><td><div className={css.rowActions}><button type="button" onClick={()=>open({kind:'detail',entryId:entry.id})}>{t('Details','বিস্তারিত')}</button>{entry.type==='bill'&&!credited.has(entry.id)&&<button type="button" className={css.zero} disabled={blocked} onClick={()=>open({kind:'zero',entryId:entry.id})}>{t('Zero visa','জিরো ভিসা')}</button>}</div></td></tr>)}</tbody></table></div>}
      </section>
    </>}
    {modal&&<MasterLedgerDialog title={modalTitle} closeLabel={t('Close','বন্ধ করুন')} onClose={close} busy={busy} fallbackFocus={heading}>
      {modal.kind==='detail'&&activeEntry?<><div className={css.identity}><strong>{activeEntry.name??supplier?.name}</strong>{activeEntry.passportNo&&<span>{activeEntry.passportNo}</span>}</div><dl className={css.details}><div><dt>{t('Supplier','সরবরাহকারী')}</dt><dd>{supplier?.name}</dd></div><div><dt>{t('Type','ধরন')}</dt><dd>{label(activeEntry.type)}</dd></div><div><dt>{t('Date','তারিখ')}</dt><dd>{date(activeEntry.date)}</dd></div><div><dt>{t('Amount','টাকা')}</dt><dd>{money(activeEntry.amountMinor)} {t('BDT','টাকা')}</dd></div>{activeEntry.method&&<div><dt>{t('Method','মাধ্যম')}</dt><dd>{method(activeEntry.method)}</dd></div>}{activeEntry.note&&<div><dt>{t('Note','নোট')}</dt><dd>{activeEntry.note}</dd></div>}</dl>{activeEntry.type==='zero_credit'&&<p className={css.note}>{t('Linked to the original bill. Paid is unchanged.','মূল বিলের সঙ্গে যুক্ত। দেওয়া টাকার অঙ্ক অপরিবর্তিত।')}</p>}<div className={css.formActions}><button type="button" className={css.primary} onClick={close}>{t('Close','বন্ধ করুন')}</button></div></>:<form className={css.form} onSubmit={submit}>
        {modal.kind==='supplier'?<label>{t('Supplier name','সরবরাহকারীর নাম')}<input name="name" required maxLength={160} autoComplete="off" disabled={busy}/></label>:<div className={css.identity}><strong>{modal.kind==='zero'?activeEntry?.name:supplier?.name}</strong><span>{modal.kind==='zero'?activeEntry?.passportNo:t('Visa supplier account','ভিসা সরবরাহকারীর খাতা')}</span></div>}
        {modal.kind==='payment'&&<><label>{t('Amount (BDT)','টাকা')}<input name="amount" required inputMode="decimal" value={amount} onChange={event=>setAmount(event.target.value)} placeholder="0.00" autoComplete="off" disabled={busy}/></label><div className={css.fields}><label>{t('Date','তারিখ')}<input name="date" type="date" required defaultValue={ledgerToday()} disabled={busy}/></label><label>{t('Method','মাধ্যম')}<select name="method" disabled={busy}>{['bank','cash','mobile','other'].map(value=><option key={value} value={value}>{method(value)}</option>)}</select></label></div><label>{t('Note (optional)','নোট (ইচ্ছামতো)')}<textarea name="note" maxLength={1000} rows={2} disabled={busy}/></label><div className={css.previewAmount}><span>{afterPayment<0?t('Advance after payment','পেমেন্টের পরে অগ্রিম'):t('Due after payment','পেমেন্টের পরে বকেয়া')}</span><strong>{money(Math.abs(afterPayment))} {t('BDT','টাকা')}</strong></div><p className={css.note}>{t('Partial, full or advance payment.','আংশিক, পুরো অথবা অগ্রিম পেমেন্ট।')}</p></>}
        {modal.kind==='zero'&&activeEntry&&<><div className={css.previewAmount}><span>{t('Deduction from bill','বিল থেকে বাদ')}</span><strong>−{money(activeEntry.amountMinor)} {t('BDT','টাকা')}</strong></div><p className={css.note}>{t('The original bill stays. An equal adjustment reduces the bill; Paid does not change.','মূল বিল থাকবে। সমান সমন্বয় বিল কমাবে; দেওয়া টাকার অঙ্ক বদলাবে না।')}</p><label>{t('Note (optional)','নোট (ইচ্ছামতো)')}<textarea name="note" maxLength={1000} rows={2} disabled={busy}/></label></>}
        {error!==null&&<p role="alert" className={css.error}>{error instanceof Error&&error.message==='amount'?t('Enter a valid positive amount.','সঠিক টাকার অঙ্ক লিখুন।'):visaSupplierError(error,bn)}</p>}
        <div className={css.formActions}><button type="button" onClick={close} disabled={busy}>{t('Cancel','বাতিল')}</button><button type="submit" className={css.primary} disabled={busy||blocked}>{busy?t('Saving…','সংরক্ষণ হচ্ছে…'):modal.kind==='supplier'?t('Add supplier','যোগ করুন'):modal.kind==='zero'?t('Confirm zero','জিরো নিশ্চিত করুন'):t('Save payment','পেমেন্ট সেভ করুন')}</button></div>
      </form>}
    </MasterLedgerDialog>}
  </div>;
}
