'use client';

import {useRef,useState,type FormEvent} from 'react';
import {moneyMinor} from '@/lib/receipt-accounts/model';
import type {KsaPassenger,KsaSnapshot} from '@/lib/alislah-ksa-work/client';
import {evidenceHref} from '@/lib/alislah-ksa-work/payment-slip';
import RecruitmentVerification from './RecruitmentVerification';
import css from './master-work-ledger.module.css';

export type DetailMode='details'|'iqama'|'kafala';
type Kind='iqama'|'kafala';
type Input=Record<string,unknown>;
type Props={
  p:KsaPassenger; snapshot:KsaSnapshot; mode:DetailMode; busy:boolean; t:(en:string,bn:string)=>string;
  cash:(amount:number)=>string; onModeChange:(mode:DetailMode)=>void; actionName:(action:string)=>string;
  submit:(action:string,input:Input)=>Promise<void>;
  submitFile:(kind:Kind,requestId:string,file:File,input:Input)=>Promise<void>;
};

function digits(text:string){
  return text.trim().replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-0x09e6))
    .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x0660)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x06f0));
}

export default function MasterPassengerDetail({p,snapshot,mode:form,busy,t,cash,onModeChange:setForm,submit,submitFile,actionName}:Props){
  const [iqamaType,setIqamaType]=useState<'number'|'image'|'pdf'>('number');
  const [iqama,setIqama]=useState(p.iqama??'');
  const [iqamaFile,setIqamaFile]=useState<File|null>(null);
  const [confirmationNote,setConfirmationNote]=useState('');
  const [kafalaFile,setKafalaFile]=useState<File|null>(null);
  const [assistance,setAssistance]=useState('');
  const [note,setNote]=useState('');
  const [error,setError]=useState('');
  const [fileRevision,setFileRevision]=useState(0);
  const intents=useRef(new Map<string,string>());
  const operation=useRef(false);
  async function send(action:string,more:Input={},file?:File){
    if (operation.current || busy) return false;
    operation.current=true;setError('');
    const input={key:p.key,revision:p.revision,...more};
    try{
      if(file && (action==='iqama'||action==='kafala')){
        const signature=JSON.stringify([action,input,file.name,file.size,file.lastModified]);
        const id=intents.current.get(signature)??crypto.randomUUID();intents.current.set(signature,id);
        await submitFile(action,id,file,input);
        intents.current.delete(signature);
      }else await submit(action,input);
      return true;
    }catch(cause){
      setError(cause instanceof Error?cause.message:t('Save failed.','সংরক্ষণ হয়নি।'));return false;
    }finally{operation.current=false;}
  }
  async function saveIqama(e:FormEvent){
    e.preventDefault();
    if(iqamaType==='number'){
      const value=digits(iqama);
      if(!/^\d{10}$/.test(value)){setError(t('Enter a 10-digit Iqama number.','১০ সংখ্যার ইকামা নম্বর দিন।'));return;}
      if(await send('iqama',{iqama:value}))setForm('details');
    }else{
      if(!iqamaFile || (iqamaType==='image'?!['image/jpeg','image/png'].includes(iqamaFile.type):iqamaFile.type!=='application/pdf')){
        setError(t('Choose the matching photo or PDF.','নির্বাচিত ধরন অনুযায়ী ছবি বা PDF দিন।'));return;
      }
      if(await send('iqama',{},iqamaFile)){setIqamaFile(null);setFileRevision(v=>v+1);setForm('details');}
    }
  }
  async function confirmKafala(e:FormEvent){
    e.preventDefault();
    if(await send('kafala',{providerConfirmed:true,confirmationNote:confirmationNote.trim()},kafalaFile??undefined)){
      setForm('details');setKafalaFile(null);setConfirmationNote('');
    }
  }
  async function assist(e:FormEvent){
    e.preventDefault();
    let amount:number;
    try{amount=moneyMinor(assistance)/100;}catch{setError(t('Enter a positive amount.','সঠিক টাকার অঙ্ক দিন।'));return;}
    if(await send('assistance',{amount,note:note.trim()})){setAssistance('');setNote('');}
  }
  const files=snapshot.evidence.filter(doc=>doc.key===p.key);
  const history=snapshot.history.filter(h=>h.key===p.key);
  return <section className={css.passengerForm} aria-label={t('Passenger details','যাত্রীর বিস্তারিত')}>
    <div className={css.identityBlock}><h3>{p.name}</h3><small>{t('Passport','পাসপোর্ট')} · {p.passportNo}</small></div>
    {form==='details'&&<dl className={css.facts}>{[
      [t('Representative','প্রতিনিধি'),p.representative],[t('Staff','স্টাফ'),p.staff||'—'],[t('Office','অফিস'),p.office||'—'],
      [t('Airport receipt','বিমানবন্দরে রিসিভ'),p.received?t('Received','রিসিভ হয়েছে'):t('Pending','বাকি')],
      [t('Work','কাজ'),p.left?t('Left independently','নিজ দায়িত্বে চলে গেছেন'):p.working?t('In work','কাজে আছেন'):t('Pending','বাকি')],
      [t('Iqama','ইকামা'),p.iqamaIssued?t('Issued','হয়েছে'):t('Pending','বাকি')],
      [t('Kafala','কাফালা'),p.completed?t('Complete','সম্পন্ন'):p.left?t('Closed','বন্ধ'):t('Pending','বাকি')],
      [t('Work bill','কাজের বিল'),cash(p.workCost)],[t('Kafala bill','কাফালার বিল'),cash(p.kafalaCost)],[t('Total bill','মোট বিল'),cash(p.totalBill)]
    ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
    {p.iqama&&<p>{t('Iqama number','ইকামা নম্বর')} · {p.iqama}</p>}
    {form==='details'&&<RecruitmentVerification key={p.key} passengerKey={p.key} language={t('en','bn')==='bn'?'bn':'en'} disabled={busy}/>}
    {!!files.length&&<ul>{files.map(doc=><li key={doc.id}><a target="_blank" rel="noopener noreferrer" href={evidenceHref(doc.kind,doc.path)}>
      {doc.kind==='iqama'?t('View Iqama','ইকামা দেখুন'):t('View Kafala confirmation','কাফালার প্রমাণ দেখুন')} · {doc.name}</a></li>)}</ul>}
    {form==='details'&&<div className={css.actions}>
      <button className={css.button} disabled={busy} onClick={()=>setForm('iqama')}>{p.iqamaIssued?t('Update Iqama','ইকামা আপডেট'):t('Record Iqama','ইকামা যুক্ত করুন')}</button>
      {p.iqamaIssued&&!p.completed&&!p.left&&<button className={css.button} disabled={busy} onClick={()=>setForm('kafala')}>{t('Confirm Kafala','কাফালা নিশ্চিত')}</button>}
    </div>}
    {form==='iqama'&&<form className={css.form} onSubmit={saveIqama}>
      <div className={css.actions} role="group" aria-label={t('Iqama evidence type','ইকামার তথ্যের ধরন')}>
        {(['number','image','pdf'] as const).map(key=><button key={key} type="button" className={css.tab} aria-pressed={iqamaType===key} disabled={busy} onClick={()=>{setIqamaType(key);setIqamaFile(null);setError('');}}>{key==='number'?t('Number','নম্বর'):key==='image'?t('Photo','ছবি'):'PDF'}</button>)}
      </div>
      {iqamaType==='number'?<label>{t('Iqama number','ইকামা নম্বর')}<input required inputMode="numeric" value={iqama} onChange={e=>setIqama(e.target.value)}/></label>
        :<label>{iqamaType==='image'?t('Iqama photo','ইকামার ছবি'):t('Iqama PDF','ইকামার PDF')}<input key={iqamaType+fileRevision} type="file" required accept={iqamaType==='image'?'image/png,image/jpeg':'application/pdf'} onChange={e=>setIqamaFile(e.target.files?.[0]??null)}/><small>10 MB</small></label>}
      <div className={css.actions}><button className={css.primary} disabled={busy}>{t('Save Iqama','ইকামা সংরক্ষণ')}</button><button type="button" className={css.button} disabled={busy} onClick={()=>setForm('details')}>{t('Cancel','বাতিল')}</button></div>
    </form>}
    {form==='kafala'&&p.iqamaIssued&&!p.completed&&!p.left&&<form className={css.form} onSubmit={confirmKafala}>
      <h3>{t('Supplier confirmation','ভিসা সরবরাহকারীর নিশ্চিতকরণ')}</h3>
      <label>{t('Confirmation note (optional)','নিশ্চিতকরণের কথা (ঐচ্ছিক)')}<textarea maxLength={500} value={confirmationNote} onChange={e=>setConfirmationNote(e.target.value)}/></label>
      <label>{t('Confirmation photo or PDF (optional)','নিশ্চিতকরণের ছবি বা PDF (ঐচ্ছিক)')}<input type="file" accept="image/jpeg,image/png,application/pdf" onChange={e=>setKafalaFile(e.target.files?.[0]??null)}/></label>
      <small>{t('Confirm after the visa provider accepts the request. This records the Kafala bill.','ভিসা সরবরাহকারী তলব গ্রহণ করলে নিশ্চিত করুন। তখন কাফালার বিল যোগ হবে।')}</small>
      <div className={css.actions}><button className={css.primary} disabled={busy}>{t('Provider confirmed · complete Kafala','সরবরাহকারী নিশ্চিত করেছেন · কাফালা সম্পন্ন')}</button><button type="button" className={css.button} disabled={busy} onClick={()=>setForm('details')}>{t('Cancel','বাতিল')}</button></div>
    </form>}
    {form==='details'&&p.working&&!p.completed&&!p.left&&<div><button className={css.button} disabled={busy} onClick={()=>void send('leave')}>{t('Mark left independently','নিজ দায়িত্বে চলে গেছেন')}</button></div>}
    {form==='details'&&p.left&&<form className={css.fields} onSubmit={assist}>
       <label>{t('Passenger assistance (BDT)','যাত্রীকে সহায়তা (টাকা)')}<input type="number" min=".01" step=".01" required value={assistance} onChange={e=>setAssistance(e.target.value)}/></label>
       <label>{t('Note','নোট')}<input value={note} maxLength={500} onChange={e=>setNote(e.target.value)}/></label>
       <button disabled={busy} className={css.button}>{t('Record assistance','সহায়তা সংরক্ষণ')}</button>
    </form>}
    {(p.left||p.assistance>0)&&<p>{t('Assistance paid','দেওয়া সহায়তা')} · {cash(p.assistance)}</p>}
    {error&&<p role="alert" className={css.error}>{error}</p>}
    {!!history.length&&<details><summary>{t('History','ইতিহাস')}</summary><ol>{history.map((h,i)=><li key={i}>{h.createdAt?.slice(0,10)} · {actionName(h.action)}
      {typeof h.details?.amount==='number'&&<> · {cash(h.details.amount)}</>}
      {typeof h.details?.representative==='string'&&<> · {h.details.representative}</>}
      {typeof h.details?.confirmationNote==='string'&&h.details.confirmationNote&&<> · {h.details.confirmationNote}</>}
    </li>)}</ol></details>}
  </section>;
}
