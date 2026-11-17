'use client';
import {useState,type FormEvent} from 'react';
import type {CentralCommand,CentralOrderRecord} from '@/lib/central-services/contracts';
import {workflowFields,workflowPatch} from './workflow-fields';
import s from './central-services.module.css';

export default function CentralWorkflowForm({order,disabled,onCommand}:{order:CentralOrderRecord;disabled:boolean;onCommand:(command:CentralCommand,payload:Record<string,unknown>)=>Promise<boolean>}){
 const fields=workflowFields[order.service];
 const [key,setKey]=useState(fields[0].key),[value,setValue]=useState(''),[day,setDay]=useState(''),[evidence,setEvidence]=useState(''),[error,setError]=useState('');
 const field=fields.find(x=>x.key===key)!;
 const blocked=disabled||!order.passportId||order.work.held;
 const rawReceipt=(order as CentralOrderRecord&{workflowReceipt?:{patch:Record<string,string|boolean|null>;evidenceReference:string;appliedAt:string}|null}).workflowReceipt;
 const receipt=rawReceipt&&rawReceipt.patch&&typeof rawReceipt.patch==='object'&&!Array.isArray(rawReceipt.patch)&&typeof rawReceipt.evidenceReference==='string'&&Number.isFinite(Date.parse(rawReceipt.appliedAt))?rawReceipt:null;
 async function submit(event:FormEvent){
  event.preventDefault();setError('');
  try{
   if(!order.passportId)throw Error('আগে অনুমোদিত Medical entry দিয়ে এই আবেদন Passport List-এর সঙ্গে যুক্ত করুন।');
   if(evidence.trim().length<5)throw Error('এই পাসপোর্টের কাজের যাচাইকৃত প্রমাণ / reference দিন।');
   const patch=workflowPatch(order.service,key,value,day);
   if(await onCommand('apply_workflow',{passportId:order.passportId,patch,evidenceReference:evidence.trim()})){setValue('');setDay('');setEvidence('');}
  }catch(e){setError(e instanceof Error?e.message:'কাজের তথ্য যাচাই করুন।');}
 }
 return <details className={s.detailsAccordion}>
  <summary>পাসপোর্টের কাজের অবস্থা ও তারিখ আপডেট</summary>
  <div>
   <p className={s.smallText}>শুধু {order.passportNo}-এর এই সার্ভিসের যাচাইকৃত তথ্য সংরক্ষণ হবে। ফি অনুমোদন, তাকামুল ফল ও মফার ছাড়পত্রের শর্ত সার্ভার আবার যাচাই করবে। টিকেট/ফ্লাইটের ধাপে একই পাসপোর্টের Medical, Takamul ও Manpower—তিন সার্ভিসের অনুমতি প্রয়োজন।</p>
   {receipt&&<section className={s.bannerNeutral} aria-label="সর্বশেষ কেন্দ্রীয় workflow আপডেট"><strong>সর্বশেষ কেন্দ্রীয় আপডেট</strong><dl>{Object.entries(receipt.patch).map(([name,saved])=><div key={name}><dt>{fields.find(f=>f.key===name)?.label??'যাচাইকৃত কাজের তথ্য'}</dt><dd>{typeof saved==='boolean'?saved?'হ্যাঁ':'না':saved??'—'}</dd></div>)}</dl><p>প্রমাণ: {receipt.evidenceReference}</p><small>{new Date(receipt.appliedAt).toLocaleString('bn-BD')}</small></section>}
   {!order.passportId&&<p className={s.bannerNeutral}>এই আবেদন এখনও Passport List-এর সঙ্গে যুক্ত নয়। আবেদন ও পাসপোর্ট কপির শর্ত পূরণ করে entry করার পর এই অংশ চালু হবে।</p>}
   <form className={s.forms} onSubmit={event=>{void submit(event);}}>
    <label className={s.field}>কাজের ধাপ<select disabled={blocked} value={key} onChange={event=>{setKey(event.target.value);setValue('');setDay('');setError('');}}>{fields.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
    <label className={s.field}>{field.type==='date'?'যাচাইকৃত তারিখ':field.type==='reference'?'যাচাইকৃত নম্বর':'নতুন যাচাইকৃত অবস্থা'}{field.type==='date'||field.type==='reference'?<input required maxLength={50} type={field.type==='date'?'date':'text'} disabled={blocked} value={value} onChange={event=>setValue(event.target.value)}/>:<select required disabled={blocked} value={value} onChange={event=>setValue(event.target.value)}><option value="">বেছে নিন…</option>{field.type==='boolean'?<><option value="true">হ্যাঁ — যাচাই করেছি</option><option value="false">না — এখনও সম্পন্ন নয়</option></>:field.options?.map(option=><option key={option} value={option}>{option}</option>)}</select>}</label>
    {field.dateKey&&<label className={s.field}>{field.dateLabel} · প্রযোজ্য হলে<input type="date" disabled={blocked} value={day} onChange={event=>setDay(event.target.value)}/><small>ফাঁকা রাখলে পুরোনো তারিখ বদলাবে না।</small></label>}
    <label className={`${s.field} ${s.fullWidth}`}>এই কাজের প্রমাণ / reference<input required minLength={5} maxLength={500} disabled={blocked} value={evidence} onChange={event=>setEvidence(event.target.value)} placeholder="অফিসে যাচাইকৃত ফল, নথি বা processing reference"/><small>অন্য যাত্রীর প্রমাণ ব্যবহার করা যাবে না। এই সিদ্ধান্ত audit-এ সংরক্ষিত হবে।</small></label>
    {error&&<p className={`${s.error} ${s.fullWidth}`} role="alert">{error}</p>}
    <button className={s.primaryButton} disabled={blocked||!value||evidence.trim().length<5} type="submit">যাচাইকৃত কাজের তথ্য সংরক্ষণ</button>
   </form>
  </div>
 </details>;
}
