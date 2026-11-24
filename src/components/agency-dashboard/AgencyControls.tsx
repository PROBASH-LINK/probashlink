'use client';

import {useState, type ReactNode} from 'react';
import {useCentralData, type DenialHandler} from '@/components/central-dashboard/use-central-data';
import {text, type Copy, type Language} from '@/components/central-dashboard/central-ui';
import {RequestState} from '@/components/central-dashboard/CentralSections';
import {isPermissionKey, rolePermissionCeilings, type PermissionKey} from '@/lib/access-control/registry';
import {staffRoles, type StaffRole, type AgencyRow, type AgencyStaffDetail} from '@/lib/agency-dashboard/contract';
import {roleNames} from '@/lib/access-control/administration';
import {localDate, recordLabel, statusName, type Assignment} from './presentation';
import s from './agency-dashboard.module.css';

export type MutationResult = 'saved'|'denied'|'stale'|'unavailable'|'invitationRequired'|'invitationPending'|'roleInactive'|'alreadyActive'|'paused';
export const results:Record<MutationResult,Copy> = {
  saved:['Change saved.','পরিবর্তন সংরক্ষিত হয়েছে।'],
  denied:['The change was denied. Current access has been rechecked.','এই পরিবর্তনের অনুমতি নেই। বর্তমান অনুমতি আবার যাচাই করা হয়েছে।'],
  invitationRequired:['Activation requires a current accepted invitation from you.','ভূমিকা সক্রিয় করতে আপনার পাঠানো একটি বৈধ ও গৃহীত আমন্ত্রণ প্রয়োজন।'],
  invitationPending:['An invitation is awaiting the recipient’s decision.','আমন্ত্রণটি কর্মীর সিদ্ধান্তের অপেক্ষায় আছে।'],
  roleInactive:['The underlying platform role is inactive.','প্ল্যাটফর্মে সংশ্লিষ্ট ভূমিকা নিষ্ক্রিয় আছে।'],
  alreadyActive:['This staff role is already active.','কর্মীর এই ভূমিকা ইতিমধ্যে সক্রিয়।'],
  paused:['Task changes are paused in this workspace.','এই কর্মক্ষেত্রে কাজ হালনাগাদ আপাতত বন্ধ আছে।'],
  stale:['The record changed. Review its current values before trying again.','রেকর্ডটি বদলেছে। আবার চেষ্টা করার আগে বর্তমান তথ্য যাচাই করুন।'],
  unavailable:['The result could not be confirmed. Check the refreshed record.','পরিবর্তনের ফল নিশ্চিত করা যায়নি। হালনাগাদ রেকর্ডটি যাচাই করুন।'],
};

const workflowResults:Record<string,MutationResult>={INVITATION_REQUIRED:'invitationRequired',INVITATION_PENDING:'invitationPending',
  ROLE_INACTIVE:'roleInactive',ALREADY_ACTIVE:'alreadyActive',AGENCY_WRITES_PAUSED:'paused',AGENCY_WORKFLOW_PAUSED:'paused'};
type Command = {path:string;body:Record<string,unknown>;validate?:(data:Record<string,unknown>)=>boolean};
export function Confirm({command,language,children,cancel,done}: {
  command:Command;language:Language;children:ReactNode;cancel:()=>void;done:(outcome:MutationResult)=>void;
}) {
  const [busy,setBusy]=useState(false);
  async function save() {
    if(busy)return;
    setBusy(true);
    try{
      const res=await fetch('/api/agency-admin/'+command.path,{method:'POST',credentials:'same-origin',
        headers:{'content-type':'application/json'},body:JSON.stringify({...command.body,confirmed:true})});
      const data=await res.json();
      if(res.ok && data?.ok===true && (!command.validate || command.validate(data)))done('saved');
      else if(!res.ok&&typeof data?.error==='string'&&Object.hasOwn(workflowResults,data.error))done(workflowResults[data.error]);
      else if(res.status===409)done('stale');
      else if(res.status===401 || res.status===403)done('denied');
      else done('unavailable');
    }catch{done('unavailable');}
    finally{setBusy(false);}
  }
  return <div className={s.confirm} role="group" aria-label={text(language,['Confirm change','পরিবর্তন নিশ্চিত করুন'])}>
    {children}<div className={s.actions}><button type="button" disabled={busy} onClick={save}>
      {text(language,busy?['Saving…','সংরক্ষণ হচ্ছে…']:['Confirm change','পরিবর্তন নিশ্চিত করুন'])}</button>
      <button type="button" disabled={busy} onClick={cancel}>{text(language,['Cancel','বাতিল'])}</button></div></div>;
}

export function TaskChange({row,agencyId,language,done}: {row:AgencyRow;agencyId:string;language:Language;done:(r:MutationResult)=>void}) {
  const action=row.action;
  const [next,setNext]=useState(action?.current??'');
  const [review,setReview]=useState(false);
  if(!action || action.kind!=='status' || !action.options.length)return null;
  if(review)return <Confirm language={language} done={done} cancel={()=>setReview(false)} command={{path:'tasks/status',
    body:{agency:agencyId,id:row.id,status:next,expected:action.revision,version:action.version},
    validate:data=>data.id===row.id && data.agencyId===agencyId && data.status===next}}>
    <strong>{recordLabel(row.label,language)}</strong><p>{statusName(action.current,language)} → {statusName(next,language)}</p>
  </Confirm>;
  return <div className={s.actions}><label>{text(language,['Task status','কাজের অবস্থা'])}
    <select value={next} onChange={e=>setNext(e.target.value)}>
      <option value={action.current} disabled>{statusName(action.current,language)}</option>
      {action.options.filter(v=>v!==action.current).map(v=><option key={v} value={v}>{statusName(v,language)}</option>)}</select></label>
    <button disabled={next===action.current} onClick={()=>setReview(true)}>{text(language,['Review change','পরিবর্তন পর্যালোচনা'])}</button></div>;
}

type Member = AgencyStaffDetail;
function memberFrom(input:unknown,agencyId:string,id:string):Member|null {
  if(!input || typeof input!=='object')return null;
  const m=input as Member;
  if(m.agencyId!==agencyId||m.staffId!==id||!m.label||typeof m.manageable!=='boolean'||typeof m.canAssign!=='boolean'||
    typeof m.canRevoke!=='boolean'||typeof m.canInvite!=='boolean'||!/^[a-f0-9]{64}$/.test(m.revision)||
    !Array.isArray(m.grants)||!Array.isArray(m.invitations)||!m.assignable||typeof m.assignable!=='object')return null;
  if(m.grants.some(g=>!staffRoles.includes(g.role)||!Array.isArray(g.permissions)||!g.permissions.every(isPermissionKey)||
    !Array.isArray(g.effectivePermissions)||!g.effectivePermissions.every(isPermissionKey)))return null;
  if(m.invitations.some(v=>!staffRoles.includes(v.role)||typeof v.canFulfill!=='boolean'||
    typeof v.issuedByMe!=='boolean'||!['pending','accepted','declined','fulfilled','expired'].includes(v.state)||!Number.isFinite(Date.parse(v.createdAt))))return null;
  return m;
}
export function Keys({values,language}:{values:readonly string[];language:Language}) {
  return values.length?<ul className={s.keys}>{values.map(k=><li key={k}><code>{k}</code></li>)}</ul>:<span>{text(language,['None','কোনোটিই নেই'])}</span>;
}
function GrantEditor({member,assignment,role,language,done}: {member:Member;assignment:Assignment;role:StaffRole;language:Language;done:(r:MutationResult)=>void}) {
  const existing=member.grants.find(g=>g.role===role);
  const before=existing?.permissions??[];
  const ceiling=rolePermissionCeilings[role];
  const offered=member.assignable[role]??[];
  const keys=Array.isArray(offered)?offered.filter(k=>isPermissionKey(k)&&ceiling.includes(k)&&assignment.permissions.includes(k)):[];
  const canWrite=member.manageable&&member.canAssign&&assignment.permissions.includes('staff.access.assign');
  const canRemove=member.manageable&&member.canRevoke&&assignment.permissions.includes('staff.access.revoke');
  const [selection,setSelection]=useState<PermissionKey[]>(before);
  const [state,setState]=useState<'active'|'suspended'|'revoked'>(canWrite?'active':'suspended');
  const [review,setReview]=useState(false);
  const after=state==='active'?selection:[];
  const needsOffer=existing?.state!=='active'&&!member.invitations.some(i=>i.role===role&&i.state==='accepted'&&i.canFulfill);
  const removedKeys=before.some(k=>!selection.includes(k));
  const blocked=state==='active'?(!canWrite || needsOffer || (removedKeys&&!canRemove) || before.some(k=>!keys.includes(k))):(!canRemove||!existing);
  const unchanged=existing?.state===state&&before.length===after.length&&after.every(k=>before.includes(k));
  if(!canWrite&&!canRemove)return null;
  if(review)return <Confirm language={language} done={done} cancel={()=>setReview(false)} command={{path:'staff/access',
    body:{agency:assignment.agencyId,id:member.staffId,role,state,permissions:after,expected:member.revision},validate:data=>data.code==='OK'}}>
    <strong>{recordLabel(member.label,language)} · {roleNames[role]} · {assignment.name}</strong>
    <p>{existing?statusName(existing.state,language):text(language,['Unassigned','বরাদ্দ নেই'])} → {statusName(state,language)}</p>
    <h5>{text(language,['Before','আগে'])}</h5><Keys values={before} language={language}/>
    <h5>{text(language,['After','পরে'])}</h5><Keys values={after} language={language}/>
  </Confirm>;
  return <div className={s.editor}>
    <label>{text(language,['Decision','সিদ্ধান্ত'])}<select value={state} onChange={e=>setState(e.target.value as typeof state)}>
      <option value="active" disabled={!canWrite}>{text(language,['Activate or update','সক্রিয় বা হালনাগাদ'])}</option>
      <option value="suspended" disabled={!canRemove||!existing}>{text(language,['Suspend access','প্রবেশাধিকার স্থগিত করুন'])}</option>
      <option value="revoked" disabled={!canRemove||!existing}>{text(language,['Revoke access','প্রবেশাধিকার প্রত্যাহার করুন'])}</option>
    </select></label>
    {state==='active'&&canWrite&&<fieldset><legend>{text(language,['Delegated permissions','অর্পিত অনুমতি'])}</legend>
      <div className={s.checks}>{keys.map(k=><label key={k}><input type="checkbox" checked={selection.includes(k)} disabled={!canRemove&&before.includes(k)}
        onChange={()=>setSelection(p=>p.includes(k)?p.filter(v=>v!==k):[...p,k])}/>{k}</label>)}</div></fieldset>}
    {needsOffer&&state==='active'&&<p>{text(language,['Activation requires an accepted invitation that you issued for this role.','এই ভূমিকা সক্রিয় করতে আপনার পাঠানো আমন্ত্রণটি কর্মীর গ্রহণ করা আবশ্যক।'])}</p>}
    {blocked && state==='active' && before.some(k=>!keys.includes(k)) && <p>{text(language,['This grant contains permissions outside your delegation.','এই বরাদ্দের কিছু অনুমতি আপনার অর্পণ ক্ষমতার বাইরে।'])}</p>}
    <div><button type="button" disabled={blocked||unchanged} onClick={()=>setReview(true)}>{text(language,['Review change','পরিবর্তন পর্যালোচনা'])}</button></div>
  </div>;
}
function Invite({member,assignment,role,language,done}: {member:Member;assignment:Assignment;role:StaffRole;language:Language;done:(r:MutationResult)=>void}) {
  const [review,setReview]=useState(false);
  if(!member.manageable||!member.canInvite||!assignment.permissions.includes('staff.access.assign')||
    member.grants.some(g=>g.role===role&&g.state==='active')||
    member.invitations.some(i=>i.role===role&&i.issuedByMe&&['pending','accepted'].includes(i.state)))return null;
  if(review)return <Confirm language={language} done={done} cancel={()=>setReview(false)} command={{path:'staff/invite',
    body:{agency:assignment.agencyId,id:member.staffId,role,expected:member.revision},validate:data=>data.code==='OK'}}>
      <strong>{text(language,['In-app role invitation','অ্যাপের ভেতরে ভূমিকার আমন্ত্রণ'])}</strong>
      <p>{assignment.name} · {recordLabel(member.label,language)} · {roleNames[role]}</p>
      <p>{text(language,['After the recipient accepts, review and confirm the permissions to activate this role.','কর্মী আমন্ত্রণ গ্রহণের পর অনুমতি পর্যালোচনা করে ভূমিকা সক্রিয় করুন।'])}</p></Confirm>;
  return <div><button type="button" onClick={()=>setReview(true)}>{text(language,['Review invitation','আমন্ত্রণ পর্যালোচনা'])}</button></div>;
}
function MemberDetails({member,assignment,language,done}: {member:Member;assignment:Assignment;language:Language;done:(r:MutationResult)=>void}) {
  const [role,setRole]=useState<StaffRole>('finance_staff');
  return <div className={s.editor}><h4>{recordLabel(member.label,language)}</h4>
    {member.grants.length?member.grants.map(g=><details key={g.role}><summary>{roleNames[g.role]} · {statusName(g.state,language)}</summary>
      <p>{text(language,['Effective permissions','কার্যকর অনুমতি'])}</p><Keys values={g.effectivePermissions} language={language}/>
      {g.expiresAt&&<p>{text(language,['Expires in Dhaka time','মেয়াদ শেষ (ঢাকা)'])} · {localDate(g.expiresAt,language)}</p>}</details>):
      member.manageable&&<p>{text(language,['No delegated staff roles.','কোনো স্টাফ ভূমিকা বরাদ্দ নেই।'])}</p>}
    {member.invitations.length>0&&<div><h5>{text(language,['Role invitations','ভূমিকার আমন্ত্রণ'])}</h5>
      <ul className={s.notes}>{member.invitations.map(i=><li key={i.id}>{roleNames[i.role]} · {statusName(i.state,language)}{i.issuedByMe&&' · '+text(language,['Issued by you','আপনার পাঠানো'])} · <time dateTime={i.createdAt}>{localDate(i.createdAt,language)}</time></li>)}</ul></div>}
    {!member.manageable&&<p>{text(language,['Staff access administration is unavailable for this roster entry.','এই কর্মীর জন্য প্রবেশাধিকার পরিচালনা করা যাচ্ছে না।'])}</p>}
    {member.manageable && (member.canAssign||member.canRevoke||member.canInvite) && <>
      <label>{text(language,['Staff role','কর্মীর ভূমিকা'])}<select value={role} onChange={e=>setRole(e.target.value as StaffRole)}>
        {staffRoles.map(r=><option key={r} value={r}>{roleNames[r]}</option>)}</select></label>
      <Invite key={'invite'+role+member.revision} member={member} assignment={assignment} role={role} language={language} done={done}/>
      <GrantEditor key={role+member.revision} member={member} assignment={assignment} role={role} language={language} done={done}/>
    </>}
  </div>;
}
export function StaffMember({id,assignment,language,revision,denied,done}: {id:string;assignment:Assignment;language:Language;revision:number;
  denied:DenialHandler;done:(r:MutationResult)=>void}) {
  const path='/api/agency-admin/staff/member?'+new URLSearchParams({agency:assignment.agencyId,id});
  const result=useCentralData(path,revision,denied);
  const member=result?.status===200?memberFrom(result.data,assignment.agencyId,id):null;
  return !result?<RequestState state="loading" language={language}/>:!member?<RequestState language={language}
    state={result.status===401?'signedOut':result.status===403?'denied':'unavailable'}/>:<MemberDetails key={member.staffId+member.revision} member={member} assignment={assignment} language={language} done={done}/>;
}
