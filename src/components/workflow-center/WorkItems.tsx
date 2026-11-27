import type {WorkflowAction,WorkflowTask,WorkflowHistory,WorkflowRecipient,WorkflowReminder} from '@/lib/workflow-center/contract';
import {text,formatDate,name,type Language} from './presentation';
import {actionLabel,reasonLabel} from './labels';
import skin from '@/components/audit-center/audit-center.module.css';
import s from './workflow.module.css';

export function Facts({rows}:{rows:[string,string|number|null|undefined][]}){
  return <dl className={s.facts}>{rows.filter(([,value])=>value!==null&&value!==undefined).map(([title,value])=><div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}</dl>;
}
export function TaskCard({item,asOf,language:l,write,action}:{item:WorkflowTask;asOf:string;language:Language;write:boolean;action:(a:WorkflowAction)=>void}){
  const due=Boolean(item.dueAt&&Date.parse(item.dueAt)<Date.parse(asOf)&&!['completed','cancelled','rejected'].includes(item.status));
  return <li className={s.card} data-task-id={item.id}><div className={skin.scopeLine}><h3>{item.taskCode?name(item.taskCode,l):name(item.module,l)} · {text(l,['Task','কাজ'])}</h3>
    <span className={s.badge}>{name(item.status,l)}</span></div>
    <div className={s.actions}><span className={s.badge} data-priority={item.priority}>{text(l,['Priority','অগ্রাধিকার'])} · {name(item.priority,l)}</span>
      {due&&<strong className={s.overdue}>{name('overdue',l)}</strong>}{item.escalated&&<strong>{text(l,['Escalated','ঊর্ধ্বতনকে জানানো হয়েছে'])}</strong>}</div>
    <Facts rows={[[text(l,['Agency','এজেন্সি']),item.agencyId],[text(l,['Assigned to','দায়িত্বপ্রাপ্ত']),item.assigneeId],[text(l,['Assigned role','অর্পিত ভূমিকা']),name(item.assigneeRole,l)],
      [text(l,['Due in Dhaka','ঢাকায় নির্ধারিত সময়']),item.dueAt?formatDate(item.dueAt,l):text(l,['No due date','সময় নির্ধারিত নেই'])]]}/>
    <details><summary>{text(l,['Task details','কাজের বিস্তারিত'])}</summary>
      <Facts rows={[[text(l,['Task ID','কাজের আইডি']),item.id],[text(l,['Record reference','রেকর্ডের রেফারেন্স']),item.recordId],
        [text(l,['Source record','মূল রেকর্ড']),name(item.sourceState,l)],[text(l,['Version','সংস্করণ']),item.version],
        [text(l,['Requested by','অনুরোধকারী']),item.creatorId],[text(l,['Submitted by','জমা দিয়েছেন']),item.submittedBy],
        [text(l,['Verified by','যাচাইকারী']),item.verifiedBy],[text(l,['Decision by','সিদ্ধান্তদাতা']),item.decidedBy],
        [text(l,['Requested amount','অনুরোধকৃত পরিমাণ']),item.receipt?.amount],[text(l,['Cash account reference','নগদ হিসাবের রেফারেন্স']),item.receipt?.accountRef],
        [text(l,['Created','তৈরি হয়েছে']),formatDate(item.createdAt,l)],[text(l,['Last updated','সর্বশেষ পরিবর্তন']),formatDate(item.updatedAt,l)]]}/>
    </details>
    {write&&item.actions.length>0&&<div className={s.actions}>{item.actions.filter(key=>key!=='create').map(key=><button type="button" onClick={()=>action(key)} key={key}>{actionLabel(key,l)}</button>)}</div>}
  </li>;
}
export function HistoryCard({item,language:l}:{item:WorkflowHistory;language:Language}){
  return <li className={s.card}><h3>{actionLabel(item.action,l)}</h3><Facts rows={[[text(l,['Time in Dhaka','ঢাকার সময়']),formatDate(item.at,l)],
    [text(l,['Agency','এজেন্সি']),item.agencyId],[text(l,['Task ID','কাজের আইডি']),item.taskId],[text(l,['Module','বিভাগ']),name(item.module,l)],
    [text(l,['Actor','কার্যকারী']),item.actorId],[text(l,['Acting role','কার্যকারীর ভূমিকা']),name(item.actorRole,l)],
    [text(l,['Before','আগে']),item.previousStatus&&name(item.previousStatus,l)],[text(l,['After','পরে']),name(item.status,l)],
    [text(l,['Previous assignee','আগের দায়িত্বপ্রাপ্ত']),item.priorAssigneeId],[text(l,['Resulting assignee','বর্তমান দায়িত্বপ্রাপ্ত']),item.assigneeId],
    [text(l,['Decision reason','সিদ্ধান্তের কারণ']),item.reason&&reasonLabel(item.reason,l)],[text(l,['Version','সংস্করণ']),item.version],[text(l,['Request ID','অনুরোধের আইডি']),item.requestId]]}/></li>;
}
export function MemberCard({item,language:l,choose}:{item:WorkflowRecipient;language:Language;choose:()=>void}){
  return <li className={s.card}><h3>{item.label}</h3><span>{name(item.role,l)}</span><Facts rows={[[text(l,['Open tasks','চলমান কাজ']),item.workload.open],
    [text(l,['Overdue tasks','সময় পেরোনো কাজ']),item.workload.overdue],[text(l,['Completed tasks','সম্পন্ন কাজ']),item.workload.completed]]}/>
    <div><button type="button" onClick={choose}>{text(l,['View member tasks','কর্মীর কাজ দেখুন'])}</button></div></li>;
}
export function ReminderCard({item,language:l}:{item:WorkflowReminder;language:Language}){
  return <li className={s.card}><h3>{name(item.kind,l)}</h3><Facts rows={[[text(l,['Agency','এজেন্সি']),item.agencyId],[text(l,['Module','বিভাগ']),name(item.module,l)],
    [text(l,['Due in Dhaka','ঢাকায় নির্ধারিত সময়']),formatDate(item.dueAt,l)],[text(l,['Recipient role','প্রাপকের ভূমিকা']),name(item.recipientRole,l)],
    [text(l,['Status','অবস্থা']),name(item.status,l)],[text(l,['Priority','অগ্রাধিকার']),name(item.priority,l)],
    [text(l,['Reminder scope','স্মারকের পরিসর']),name(item.scope,l)],[text(l,['Delivery channel','প্রাপ্তির মাধ্যম']),name(item.delivery,l)],[text(l,['Official Meta readiness','অফিশিয়াল মেটার প্রস্তুতি']),item.metaBlocker&&name(item.metaBlocker,l)]]}/>
    {item.metaDraft?.state==='draft'&&item.metaDraft.purpose==='requested_followup'&&item.metaDraft.language==='bn'&&item.metaDraft.templateStatus==='provider_confirmation_required'&&
      <p className={s.muted}>{text(l,['Unsent WhatsApp draft · Requested follow-up in Bengali. Provider template confirmation is required before sending.',
        'হোয়াটসঅ্যাপের অপ্রেরিত খসড়া · অনুরোধকৃত ফলোআপ, ভাষা বাংলা। পাঠানোর আগে সেবাদাতার টেমপ্লেট নিশ্চিত করতে হবে।'])}</p>}</li>;
}
