'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import CentralAgencyRegistry from '@/app/admin/lead-routing/CentralAgencyRegistry';
import {readAgencyReviews,type AgencyReview} from '@/lib/marketplace/organization-review';
import AgencyReviewList from './AgencyReviewList';
import s from './organization-factory.module.css';

export default function OrganizationFactory({registrationReadOnly=false}:{registrationReadOnly?:boolean}){
  const [rows,setRows]=useState<AgencyReview[]>([]);
  const [status,setStatus]=useState<'loading'|'ready'|'unavailable'>('loading');
  const [refresh,setRefresh]=useState(0),[query,setQuery]=useState(''),[filter,setFilter]=useState('all');
  useEffect(()=>{
    const controller=new AbortController();
    const load=async()=>{
      try{
        const response=await fetch('/api/admin/organization-factory',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal});
        if(!response.ok)throw Error('REGISTRY_UNAVAILABLE');
        const data=await response.json();
        const next=readAgencyReviews(data.agencies);
        if(!controller.signal.aborted){setRows(next);setStatus('ready');}
      }catch{if(!controller.signal.aborted)setStatus('unavailable');}
    };
    const changed=()=>{setStatus('loading');setRefresh(value=>value+1);};
    window.addEventListener('marketplace-agency-registered',changed);
    void load();
    return()=>{controller.abort();window.removeEventListener('marketplace-agency-registered',changed);};
  },[refresh]);
  const search=query.trim().toLocaleLowerCase();
  const visible=rows.filter(row=>(filter==='all'||row.stage===filter)&&(!search||[row.id,row.name||''].some(text=>text.toLocaleLowerCase().includes(search))));
  return <main className={s.shell}>
    <Link href="/admin?view=companies&scope=all">← Master Dashboard</Link>
    <h1>প্রতিষ্ঠান নিবন্ধন ও পর্যালোচনা · Organization review</h1>
    <p>নিবন্ধন → প্রশাসনিক অনুমোদন → সেটআপ → অনুমোদিত onboarding → workspace access। প্রতিটি অনুমোদন আলাদা; এই পৃষ্ঠা কোনো এজেন্সি স্বয়ংক্রিয়ভাবে চালু করে না।</p>
    <CentralAgencyRegistry readOnly={registrationReadOnly}/>
    <section aria-label="Agency review queue">
      <h2>পর্যালোচনার তালিকা · Review queue</h2>
      <div className={s.filters}>
        <label>খুঁজুন · Search <input value={query} maxLength={120} onChange={event=>setQuery(event.target.value)}/></label>
        <label>অবস্থা · Stage <select value={filter} onChange={event=>setFilter(event.target.value)}>
          <option value="all">সব · All</option><option value="approval-pending">Approval pending</option><option value="setup-required">Setup required</option><option value="access-review">Access review</option><option value="unconfirmed">Unconfirmed</option>
        </select></label>
        <button type="button" disabled={status==='loading'} onClick={()=>{setStatus('loading');setRefresh(value=>value+1);}}>হালনাগাদ · Refresh</button>
      </div>
      {status==='loading'&&<p role="status">তালিকা আনা হচ্ছে… · Loading registry…</p>}
      {status==='unavailable'&&<p role="alert">বর্তমান তালিকা নিশ্চিত করা যায়নি। আবার হালনাগাদ করুন। · Registry unavailable; no status or access is assumed.</p>}
      {status==='ready'&&<AgencyReviewList rows={visible}/>}
    </section>
  </main>;
}
