'use client';
import Link from 'next/link';
import {useRef,useState} from 'react';
import {sampleAgencyLabels,sampleTopics,saveSampleMessage,useSampleInquiry,type SampleAgency,type SampleTopic} from './local-inquiry';

export default function SampleWebsiteInquiry(){
 const inquiry=useSampleInquiry(),[selected,setSelected]=useState<SampleTopic>('factory'),[message,setMessage]=useState(''),[notice,setNotice]=useState('');
 const request=useRef('');
 const [preferred,setPreferred]=useState<SampleAgency|''>('');
 const topic=inquiry?.topic??selected;
 function save(){
   if(!message.trim())return;
   request.current ||= crypto.randomUUID();
   try{
     saveSampleMessage(topic,message,request.current,inquiry?.receipt??null,preferred||null);
     setMessage('');setNotice(inquiry?'ফলো-আপটি একই নমুনা অনুসন্ধানে যোগ হয়েছে।':'নমুনা অনুসন্ধান তৈরি হয়েছে।');
   }catch{setNotice('এই ট্যাবে নমুনাটি সংরক্ষণ করা যায়নি।');}
 }
 return <main lang="bn" className="mx-auto max-w-2xl space-y-4 p-4">
   <header><h1 className="text-xl font-semibold">নমুনা ওয়েবসাইট অনুসন্ধান</h1>
     <p>নমুনা প্রশ্ন লিখুন। এই ট্যাবের ডেমো ইনবক্সে প্রশ্ন ও ফলো-আপ দেখতে পাবেন।</p></header>
   <form className="space-y-3 rounded-xl border p-4" onSubmit={e=>{e.preventDefault();save();}}>
     <label className="block">অনুসন্ধানের বিষয় <select value={topic} disabled={Boolean(inquiry)} className="rounded border p-1"
       onChange={e=>setSelected(e.target.value as SampleTopic)}>
       {Object.entries(sampleTopics).map(([id,t])=><option key={id} value={id}>{t.country} · {t.work}</option>)}
     </select></label>
     <label className="block">পছন্দের এজেন্সি <select className="rounded border p-1" disabled={Boolean(inquiry)}
       value={inquiry?(inquiry.preferredAgency??''):preferred} onChange={e=>setPreferred(e.target.value as SampleAgency|'')}>
       <option value="">নির্দিষ্ট পছন্দ নেই</option>
       {Object.entries(sampleAgencyLabels).map(([id,name])=><option key={id} value={id}>{name}</option>)}
     </select></label>
     <label className="block">{inquiry?'একই অনুসন্ধানে ফলো-আপ লিখুন':'আপনার নমুনা প্রশ্ন'} <textarea rows={3} className="block w-full rounded border p-2" maxLength={500} required
       placeholder={inquiry?'যেমন, কী ধরনের অভিজ্ঞতা কাজে লাগে?':'যেমন, কাজের দায়িত্বগুলো কী?'} value={message}
       onChange={e=>{setMessage(e.target.value);request.current='';setNotice('');}}/></label>
     <button className="rounded border px-3 py-1" disabled={!message.trim()}>{inquiry?'ফলো-আপ যোগ করুন':'নমুনা অনুসন্ধান সংরক্ষণ করুন'}</button>
   </form>
   {notice&&<p role="status">{notice}</p>}
   {inquiry&&<section className="space-y-2 rounded border p-3"><h2 className="font-semibold">নমুনা রসিদ · {inquiry.receipt}</h2>
     <p>পছন্দের এজেন্সি · {inquiry.preferredAgency?sampleAgencyLabels[inquiry.preferredAgency]:'নির্দিষ্ট করা হয়নি'}</p>
     <p>নমুনা বরাদ্দ · {sampleAgencyLabels[inquiry.agency]} · {inquiry.takenAt?'স্টাফ দায়িত্ব নিয়েছেন':'স্টাফের অপেক্ষায়'}</p>
     {inquiry.messages.map((m,index)=><p key={m.id} className="whitespace-pre-wrap break-words">{m.source==='staff'?'নমুনা স্টাফের উত্তর':index?'গ্রাহকের ফলো-আপ':'গ্রাহকের প্রথম প্রশ্ন'} · {m.text}</p>)}
   </section>}
   <nav className="flex flex-wrap gap-4"><Link className="underline" prefetch={false} href={'/upgrade-preview/staff-inbox?lead=website'+(inquiry?'&agency='+inquiry.agency:'')}>নমুনা স্টাফ ইনবক্সে দেখুন</Link>
     <Link className="underline" prefetch={false} href="/jobs">কাজের বিষয়গুলো দেখুন</Link></nav>
 </main>;
}
