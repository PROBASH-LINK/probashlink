'use client';

import {useState} from 'react';
import {text,type Language} from '@/components/central-dashboard/central-ui';
import {useCentralData,type DenialHandler} from '@/components/central-dashboard/use-central-data';
import {RequestState} from '@/components/central-dashboard/CentralSections';
import type {StaffAssignment,StaffReceiptOptions} from '@/lib/staff-dashboard/contract';
import {Review,failure,type Outcome} from './StaffActions';
import {rowText} from './presentation';
import s from './staff-dashboard.module.css';

type Options=StaffReceiptOptions;
type Props={userId:string;assignment:StaffAssignment;language:Language;revision:number;denied:DenialHandler;done:(r:Outcome)=>void};
export function money(value:string) {
  if(!/^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/.test(value))return null;
  const [whole,fraction='']=value.split('.');
  return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
}
export function partialPayment(cents:bigint|null,due:bigint|null) {
  return cents!==null&&due!==null&&cents>0n&&cents<=1_000_000_000_000n&&cents<due;
}
function readOptions(input:unknown,props:Props):Options|null {
  if(!input||typeof input!=='object')return null;
  const d=input as Options;
  if(d.userId!==props.userId||d.role!==props.assignment.role||d.agencyId!==props.assignment.agencyId||
    typeof d.available!=='boolean'||typeof d.hasMore!=='boolean'||!Array.isArray(d.passports)||!Array.isArray(d.accounts))return null;
  if(d.passports.some(p=>!p||!/^\d+$/.test(p.id)||!p.label||money(p.due)===null||!/^[0-9a-f]{64}$/.test(p.revision))||
    d.accounts.some(a=>!a||!a.id||!a.label))return null;
  return d;
}
// Store only opaque digests, a request UUID and its revision in this tab. A lost
// response can be retried with exactly the original identity and revision.
async function digest(fields:string[]) {
  const data=new TextEncoder().encode(JSON.stringify(fields));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function receiptRequest(user:string,agency:string,passport:string,account:string,amount:string,revision:string){
  const key='staff-receipt:'+await digest([user,agency,passport,account,amount]);
  const saved=sessionStorage.getItem(key);
  if(saved){
    const value=JSON.parse(saved);
    if(typeof value.requestId!=='string'||typeof value.expected!=='string')throw new Error('Unknown pending receipt');
    // A definitive rejection permits the newly reviewed version with the same request ID.
    // An uncertain response always replays the originally confirmed version.
    const expected=value.reviewedAgain===true?revision:value.expected;
    const requestId:string=value.requestId;
    sessionStorage.setItem(key,JSON.stringify({requestId,expected}));
    return {key,requestId,expected:expected as string};
  }
  const entry={requestId:crypto.randomUUID(),expected:revision};
  sessionStorage.setItem(key,JSON.stringify(entry));
  return {key,...entry};
}
function ReceiptForm({options,...props}:Props&{options:Options}) {
  const {language,assignment,userId,done}=props;
  const [passportId,setPassport]=useState(''),[accountId,setAccount]=useState(''),[amount,setAmount]=useState(''),[review,setReview]=useState(false);
  const passport=options.passports.find(p=>p.id===passportId),account=options.accounts.find(a=>a.id===accountId);
  const cents=money(amount.trim()),due=passport?money(passport.due):null;
  const allowed=!!passport&&!!account&&partialPayment(cents,due);
  async function save(){
    if(!allowed||!passport||!account||cents===null)return;
    const canonical=String(cents/100n)+'.'+String(cents%100n).padStart(2,'0');
    try{
      const pending=await receiptRequest(userId,assignment.agencyId,passport.id,account.id,canonical,passport.revision);
      const res=await fetch('/api/staff-dashboard/receipts/create',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},
        body:JSON.stringify({role:assignment.role,agency:assignment.agencyId,passportId:passport.id,accountId:account.id,amount:canonical,
          requestId:pending.requestId,expected:pending.expected,confirmed:true})});
      const data=await res.json();
      const ok=res.ok&&data?.ok===true&&data.role===assignment.role&&data.agencyId===assignment.agencyId&&
        typeof data.id==='string'&&data.status==='approved'&&typeof data.amount==='string'&&money(data.amount)===cents;
      const result=ok?'saved':failure(res.status,data?.error);
      if(ok)sessionStorage.removeItem(pending.key);
      else if(res.status>=400&&res.status<500)
        sessionStorage.setItem(pending.key,JSON.stringify({requestId:pending.requestId,expected:pending.expected,reviewedAgain:true}));
      done(result);
    }catch{done('unconfirmed');}
  }
  return <div className={s.action}><label>{text(language,['Assigned passport','অর্পিত পাসপোর্ট'])}
    <select value={passportId} onChange={e=>setPassport(e.target.value)}><option value="">{text(language,['Select passport','পাসপোর্ট বেছে নিন'])}</option>
      {options.passports.map(p=><option key={p.id} value={p.id}>{rowText(p.label,language)}</option>)}</select></label>
    {passport&&<p>{text(language,['Outstanding due','বকেয়া'])} · {passport.due} BDT. {text(language,['Only partial cash payments can be posted here.','এখানে শুধু আংশিক নগদ পেমেন্ট নথিভুক্ত করা যায়।'])}</p>}
    <label>{text(language,['Cash account','নগদ হিসাব'])}<select value={accountId} onChange={e=>setAccount(e.target.value)}>
      <option value="">{text(language,['Select cash account','নগদ হিসাব বেছে নিন'])}</option>
      {options.accounts.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
    <label>{text(language,['Receipt amount (BDT)','রসিদের পরিমাণ (টাকা)'])}<input inputMode="decimal" maxLength={16} value={amount} onChange={e=>setAmount(e.target.value)}/></label>
    {amount!==''&&passport&&!partialPayment(cents,due)&&<p role="status">{text(language,['Enter a positive amount below the outstanding due, up to BDT 10 billion, with at most two decimal places.','বকেয়ার চেয়ে কম ধনাত্মক পরিমাণ লিখুন। সর্বোচ্চ ১,০০০ কোটি টাকা ও দুই ঘর দশমিক গ্রহণযোগ্য।'])}</p>}
    <div><button type="button" disabled={!allowed} onClick={()=>setReview(true)}>{text(language,['Review receipt','রসিদ পর্যালোচনা'])}</button></div>
    {review&&allowed&&passport&&account&&<Review language={language} title={text(language,['Confirm approved cash receipt','অনুমোদিত নগদ রসিদ নিশ্চিত করুন'])}
      onCancel={()=>setReview(false)} onConfirm={save}><p>{assignment.name} · {rowText(passport.label,language)}</p>
      <p>{text(language,['Visa Payment · Cash','ভিসা পেমেন্ট · নগদ'])} · {account.label}</p><strong>{amount} BDT</strong>
      <p>{text(language,['Confirming posts an approved receipt for this partial Visa Payment to the selected cash account.','নিশ্চিত করলে নির্বাচিত নগদ হিসাবে এই আংশিক ভিসা পেমেন্টের অনুমোদিত রসিদ নথিভুক্ত হবে।'])}</p>
    </Review>}</div>;
}
export default function ReceiptCreation(props:Props) {
  const {assignment,language,revision,denied}=props;
  const [open,setOpen]=useState(false),[q,setQ]=useState(''),[search,setSearch]=useState(''),[page,setPage]=useState(0);
  const path='/api/staff-dashboard/receipts/options?'+new URLSearchParams({role:assignment.role,agency:assignment.agencyId,q:search,page:String(page)});
  const response=useCentralData(path,revision,denied);
  const options=response?.status===200?readOptions(response.data,props):null;
  if(!open&&!response)return <p className={s.source} role="status">{text(language,['Checking cash receipt access…','নগদ রসিদ তৈরির অনুমতি যাচাই হচ্ছে…'])}</p>;
  if(!open&&(!options?.available||!options.accounts.length||!options.passports.length)){
    return <p className={s.source} role="status">{text(language,options?.available?
      ['There is no eligible assigned passport and cash account for a payment.','পেমেন্টের জন্য উপযুক্ত অর্পিত পাসপোর্ট ও নগদ হিসাব পাওয়া যায়নি।']:
      ['Cash receipt posting is unavailable for this workspace.','এই কর্মক্ষেত্রে নগদ রসিদ নথিভুক্ত করার সুবিধা পাওয়া যাচ্ছে না।'])}</p>;
  }
  return <div className={s.action}><div><button type="button" aria-expanded={open} onClick={()=>{setOpen(!open);setPage(0);setQ('');setSearch('');}}>{text(language,open?['Close receipt form','রসিদের ফর্ম বন্ধ করুন']:['Create cash receipt','নগদ রসিদ তৈরি করুন'])}</button></div>
    {open&&<><form className={s.buttons} onSubmit={e=>{e.preventDefault();setPage(0);setSearch(q.trim());}}>
      <label>{text(language,['Search assigned passports','অর্পিত পাসপোর্ট খুঁজুন'])}<input type="search" maxLength={80} value={q} onChange={e=>setQ(e.target.value)}/></label>
      <button type="submit">{text(language,['Search','খুঁজুন'])}</button></form>
      {!response?<RequestState language={language} state="loading"/>:!options||!options.available?<RequestState language={language} state={response.status===403?'denied':'unavailable'}/>:
        <>{options.passports.length&&options.accounts.length?<ReceiptForm key={path} {...props} options={options}/>:<RequestState state="empty" language={language}/>}
          {(page>0||options.hasMore)&&<div className={s.buttons}><button type="button" disabled={!page} onClick={()=>setPage(page-1)}>{text(language,['Previous passports','আগের পাসপোর্ট'])}</button>
            <button type="button" disabled={!options.hasMore} onClick={()=>setPage(page+1)}>{text(language,['Next passports','পরের পাসপোর্ট'])}</button></div>}</>}
    </>}</div>;
}
