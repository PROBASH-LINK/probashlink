'use client';

import {useState} from 'react';
import {text,type Language} from '@/components/central-dashboard/central-ui';
import {RequestState} from '@/components/central-dashboard/CentralSections';
import {useCentralData,type DenialHandler} from '@/components/central-dashboard/use-central-data';
import type {StaffAssignment,StaffRow} from '@/lib/staff-dashboard/contract';
import {Review,failure,type Outcome} from './StaffActions';
import {rowText,sectionLabels,statusLabel} from './presentation';
import s from './staff-dashboard.module.css';

type Stage='medical'|'flight';
type Options={userId:string;role:'operations_staff';agencyId:string;section:Stage;id:string;available:boolean;current:string|null;revision:string|null;options:string[]};
type Props={userId:string;assignment:StaffAssignment;section:Stage;row:StaffRow;language:Language;revision:number;denied:DenialHandler;done:(r:Outcome)=>void};
const nonterminal:Record<Stage,readonly string[]>={medical:['IN-PROGRESS','UNDER REVIEW'],flight:['BOOKING']};
export function verifiedOptions(input:unknown,scope:Pick<Props,'userId'|'assignment'|'section'|'row'>):Options|null {
  if(!input||typeof input!=='object')return null;
  const o=input as Options;
  if(scope.assignment.role!=='operations_staff'||o.userId!==scope.userId||o.role!==scope.assignment.role||o.agencyId!==scope.assignment.agencyId||
    o.section!==scope.section||o.id!==scope.row.id||!o.available||(o.current!==null&&typeof o.current!=='string')||!o.revision||!/^[a-f0-9]{64}$/.test(o.revision)||
    !Array.isArray(o.options)||!o.options.length||o.options.some(v=>!nonterminal[scope.section].includes(v)||v===o.current))return null;
  return o;
}
function Decision({offer,...props}:Props&{offer:Options}) {
  const {assignment,section,row,language,done}=props;
  const [next,setNext]=useState(''),[review,setReview]=useState(false);
  const allowed=offer.options.includes(next);
  async function update(){
    if(!allowed)return;
    try{const res=await fetch('/api/staff-dashboard/workflow/update',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},
      body:JSON.stringify({role:assignment.role,agency:assignment.agencyId,section,id:row.id,value:next,expected:offer.revision,confirmed:true})});
      const result=await res.json();
      done(res.ok&&result?.ok===true&&result.role===assignment.role&&result.agencyId===assignment.agencyId&&result.section===section&&result.id===row.id&&result.value===next?
        'saved':failure(res.status,result?.error));
    }catch{done('unconfirmed');}
  }
  return <div className={s.action}><label>{text(language,['New processing status','নতুন প্রসেসিং অবস্থা'])}
    <select value={next} onChange={e=>setNext(e.target.value)}><option value="">{text(language,['Select a status','অবস্থা বেছে নিন'])}</option>
      {offer.options.map(v=><option key={v} value={v}>{statusLabel(v,language)}</option>)}</select></label>
    <div><button type="button" disabled={!allowed} onClick={()=>setReview(true)}>{text(language,['Review update','হালনাগাদ পর্যালোচনা'])}</button></div>
    {review&&allowed&&<Review language={language} title={text(language,['Confirm processing update','প্রসেসিং হালনাগাদ নিশ্চিত করুন'])} onCancel={()=>setReview(false)} onConfirm={update}>
      <p>{assignment.name} · {text(language,sectionLabels[section])} · {rowText(row.label,language)}</p>
      <p>{offer.current?statusLabel(offer.current,language):text(language,['Not yet recorded','এখনও নথিভুক্ত হয়নি'])} → {statusLabel(next,language)}</p></Review>}</div>;
}
export default function ProcessingUpdate(props:Props) {
  const {assignment,row,section,language,revision,denied}=props;
  const [checking,setChecking]=useState(false);
  const permitted=assignment.role==='operations_staff'&&assignment.agencyId==='alislah'&&assignment.permissions.includes(section==='medical'?'medical.view':'flight.view')&&
    assignment.permissions.includes(section==='medical'?'medical.edit':'flight.edit');
  const url='/api/staff-dashboard/workflow/options?'+new URLSearchParams({role:assignment.role,agency:assignment.agencyId,section,id:row.id});
  const result=useCentralData(checking&&permitted?url:null,revision,denied);
  if(!permitted)return null;
  const offer=result?.status===200?verifiedOptions(result.data,props):null;
  return <div className={s.action}><div><button type="button" aria-expanded={checking} onClick={()=>setChecking(!checking)}>
    {text(language,checking?['Close available updates','হালনাগাদের অপশন বন্ধ করুন']:['Check available updates','হালনাগাদের সুযোগ দেখুন'])}</button></div>
    {checking&&(!result?<RequestState language={language} state="loading"/>:offer?<Decision key={offer.revision} {...props} offer={offer}/>:
      result.status===200?<p className={s.source}>{text(language,['No verified processing update is available for this record.','এই রেকর্ডের জন্য যাচাইকৃত হালনাগাদের সুযোগ নেই।'])}</p>:
        <RequestState state={result.status===401?'signedOut':result.status===403?'denied':'unavailable'} language={language}/>)}</div>;
}
