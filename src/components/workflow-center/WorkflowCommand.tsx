'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {workflowPriorities,workflowReasons,workflowTaskCodes,type WorkflowAction,type WorkflowCommand as Command,type WorkflowModule,type WorkflowPriority,type WorkflowRecipient,type WorkflowSource,type WorkflowTask} from '@/lib/workflow-center/contract';
import type {StaffReceiptOptions} from '@/lib/staff-dashboard/contract';
import {useCentralData} from '@/components/central-dashboard/use-central-data';
import {RequestState} from '@/components/central-dashboard/CentralSections';
import {money,partialPayment} from '@/components/staff-dashboard/ReceiptCreation';
import {Dialog} from '@/components/audit-center/AuditResults';
import {actionLabel,reasonLabel} from './labels';
import {noFilters,useWorkflowRead,type Viewer} from './read';
import {dhakaInstant,formatDate,name,text,type Language} from './presentation';
import {Facts} from './WorkItems';
import skin from '@/components/audit-center/audit-center.module.css';
import s from './workflow.module.css';

export type Intent={action:WorkflowAction;task?:WorkflowTask};
type Draft=Omit<Command,'requestId'|'confirmed'>;
type Props={scope:Viewer;intent:Intent;modules:WorkflowModule[];close:()=>void;done:(kind:'saved'|'denied'|'stale')=>void};
function Pages({value,more,set,language:l}:{value:number;more:boolean;set:(i:number)=>void;language:Language}){
  if(!value&&!more)return null;
  return <div className={s.actions}><button type="button" disabled={!value} onClick={()=>set(value-1)}>{text(l,['Previous options','আগের বিকল্প'])}</button>
    <button type="button" disabled={!more} onClick={()=>set(value+1)}>{text(l,['More options','আরও বিকল্প'])}</button></div>;
}
const requiredReasons=['reassign','correct','reject','cancel','withdraw','escalate'];
async function requestKey(scope:Viewer,draft:Draft){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([scope.userId,scope.role,scope.agency,draft])));
  return 'workflow-request:'+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export default function WorkflowCommand({scope,intent,modules,close,done}:Props){
  const l=scope.language,{task,action}=intent,create=action==='create';
  const [domain,setDomain]=useState<WorkflowModule|''>(task?.module??(modules.length===1?modules[0]:''));
  const [who,setWho]=useState(''),[record,setRecord]=useState(''),[priority,setPriority]=useState<WorkflowPriority>('normal');
  const [taskCode,setTaskCode]=useState('follow_up');
  const [due,setDue]=useState(''),[reason,setReason]=useState(''),[account,setAccount]=useState(''),[amount,setAmount]=useState('');
  const [recipientPage,setRecipientPage]=useState(0),[sourcePage,setSourcePage]=useState(0);
  const [review,setReview]=useState<{draft:Draft;member:string;record:string;account:string}|null>(null),[saving,setSaving]=useState(false),[message,setMessage]=useState('');
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>{controller.current?.abort();},[]);
  const finance=create&&domain==='finance',assignment=(create||action==='reassign')&&!finance;
  const recipients=useWorkflowRead(scope,'recipients',recipientPage,{...noFilters,module:domain},assignment&&Boolean(scope.agency&&domain));
  const sources=useWorkflowRead(scope,'sources',sourcePage,{...noFilters,module:domain},create&&Boolean(scope.agency&&domain&&domain!=='internal'));
  const receiptUrl=finance&&record&&scope.agency&&scope.role==='finance_staff'?'/api/staff-dashboard/receipts/options?'+new URLSearchParams({role:scope.role,agency:scope.agency,page:'0',q:record}):null;
  const receiptResult=useCentralData(receiptUrl,scope.revision);
  const receiptRaw=receiptResult?.data as StaffReceiptOptions|undefined;
  const receiptOptions=receiptResult?.status===200&&receiptRaw?.userId===scope.userId&&receiptRaw.role===scope.role&&receiptRaw.agencyId===scope.agency&&receiptRaw.available&&
    Array.isArray(receiptRaw.passports)&&Array.isArray(receiptRaw.accounts)?receiptRaw:null;
  const choices=(recipients.data?.items??[]).filter((v):v is WorkflowRecipient=>'workload' in v&&(!task||v.id!==task.assigneeId||v.role!==task.assigneeRole));
  const objects=(sources.data?.items??[]).filter((v):v is WorkflowSource=>'label' in v&&'module' in v&&v.module===domain);
  const member=choices.find(v=>v.id+'|'+v.role===who),passport=receiptOptions?.passports.find(v=>v.id===record);
  const ledger=receiptOptions?.accounts.find(v=>v.id===account),source=objects.find(v=>v.id===record);
  const needReason=requiredReasons.includes(action);
  function prepare(e:FormEvent){
    e.preventDefault();let draft:Draft;
    if(!scope.agency)return;
    if(create){
      if(!domain||!modules.includes(domain)||(!finance&&!member)||(domain!=='internal'&&!source))return;
      const when=due?dhakaInstant(due):null;if(due&&!when){setMessage('date');return;}
      draft={action,module:domain,priority,assigneeId:finance?scope.userId:member!.id,assigneeRole:finance?'finance_staff':member!.role,...(when?{dueAt:when}:{})};
      if(domain==='internal')draft.taskCode=taskCode;else{draft.recordId=record;draft.sourceRevision=source!.revision;}
      if(finance){
        if(!passport||!ledger||!partialPayment(money(amount),money(passport.due))){setMessage('amount');return;}
        draft.receipt={accountId:ledger.id,amount,revision:passport.revision};
      }
    }else{
      if(!task||task.agencyId!==scope.agency||!task.actions.includes(action))return;
      draft={action,id:task.id,version:task.version};
      if(action==='reassign'){
        if(!member)return;draft.assigneeId=member.id;draft.assigneeRole=member.role;
      }
    }
    if(needReason&&!workflowReasons.some(v=>v===reason))return;
    if(reason)draft.reason=reason;
    setMessage('');setReview({draft,member:finance?scope.userId:member?.label??'',record:passport?.label??source?.label??'',account:ledger?.label??''});
  }
  async function confirm(){
    if(!review||!scope.agency||controller.current)return;
    const operation=new AbortController();controller.current=operation;setSaving(true);setMessage('');
    try{
      const key=await requestKey(scope,review.draft);if(operation.signal.aborted)return;
      const id=sessionStorage.getItem(key)||crypto.randomUUID();sessionStorage.setItem(key,id);
      const res=await fetch('/api/workflow-center',{method:'POST',credentials:'same-origin',cache:'no-store',signal:operation.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({role:scope.role,agency:scope.agency,expectedUserId:scope.userId,command:{...review.draft,requestId:id,confirmed:true}})});
      const ack=await res.json().catch(()=>null);if(operation.signal.aborted)return;
      if(res.ok&&ack?.ok===true&&typeof ack.id==='string'&&Number.isInteger(ack.version)&&typeof ack.status==='string'&&(!task||ack.id===task.id)){
        sessionStorage.removeItem(key);done('saved');return;
      }
      if([400,401,403,404,409,422].includes(res.status)){
        sessionStorage.removeItem(key);
        if([401,403].includes(res.status)){done('denied');return;}
        if([404,409].includes(res.status)){done('stale');return;}
        setReview(null);setMessage('invalid');return;
      }
      setMessage('uncertain');
    }catch{if(!operation.signal.aborted)setMessage('uncertain');}
    finally{if(!operation.signal.aborted){controller.current=null;setSaving(false);}}
  }
  const errorCopy:Record<string,readonly[string,string]>={date:['Select a valid Dhaka date and time.','ঢাকার বৈধ তারিখ ও সময় বেছে নিন।'],
    amount:['Enter a positive partial amount below the current due.','বর্তমান বকেয়ার চেয়ে কম ধনাত্মক আংশিক পরিমাণ দিন।'],
    invalid:['The request was rejected. Check the current options.','অনুরোধ গৃহীত হয়নি। বর্তমান বিকল্পগুলো দেখুন।'],
    uncertain:['The result could not be confirmed. Retry the same request to verify it.','ফল নিশ্চিত হয়নি। যাচাই করতে একই অনুরোধ আবার চেষ্টা করুন।']};
  const noRecords=text(l,['No eligible source records.','উপযুক্ত মূল রেকর্ড পাওয়া যায়নি।']);
  return <Dialog title={review?text(l,['Confirm workflow action','কাজের সিদ্ধান্ত নিশ্চিত করুন']):actionLabel(action,l)} close={()=>{if(!saving)close();}} closeLabel={text(l,['Cancel','বাতিল'])}>
    {review?<><Facts rows={[[text(l,['Action','করণীয়']),actionLabel(action,l)],[text(l,['Agency','এজেন্সি']),scope.agency],
      [text(l,['Acting role','কার্যকারীর ভূমিকা']),name(scope.role,l)],[text(l,['Task ID','কাজের আইডি']),task?.id],
      [text(l,['Current version','বর্তমান সংস্করণ']),task?.version],[text(l,['Current status','বর্তমান অবস্থা']),task&&name(task.status,l)],
      [text(l,['Module','বিভাগ']),domain&&name(domain,l)],[text(l,['Previous assignee','আগের দায়িত্বপ্রাপ্ত']),action==='reassign'?task?.assigneeId:null],
      [text(l,['New assignee','নতুন দায়িত্বপ্রাপ্ত']),review.member||null],[text(l,['New assignee role','নতুন দায়িত্বপ্রাপ্তের ভূমিকা']),review.draft.assigneeRole&&name(review.draft.assigneeRole,l)],
      [text(l,['Source record','মূল রেকর্ড']),review.record||task?.recordId],[text(l,['Task purpose','কাজের উদ্দেশ্য']),review.draft.taskCode&&name(review.draft.taskCode,l)],[text(l,['Priority','অগ্রাধিকার']),review.draft.priority&&name(review.draft.priority,l)],
      [text(l,['Due in Dhaka','ঢাকায় নির্ধারিত সময়']),review.draft.dueAt&&formatDate(review.draft.dueAt,l)],
      [text(l,['Reason','কারণ']),review.draft.reason&&reasonLabel(review.draft.reason,l)],[text(l,['Cash account','নগদ হিসাব']),review.account||task?.receipt?.accountRef],
      [text(l,['Amount (BDT)','পরিমাণ (টাকা)']),review.draft.receipt?.amount??task?.receipt?.amount]]}/>
      {finance&&<p>{text(l,['This creates a request for a partial cash receipt. Verification, approval and posting use separate workflow actions.','এতে আংশিক নগদ রসিদের অনুরোধ তৈরি হবে। যাচাই, অনুমোদন ও পোস্টিং পৃথক ধাপে হবে।'])}</p>}
      {action==='execute'&&<p>{text(l,['Confirmation submits the approved payment to the receipt ledger.','নিশ্চিত করলে অনুমোদিত পরিশোধটি রসিদ খতিয়ানে পোস্ট হবে।'])}</p>}
      <div className={s.actions}>
        <button disabled={saving} type="button" className={skin.primary} onClick={confirm}>{text(l,saving?['Saving…','সংরক্ষণ হচ্ছে…']:['Confirm action','সিদ্ধান্ত নিশ্চিত করুন'])}</button></div></>:
      <form className={s.command} onSubmit={prepare}>
        {create&&<label>{text(l,['Task module','কাজের বিভাগ'])}<select required value={domain} onChange={e=>{setDomain(e.target.value as WorkflowModule);setWho('');setRecord('');setAccount('');setSourcePage(0);setRecipientPage(0);}}>
          <option value="">{text(l,['Choose module','বিভাগ বেছে নিন'])}</option>{modules.map(v=><option key={v} value={v}>{name(v,l)}</option>)}</select></label>}
        {create&&domain==='internal'&&<label>{text(l,['Task purpose','কাজের উদ্দেশ্য'])}<select value={taskCode} onChange={e=>setTaskCode(e.target.value)}>
          {workflowTaskCodes.map(v=><option value={v} key={v}>{name(v,l)}</option>)}</select></label>}
        {assignment&&domain&&<>{!recipients.data?<RequestState state={recipients.state} language={l}/>:!choices.length?<p role="status">{text(l,['No eligible assignees in this selection.','এই পরিসরে উপযুক্ত দায়িত্বপ্রাপ্ত নেই।'])}</p>:<label>{text(l,['Assignee','দায়িত্বপ্রাপ্ত'])}
          <select required value={who} onChange={e=>setWho(e.target.value)}><option value="">{text(l,['Choose staff member','কর্মী বেছে নিন'])}</option>
            {choices.map(v=><option key={v.id+'|'+v.role} value={v.id+'|'+v.role}>{v.label} · {name(v.role,l)}</option>)}</select></label>}
          <Pages value={recipientPage} more={recipients.data?.hasMore===true} language={l} set={n=>{setWho('');setRecipientPage(n);}}/></>}
        {create&&domain&&domain!=='internal'&&<>
          {!sources.data?<RequestState state={sources.state} language={l}/>:sources.data.state==='denied'||sources.data.state==='unavailable'?
            <RequestState state={sources.data.state} language={l}/>:!objects.length?<p role="status">{noRecords}</p>:
            <label>{text(l,finance?['Assigned applicant','অর্পিত আবেদনকারী']:['Source record','মূল রেকর্ড'])}<select required value={record} onChange={e=>{setRecord(e.target.value);setAccount('');}}>
              <option value="">{text(l,['Choose record','রেকর্ড বেছে নিন'])}</option>{objects.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select></label>}
          <Pages value={sourcePage} more={sources.data?.hasMore===true} language={l} set={n=>{setRecord('');setAccount('');setSourcePage(n);}}/>
          {finance&&record&&(!receiptOptions?<RequestState language={l} state={!receiptResult?'loading':receiptResult.status===403?'denied':'unavailable'}/>:!passport?
            <p role="status">{text(l,['A partial cash receipt is unavailable for this record.','এই রেকর্ডের জন্য আংশিক নগদ রসিদ পাওয়া যাচ্ছে না।'])}</p>:<>
            <p>{text(l,['Current due (BDT)','বর্তমান বকেয়া (টাকা)'])} · {passport.due}</p>
            <label>{text(l,['Cash account','নগদ হিসাব'])}<select required value={account} onChange={e=>setAccount(e.target.value)}><option value="">{text(l,['Choose account','হিসাব বেছে নিন'])}</option>
              {receiptOptions.accounts.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
            <label>{text(l,['Partial payment (BDT)','আংশিক পরিশোধ (টাকা)'])}<input required inputMode="decimal" value={amount} maxLength={14} onChange={e=>setAmount(e.target.value)}/></label>
          </>)}</>}
        {create&&<><label>{text(l,['Priority','অগ্রাধিকার'])}<select value={priority} onChange={e=>setPriority(e.target.value as WorkflowPriority)}>
          {workflowPriorities.map(v=><option key={v} value={v}>{name(v,l)}</option>)}</select></label><label>{text(l,['Due date and time (Dhaka)','নির্ধারিত তারিখ ও সময় (ঢাকা)'])}
          <input type="datetime-local" value={due} onChange={e=>setDue(e.target.value)}/></label></>}
        {needReason&&<label>{text(l,['Decision reason','সিদ্ধান্তের কারণ'])}<select required value={reason} onChange={e=>setReason(e.target.value)}>
          <option value="">{text(l,['Choose reason','কারণ বেছে নিন'])}</option>{workflowReasons.map(v=><option key={v} value={v}>{reasonLabel(v,l)}</option>)}</select></label>}
        <div className={s.actions}>
          <button type="submit" className={skin.primary} disabled={(create&&!domain)||(assignment&&!member)||(create&&domain!=='internal'&&!finance&&!source)||(finance&&(!passport||!ledger||!partialPayment(money(amount),money(passport.due))))||(needReason&&!reason)}>
            {text(l,['Review action','সিদ্ধান্ত পর্যালোচনা'])}</button></div>
      </form>}
    {message&&<p role="alert">{text(l,errorCopy[message])}</p>}
  </Dialog>;
}
