'use client';

import {useRef, useState, type FormEvent} from 'react';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import {moneyMinor} from '@/lib/receipt-accounts/model';
import {saveKsaWork, type KsaRepresentative} from '@/lib/alislah-ksa-work/client';
import {payWithSlip} from '@/lib/alislah-ksa-work/payment-slip';
import css from './master-work-ledger.module.css';

type Props = {rep:KsaRepresentative; onSaved:()=>void; onCancel:()=>void; onBusyChange:(value:boolean)=>void};
export default function MasterKsaPaymentForm({rep,onSaved,onCancel,onBusyChange}:Props) {
  const {language} = useMasterLanguage();
  const t = (en:string,bn:string) => language === 'en' ? en : bn;
  const [amount,setAmount] = useState('');
  const [date,setDate] = useState(() => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Dhaka'}).format(new Date()));
  const [method,setMethod] = useState('Cash');
  const [note,setNote] = useState('');
  const [slip,setSlip] = useState<File|null>(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const sending = useRef(false);
  const intent = useRef<{signature:string;id:string;due:number}|null>(null);
  async function submit(event:FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    setError('');
    let value:number;
    try {value=moneyMinor(amount)/100;} catch {setError(t('Enter a positive BDT amount with at most two decimals.','সঠিক টাকার অঙ্ক দিন।'));return;}
    const signature=JSON.stringify([rep.name,value,date,method,note,slip?.name,slip?.size,slip?.lastModified]);
    if (!intent.current || intent.current.signature!==signature) {
      if (!date || value>rep.due) {setError(t('Enter a date and an amount within the current due.','তারিখ ও বকেয়ার মধ্যে টাকার অঙ্ক দিন।'));return;}
      intent.current={signature,id:crypto.randomUUID(),due:rep.due};
    }
    const {id,due}=intent.current;
    sending.current=true;onBusyChange(true);
    setBusy(true);
    try {
      const input = {name:rep.name,amount:value,date,method,note:note.trim(),expectedDue:due};
      if (slip) await payWithSlip(id,slip,input);
      else await saveKsaWork(id,'payment',input);
      intent.current=null;
      onSaved();
    } catch(cause) {
      setError(cause instanceof Error ? cause.message : t('Payment was not confirmed.','পেমেন্ট নিশ্চিত হয়নি।'));
    } finally {sending.current=false;setBusy(false);onBusyChange(false);}
  }
  return <form onSubmit={submit} className={css.form}>
    <div className={css.identityBlock}><h3>{rep.name}</h3><small>{t('Current due','বর্তমান বকেয়া')} · {rep.due.toLocaleString(language==='en'?'en-US':'bn-BD')} {t('BDT','টাকা')}</small></div>
    <fieldset className={css.fields} disabled={busy}>
      <label>{t('Amount (BDT)','টাকার অঙ্ক')}<input type="number" step=".01" min=".01" required value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <label>{t('Payment date','পেমেন্ট তারিখ')}<input type="date" value={date} required onChange={e=>setDate(e.target.value)}/></label>
      <label>{t('Method','মাধ্যম')}<select value={method} onChange={e=>setMethod(e.target.value)}>
       <option value="Cash">{t('Cash','নগদ')}</option><option value="Bank Transfer">{t('Bank transfer','ব্যাংক ট্রান্সফার')}</option>
       <option value="bKash / Nagad">{t('bKash / Nagad','বিকাশ / নগদ')}</option><option value="Other">{t('Other','অন্যান্য')}</option>
      </select></label>
      <label>{t('Note','নোট')}<input value={note} maxLength={500} onChange={e=>setNote(e.target.value)}/></label>
      <label>{t('Payment slip / screenshot','পেমেন্ট স্লিপ / স্ক্রিনশট')}<input type="file" accept="image/png,image/jpeg,application/pdf" onChange={e=>setSlip(e.target.files?.[0]??null)}/><small>PNG, JPG, PDF · 10 MB</small></label>
    </fieldset>
    {error && <p role="alert" className={css.error}>{error}</p>}
    <div className={css.actions}><button disabled={busy} className={css.primary}>{busy?t('Saving…','সংরক্ষণ হচ্ছে…'):t('Record payment','পেমেন্ট সংরক্ষণ')}</button><button type="button" disabled={busy} className={css.button} onClick={onCancel}>{t('Cancel','বাতিল')}</button></div>
  </form>;
}
