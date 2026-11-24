'use client';

import {useState} from 'react';
import {RequestState} from '@/components/central-dashboard/CentralSections';
import {useCentralData,type DenialHandler} from '@/components/central-dashboard/use-central-data';
import type {Language} from '@/components/central-dashboard/central-ui';
import {Review,failure,type Outcome} from '@/components/staff-dashboard/StaffActions';
import {localDate} from '@/components/agency-dashboard/presentation';
import type {MarketingAssignment,MarketingDetail} from '@/lib/marketing-dashboard/contract';
import {copy,eventLabel,labelRecord,labelStatus,statusKey,type RecordSection} from './presentation';
import s from './marketing-dashboard.module.css';

type Action='status'|'followup'|'note';
type Props={userId:string;assignment:MarketingAssignment;id:string;section:RecordSection;language:Language;revision:number;
  denied:DenialHandler;done:(r:Outcome)=>void};
const verbs={status:['Change status','অবস্থা পরিবর্তন'],followup:['Change follow-up','ফলো-আপ পরিবর্তন'],note:['Edit internal note','অভ্যন্তরীণ নোট সম্পাদনা']} as const;
export function detailFrom(input:unknown,scope:Pick<Props,'userId'|'assignment'|'section'|'id'>):MarketingDetail|null{
  if(!input||typeof input!=='object')return null;
  const d=input as MarketingDetail;
  if(d.userId!==scope.userId||d.agencyId!==scope.assignment.agencyId||d.role!=='marketing_staff'||d.section!==scope.section||d.id!==scope.id||
    d.record?.id!==scope.id||typeof d.record.label!=='string'||typeof d.record.status!=='string'||
    !Array.isArray(d.actions)||!Array.isArray(d.statusOptions)||!Array.isArray(d.history)||
    !['available','empty','unavailable','denied'].includes(d.historyState))return null;
  return d;
}
function dateInput(value:string|null|undefined,day:boolean){
  if(!value)return '';
  if(day)return /^\d{4}-\d{2}-\d{2}$/.test(value)?value:'';
  return Number.isFinite(Date.parse(value))?new Date(Date.parse(value)+6*60*60*1000).toISOString().slice(0,16):'';
}
function dhakaDay(at:number){return new Date(at+6*60*60*1000).toISOString().slice(0,10);}
function displayDue(value:string|null|undefined,language:Language){
  if(!value)return copy(language,['No follow-up scheduled','ফলো-আপ নির্ধারিত নেই']);
  return /^\d{4}-\d{2}-\d{2}$/.test(value)?value:localDate(value,language)+' · '+copy(language,['Dhaka','ঢাকা']);
}
export function allowedActions(detail:MarketingDetail,assignment:MarketingAssignment){
  if(detail.section==='adLeads')return [];
  const view=detail.section==='leads'?'lead.view':detail.section==='inquiries'?'inquiry.view':'staff.task.view';
  const key=detail.section==='leads'?'lead.edit':detail.section==='inquiries'?'inquiry.edit':'staff.task.edit';
  if(!detail.revision||!assignment.permissions.includes(view)||!assignment.permissions.includes(key))return [];
  return detail.actions.filter((a):a is Action=>(a==='status'&&detail.statusOptions.length>0)||a==='followup'||(a==='note'&&detail.section==='inquiries'));
}
function Editor({detail,action,language,done,cancel}:{detail:MarketingDetail;action:Action;language:Language;done:(r:Outcome)=>void;cancel:()=>void}){
  const day=detail.section==='leads',record=detail.record;
  const initial=action==='status'?record.status:action==='note'?(detail.note??''):dateInput(record.followUpAt,day);
  const [value,setValue]=useState(initial),[review,setReview]=useState(false);
  const [openedAt]=useState(()=>Date.now());
  const instant=value&&!day?new Date(value+':00+06:00'):null;
  const validDue=day?(!value||(/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>=dhakaDay(openedAt))):(!instant||Number.isFinite(instant.getTime())&&instant.getTime()>openedAt);
  const ok=value!==initial&&(action==='status'?detail.statusOptions.includes(value)&&statusKey(value)!==statusKey(record.status):action==='note'?value.length<=2000:validDue);
  const proposed=action==='followup'?(value?(day?value:validDue?instant?.toISOString():null):null):value;
  const none=copy(language,['None','কোনোটিই নেই']);
  const before=action==='status'?labelStatus(record.status,language):action==='followup'?displayDue(record.followUpAt,language):(detail.note||none);
  const after=action==='status'?labelStatus(value,language):action==='followup'?displayDue(proposed,language):(value||none);
  async function save(){
    if(!ok)return;
    if(action==='followup'&&value&&((day&&value<dhakaDay(Date.now()))||(instant&&instant.getTime()<=Date.now()))){done('invalid');return;}
    try{const res=await fetch('/api/marketing-dashboard/update',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},
      body:JSON.stringify({agency:detail.agencyId,section:detail.section,id:detail.id,action,value:proposed,expected:detail.revision,confirmed:true})});
      const raw=await res.json();
      done(res.ok&&raw?.ok===true&&raw.role==='marketing_staff'&&raw.agencyId===detail.agencyId&&raw.section===detail.section&&raw.id===detail.id?'saved':failure(res.status,raw?.error));
    }catch{done('unconfirmed');}
  }
  return <div className={s.form}>
    {action==='status'?<label>{copy(language,['New status','নতুন অবস্থা'])}<select value={value} onChange={e=>setValue(e.target.value)}>
      <option disabled value={record.status}>{labelStatus(record.status,language)}</option>
      {detail.statusOptions.filter(o=>statusKey(o)!==statusKey(record.status)).map(o=><option key={o} value={o}>{labelStatus(o,language)}</option>)}</select></label>:
      action==='note'?<label>{copy(language,['Internal note','অভ্যন্তরীণ নোট'])}<textarea maxLength={2000} value={value} onChange={e=>setValue(e.target.value)}/></label>:
      <label>{copy(language,day?['Follow-up date','ফলো-আপের তারিখ']:['Follow-up (Dhaka time)','ফলো-আপ (ঢাকার সময়)'])}
        <input type={day?'date':'datetime-local'} min={day?dhakaDay(openedAt):undefined} value={value} onChange={e=>setValue(e.target.value)}/></label>}
    <div className={s.buttons}>{action==='followup'&&value&&<button type="button" onClick={()=>setValue('')}>{copy(language,['Clear date','তারিখ মুছুন'])}</button>}
      <button type="button" disabled={!ok} onClick={()=>setReview(true)}>{copy(language,['Review change','পরিবর্তন পর্যালোচনা'])}</button>
      <button type="button" onClick={cancel}>{copy(language,['Cancel editing','সম্পাদনা বাতিল'])}</button></div>
    {review&&ok&&<Review language={language} title={copy(language,['Confirm record change','রেকর্ডের পরিবর্তন নিশ্চিত করুন'])} onCancel={()=>setReview(false)} onConfirm={save}>
      <p>{labelRecord(record.label,language)} · {copy(language,verbs[action])}</p>
      <div><strong>{copy(language,['Before','আগে'])}</strong><p className={s.note}>{before}</p></div>
      <div><strong>{copy(language,['After','পরে'])}</strong><p className={s.note}>{after}</p></div></Review>}
  </div>;
}
function Detail({detail,assignment,language,done}:{detail:MarketingDetail;assignment:MarketingAssignment;language:Language;done:(r:Outcome)=>void}){
  const record=detail.record;
  const actions=allowedActions(detail,assignment);
  const [action,setAction]=useState<Action|null>(null);
  return <div className={s.detail}>
    <h3>{labelRecord(record.label,language)}</h3>
    <dl className={s.facts}><div><dt>{copy(language,['Status','অবস্থা'])}</dt><dd>{labelStatus(record.status,language)}</dd></div>
      {record.source&&<div><dt>{copy(language,['Source','উৎস'])}</dt><dd>{labelStatus(record.source,language)}</dd></div>}
      {record.owner&&<div><dt>{copy(language,['Assigned owner','দায়িত্বপ্রাপ্ত কর্মী'])}</dt><dd>{labelStatus(record.owner,language)}</dd></div>}
      {record.followUpAt!==undefined&&<div><dt>{copy(language,['Follow-up','ফলো-আপ'])}</dt><dd>{displayDue(record.followUpAt,language)}</dd></div>}</dl>
    {detail.note!==null&&<div><h4>{copy(language,['Current internal note','বর্তমান অভ্যন্তরীণ নোট'])}</h4><p className={s.note}>{detail.note||copy(language,['None','কোনোটিই নেই'])}</p></div>}
    {((detail.section==='leads'&&assignment.permissions.includes('lead.assign'))||(detail.section==='inquiries'&&assignment.permissions.includes('inquiry.assign')))&&
      <p className={s.muted}>{copy(language,['Ownership comes from the current assignment. Reassignment is unavailable here.','দায়িত্বপ্রাপ্ত কর্মী বর্তমান বরাদ্দ থেকে নির্ধারিত। এখানে পুনর্বণ্টনের সুবিধা নেই।'])}</p>}
    {actions.length>0&&<div className={s.buttons}>{actions.map(a=><button key={a} type="button" aria-pressed={a===action} onClick={()=>setAction(a)}>{copy(language,verbs[a])}</button>)}</div>}
    {action&&actions.includes(action)&&<Editor key={action} detail={detail} action={action} language={language} done={done} cancel={()=>setAction(null)}/>}
    <div><h4>{copy(language,['Record history','রেকর্ডের ইতিহাস'])}</h4>
      {detail.historyState==='available'&&detail.history.length?<ul className={s.history}>{detail.history.map(h=><li key={h.id}>{eventLabel(h.label,language)} · {labelStatus(h.status,language)}
        {h.updatedAt&&<> · <time dateTime={h.updatedAt}>{localDate(h.updatedAt,language)} · {copy(language,['Dhaka','ঢাকা'])}</time></>}</li>)}</ul>:
        <span className={s.muted}>{labelStatus(detail.historyState,language)}</span>}</div>
  </div>;
}
export default function MarketingRecord(props:Props){
  const {userId,assignment,section,id,language,revision,denied,done}=props;
  const path='/api/marketing-dashboard/detail?'+new URLSearchParams({agency:assignment.agencyId,section,id});
  const response=useCentralData(path,revision,denied);
  const detail=response?.status===200?detailFrom(response.data,{userId,assignment,section,id}):null;
  return !response?<RequestState state="loading" language={language}/>:!detail?<RequestState state={response.status===403?'denied':response.status===401?'signedOut':'unavailable'} language={language}/>:
    <Detail key={detail.id+detail.revision} {...{assignment,language,detail,done}}/>;
}
