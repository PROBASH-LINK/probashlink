'use client';

import {useEffect,useRef,useState,type ReactNode} from 'react';
import {text,type Copy,type Language} from '@/components/central-dashboard/central-ui';
import type {StaffAssignment,StaffRow} from '@/lib/staff-dashboard/contract';
import {rowText,statusLabel} from './presentation';
import s from './staff-dashboard.module.css';

export type Outcome='saved'|'denied'|'stale'|'paused'|'invalid'|'unconfirmed';
export const messages:Record<Outcome,Copy>={
  saved:['Change confirmed.','পরিবর্তন নিশ্চিত হয়েছে।'],denied:['Permission denied. Access has been rechecked.','অনুমতি পাওয়া যায়নি। প্রবেশাধিকার আবার যাচাই করা হয়েছে।'],
  stale:['The record changed. Review its latest values.','রেকর্ডটি বদলেছে। সর্বশেষ তথ্য পর্যালোচনা করুন।'],
  paused:['This workflow is paused.','এই কার্যক্রমটি আপাতত বন্ধ।'],invalid:['The change could not be accepted. Review the details.','পরিবর্তন গ্রহণ করা যায়নি। তথ্য পর্যালোচনা করুন।'],
  unconfirmed:['The result is unconfirmed. Check the current record before retrying.','ফল নিশ্চিত করা যায়নি। আবার চেষ্টা করার আগে বর্তমান রেকর্ড দেখুন।'],
};
export function failure(status:number,error?:string):Outcome {
  if(error?.includes('PAUSED'))return 'paused';
  if(status===401||status===403)return 'denied';
  if(status===409)return 'stale';
  return status===400||status===422?'invalid':'unconfirmed';
}
export function Review({title,language,children,onConfirm,onCancel}:{title:string;language:Language;children:ReactNode;onConfirm:()=>Promise<void>;onCancel:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null),lock=useRef(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{const dialog=ref.current;if(!dialog)return;dialog.showModal();return ()=>dialog.close();},[]);
  async function confirm(){if(lock.current)return;lock.current=true;setBusy(true);
    try{await onConfirm();}finally{lock.current=false;setBusy(false);}}
  return <dialog className={s.dialog} ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();if(!lock.current)onCancel();}}>
    <h3>{title}</h3>{children}<div className={s.buttons}>
      <button type="button" autoFocus disabled={busy} onClick={onCancel}>{text(language,['Cancel','বাতিল'])}</button>
      <button type="button" disabled={busy} onClick={confirm}>{text(language,busy?['Saving…','সংরক্ষণ হচ্ছে…']:['Confirm change','পরিবর্তন নিশ্চিত করুন'])}</button></div></dialog>;
}
export function TaskChange({row,assignment,language,done}:{row:StaffRow;assignment:StaffAssignment;language:Language;done:(r:Outcome)=>void}) {
  const action=row.action;
  const [status,setStatus]=useState(action?.current??''),[review,setReview]=useState(false);
  if(!action||action.kind!=='status'||!action.options.length||!assignment.permissions.includes('staff.task.edit'))return null;
  async function update() {
    if(!action||!action.options.includes(status)||status===action.current)return;
    try{const res=await fetch('/api/staff-dashboard/tasks/status',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},
      body:JSON.stringify({role:assignment.role,agency:assignment.agencyId,id:row.id,status,version:action.version,expected:action.revision,confirmed:true})});
      const data=await res.json();
      done(res.ok&&data?.ok===true&&data.role===assignment.role&&data.agencyId===assignment.agencyId&&data.id===row.id&&data.status===status
        ?'saved':failure(res.status,data?.error));
    }catch{done('unconfirmed');}
  }
  return <div className={s.action}><div className={s.buttons}>
    <label>{text(language,['Task status','কাজের অবস্থা'])}<select value={status} onChange={e=>setStatus(e.target.value)}>
      <option value={action.current} disabled>{statusLabel(action.current,language)}</option>
      {action.options.filter(v=>v!==action.current).map(v=><option key={v} value={v}>{statusLabel(v,language)}</option>)}</select></label>
    <button type="button" onClick={()=>setReview(true)} disabled={!action.options.includes(status)||status===action.current}>{text(language,['Review change','পরিবর্তন পর্যালোচনা'])}</button></div>
    {review&&<Review language={language} title={text(language,['Confirm task status','কাজের অবস্থা নিশ্চিত করুন'])} onCancel={()=>setReview(false)} onConfirm={update}>
      <p>{assignment.name} · {rowText(row.label,language)}</p><p>{statusLabel(action.current,language)} → {statusLabel(status,language)}</p></Review>}
  </div>;
}

export function FollowUp({row,assignment,language,done}:{row:StaffRow;assignment:StaffAssignment;language:Language;done:(r:Outcome)=>void}) {
  const action=row.action;
  const current=row.followUpAt;
  const local=current&&Number.isFinite(Date.parse(current))?new Date(Date.parse(current)+6*60*60*1000).toISOString().slice(0,16):'';
  const [checkedAt]=useState(()=>Date.now());
  const [value,setValue]=useState(local),[review,setReview]=useState(false);
  if(!row.canFollowUp||current===undefined||!action||!assignment.permissions.includes('staff.task.edit'))return null;
  const date=value?new Date(value+':00+06:00'):null;
  const valid=(!date||Number.isFinite(date.getTime())&&date.getTime()>checkedAt)&&value!==local;
  const next=valid&&date?date.toISOString():null;
  const none=text(language,['No follow-up date','ফলো-আপের তারিখ নেই']);
  async function save() {
    if(!valid||!action)return;
    if(date&&date.getTime()<=Date.now()){done('invalid');return;}
    try{const res=await fetch('/api/staff-dashboard/tasks/followup',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},
      body:JSON.stringify({role:assignment.role,agency:assignment.agencyId,id:row.id,due:next,expected:action.revision,version:action.version,confirmed:true})});
      const data=await res.json();
      const matches=next===null?data?.due===null:typeof data?.due==='string'&&Date.parse(data.due)===Date.parse(next);
      done(res.ok&&data?.ok===true&&data.role===assignment.role&&data.agencyId===assignment.agencyId&&data.id===row.id&&matches?'saved':failure(res.status,data?.error));
    }catch{done('unconfirmed');}
  }
  return <div className={s.action}><div className={s.buttons}><label>{text(language,['Next follow-up (Dhaka time)','পরবর্তী ফলো-আপ (ঢাকার সময়)'])}
    <input type="datetime-local" value={value} onChange={e=>setValue(e.target.value)}/></label>
    {value&&<button type="button" onClick={()=>setValue('')}>{text(language,['Clear date','তারিখ মুছুন'])}</button>}
    <button type="button" disabled={!valid} onClick={()=>setReview(true)}>{text(language,['Review follow-up','ফলো-আপ পর্যালোচনা'])}</button></div>
    {review&&valid&&<Review language={language} title={text(language,['Confirm follow-up','ফলো-আপ নিশ্চিত করুন'])} onCancel={()=>setReview(false)} onConfirm={save}>
      <p>{assignment.name} · {rowText(row.label,language)}</p><p>{local.replace('T',' ')||none} → {value.replace('T',' ')||none} · {text(language,['Dhaka','ঢাকা'])}</p>
    </Review>}</div>;
}
