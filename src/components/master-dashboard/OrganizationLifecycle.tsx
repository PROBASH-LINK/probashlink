'use client';

import {useState,type FormEvent} from 'react';
import GovernanceVerification from './GovernanceVerification';
import OrganizationRoleAssignments from './OrganizationRoleAssignments';
import s from './agency-dashboard.module.css';

type Workspace={phase:'pending'|'approved'|'provisioned'|'active';name:string;registration:string;accent:string|null;
  ownerAssigned:boolean;canDelegate:boolean;teamSize:number;routingReady:boolean;assuranceReady:boolean};

export default function OrganizationLifecycle({agency,master=false,writable,language='bn'}:{
  agency:string;master?:boolean;writable:boolean;language?:'bn'|'en';
}){
  const [workspace,setWorkspace]=useState<Workspace|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  const url='/api/marketplace/organization?'+new URLSearchParams(master?{agency,scope:'master'}:{agency});
  async function send(action='read',values:Record<string,FormDataEntryValue|null>={}){
    if(busy||(!writable&&action!=='read'))return;
    setBusy(true);
    setNotice('');
    try{
      const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(10000),
        ...(action==='read'?{}:{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...values})})});
      if(!response.ok){
        if(response.status===403)setNotice(t('এই কাজের অনুমতি নেই। পরিবর্তনের জন্য দুই ধাপে যাচাইকৃত সেশন প্রয়োজন।','Permission denied. Changes require a session verified with two factors.'));
        else if(response.status===409)setNotice(t('এই ধাপের শর্ত পূরণ হয়নি বা অবস্থা বদলেছে। আবার লোড করুন।','Stage prerequisites are unmet or the state changed. Reload the status.'));
        else setNotice(t('ওয়ার্কস্পেসের অবস্থা নিশ্চিত করা যায়নি।','Could not verify workspace status.'));
        setWorkspace(null);
        return;
      }
      setWorkspace(await response.json());
      if(master&&action==='profile')window.dispatchEvent(new Event('marketplace-agency-registered'));
      if(action!=='read')setNotice(t('পরিবর্তন সংরক্ষিত।','Change saved.'));
    }catch{
      setWorkspace(null);
      setNotice(t('ওয়ার্কস্পেসের অবস্থা নিশ্চিত করা যায়নি।','Could not verify workspace status.'));
    }finally{setBusy(false);}
  }
  function submit(event:FormEvent<HTMLFormElement>,fields:string[]){
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const action=data.get('action');
    if(typeof action==='string')void send(action,Object.fromEntries(fields.map(field=>[field,data.get(field)])));
  }
  const phases={pending:t('অনুমোদন বাকি','Pending approval'),approved:t('অনুমোদিত','Approved'),
    provisioned:t('ওয়ার্কস্পেস প্রস্তুত','Workspace provisioned'),active:t('সক্রিয়','Active')};
  return <details onToggle={event=>{if(event.currentTarget.open&&!workspace&&!notice)void send();}}>
    <summary>{t('প্রতিষ্ঠান ও ওয়ার্কস্পেস পরিচালনা','Manage organization and workspace')}</summary>
    <div className={s.lifecycle}>
      <button className={s.secondary} type="button" disabled={busy} onClick={()=>void send()}>{t('অবস্থা দেখুন','Refresh status')}</button>
      {workspace&&<>
        <p>{phases[workspace.phase]} · {t('সক্রিয় সদস্য','Active members')} {workspace.teamSize}</p>
        {workspace.phase==='active'&&!workspace.routingReady&&<p>{t('লিডের জন্য সংযোগ যাচাই বাকি।','Lead routing is awaiting connection verification.')}</p>}
        {workspace.canDelegate&&!workspace.assuranceReady&&
          <GovernanceVerification language={language} onVerified={()=>void send()}/>}
        {workspace.canDelegate&&workspace.assuranceReady&&workspace.phase==='active'&&
          <OrganizationRoleAssignments agency={agency} master={master} language={language} writable={writable}/>}
        {master&&writable&&workspace.assuranceReady&&workspace.phase==='pending'&&<button className={s.primary} type="button" disabled={busy} onClick={()=>void send('approve')}>{t('অনুমোদন দিন','Approve')}</button>}
        {master&&writable&&workspace.assuranceReady&&workspace.phase==='approved'&&<button className={s.primary} type="button" disabled={busy} onClick={()=>void send('provision')}>{t('ওয়ার্কস্পেস তৈরি করুন','Provision workspace')}</button>}
        {writable&&workspace.canDelegate&&workspace.assuranceReady&&['provisioned','active'].includes(workspace.phase)&&<>
          <form key={JSON.stringify([workspace.name,workspace.registration,workspace.accent])} onSubmit={event=>submit(event,['name','registration','accent'])}>
            <input type="hidden" name="action" value="profile"/>
            <label>{t('প্রতিষ্ঠানের নাম','Organization name')}<input name="name" required maxLength={120} defaultValue={workspace.name}/></label>
            <label>{t('লাইসেন্স বা নিবন্ধন নম্বর','License or registration number')}<input name="registration" maxLength={80} defaultValue={workspace.registration}/></label>
            <label>{t('ব্র্যান্ডের রং','Brand accent')}<input name="accent" type="color" defaultValue={workspace.accent??'#27d3ef'}/></label>
            <button className={s.secondary} disabled={busy}>{t('প্রোফাইল সেভ করুন','Save profile')}</button>
          </form>
          {master&&<form onSubmit={event=>submit(event,['subject'])}>
            <input type="hidden" name="action" value="owner"/>
            <label>{t('যাচাইকৃত Owner অ্যাকাউন্ট UUID','Verified Owner account UUID')}<input name="subject" required minLength={36} maxLength={36}/></label>
            <button className={s.secondary} disabled={busy}>{workspace.ownerAssigned?t('Owner সদস্যপদ নবায়ন','Renew Owner access'):t('Owner নিয়োগ করুন','Assign Owner')}</button>
          </form>}
          {master&&workspace.phase==='provisioned'&&workspace.ownerAssigned&&workspace.accent&&
            <button className={s.primary} type="button" disabled={busy} onClick={()=>void send('activate')}>{t('ওয়ার্কস্পেস সক্রিয় করুন','Activate workspace')}</button>}
          {workspace.phase==='active'&&<form onSubmit={event=>submit(event,['subject'])}>
            <label>{t('যাচাইকৃত সদস্য অ্যাকাউন্ট UUID','Verified member account UUID')}<input name="subject" required minLength={36} maxLength={36}/></label>
            <label>{t('সদস্যপদের কাজ','Membership action')}<select name="action">
              <option value="admin">{t('Admin প্রবেশাধিকার দিন','Grant Admin access')}</option>
              <option value="staff">{t('Staff প্রবেশাধিকার দিন','Grant Staff access')}</option>
              <option value="revoke">{t('প্রবেশাধিকার বাতিল করুন','Revoke access')}</option>
            </select></label>
            <button className={s.secondary} disabled={busy}>{t('সদস্যপদ পরিবর্তন করুন','Update membership')}</button>
          </form>}
        </>}
      </>}
      {busy&&<p role="status">{t('যাচাই হচ্ছে…','Checking workspace…')}</p>}
      {notice&&<p role="status">{notice}</p>}
    </div>
  </details>;
}
