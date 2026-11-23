import type {Copy,Language} from './presentation';
import {name,text} from './presentation';

const actions:Record<string,Copy>={
  create:['Create task','কাজ তৈরি'],reassign:['Reassign task','দায়িত্ব পুনর্বণ্টন'],accept:['Accept task','দায়িত্ব গ্রহণ'],start:['Start work','কাজ শুরু'],
  submit:['Submit for review','পর্যালোচনার জন্য জমা দিন'],correct:['Request correction','সংশোধন চান'],verify:['Verify payment','পরিশোধ যাচাই করুন'],
  approve:['Approve request','অনুমোদন করুন'],reject:['Reject request','প্রত্যাখ্যান করুন'],complete:['Complete task','কাজ সম্পন্ন করুন'],
  execute:['Post approved receipt','অনুমোদিত রসিদ পোস্ট করুন'],cancel:['Cancel task','কাজ বাতিল'],withdraw:['Withdraw request','অনুরোধ প্রত্যাহার'],
  escalate:['Escalate task','ঊর্ধ্বতন কর্মীকে জানান'],
};
export function actionLabel(key:string,language:Language){return actions[key]?text(language,actions[key]):name(key,language);}
const reasons:Record<string,Copy>={workload:['Workload','কাজের চাপ'],coverage:['Coverage','দায়িত্বে উপস্থিতি'],correction:['Correction','সংশোধন'],
  incomplete:['Incomplete information','অসম্পূর্ণ তথ্য'],duplicate:['Duplicate','সদৃশ রেকর্ড'],withdrawn:['Requester withdrawal','অনুরোধকারী প্রত্যাহার করেছেন'],other:['Other recorded reason','অন্যান্য কারণ']};
export const reasonLabel=(key:string,l:Language)=>reasons[key]?text(l,reasons[key]):key;

export const viewLabels:Record<string,Copy>={
  tasks:['All visible tasks','দৃশ্যমান কাজ'],mine:['My tasks','আমার কাজ'],team:['Team tasks','দলের কাজ'],approvals:['Pending approvals','অপেক্ষমাণ অনুমোদন'],
  submitted:['Submitted requests','জমা দেওয়া অনুরোধ'],overdue:['Overdue work','সময় পেরোনো কাজ'],corrections:['Correction requests','সংশোধনের অনুরোধ'],
  history:['Workflow history','কাজের ইতিহাস'],recipients:['Team workload','দলের কাজের পরিমাণ'],reminders:['Reminders & escalations','স্মারক ও ঊর্ধ্বতন অবগতি'],
};
