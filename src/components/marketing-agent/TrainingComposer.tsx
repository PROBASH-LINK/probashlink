'use client';
import {LoaderCircle,Mic,MicOff,Send,Sparkles} from 'lucide-react';
import s from './marketing.module.css';
type Props={question:string;answer:string;busy:string;disabled:boolean;listening:boolean;onQuestion:(value:string)=>void;onAnswer:(value:string)=>void;onDraft:(kind:'question'|'answer')=>void;onTeach:()=>void;onDictate:()=>void;answerRef?:React.Ref<HTMLTextAreaElement>};
export default function TrainingComposer({answerRef,...p}:Props){return <section className={`${s.panel} ${s.composer}`} aria-labelledby="training-composer-title">
 <header className={s.composerIntro}><span className={s.eyebrow}>BUSINESS KNOWLEDGE STUDIO</span><h2 id="training-composer-title">প্রশ্ন থেকে কার্যকরী উত্তর, এক জায়গায়</h2><p>সৌদিতে কাজ, প্রস্তুতি ও আপনার সেবা নিয়ে একটি প্রশ্ন বেছে নিন। নিজের তথ্য দিন, AI দিয়ে লেখাটি সাজান, তারপর সরাসরি শেখান।</p><ol><li>প্রশ্ন লিখুন বা AI Q</li><li>আইডিয়া দিন বা AI Ans</li><li>উত্তর দিন ও সরাসরি শেখান</li></ol></header>
 <form onSubmit={e=>{e.preventDefault();p.onTeach();}}>
 <div className={s.composerLabel}><label htmlFor="training-question">গ্রাহকের প্রশ্ন</label><button type="button" className={s.outline} disabled={p.disabled||p.listening} onClick={()=>p.onDraft('question')}>{p.busy==='draftQuestion'?<LoaderCircle size={16}/>:<Sparkles size={16}/>}AI Q</button></div>
 <textarea id="training-question" rows={3} maxLength={700} disabled={p.disabled||p.listening} value={p.question} onChange={e=>p.onQuestion(e.target.value)} placeholder="সৌদি আরব ও আপনার ব্যবসা সম্পর্কে গ্রাহক কী জানতে চান? নিজে লিখুন অথবা AI Q চাপুন…"/>
 <small className={s.composerHint}>সৌদি আরব ও আপনার ব্যবসা নিয়ে একবারে একটি নতুন প্রশ্নের খসড়া।</small>
 <div className={s.composerLabel}><label htmlFor="training-answer">আপনার উত্তর বা লেখার আইডিয়া</label><button type="button" className={s.outline} disabled={p.disabled||p.listening||!p.question.trim()} onClick={()=>p.onDraft('answer')}>{p.busy==='draftAnswer'?<LoaderCircle size={16}/>:<Sparkles size={16}/>}AI Ans</button></div>
 <textarea ref={answerRef} id="training-answer" rows={7} maxLength={2000} disabled={p.disabled} value={p.answer} onChange={e=>p.onAnswer(e.target.value)} placeholder="আপনার সঠিক তথ্য, ছোট আইডিয়া বা উত্তরের খসড়া লিখুন। AI Ans সেটিকে পরিষ্কার, আকর্ষণীয় ও বিশ্বাসযোগ্যভাবে সাজাবে…"/>
 <small className={s.composerHint}>খসড়া দেখে প্রয়োজনমতো ঠিক করুন। AI অজানা মূল্য, অফার, বেতন বা ভিসার নিশ্চয়তা বানাবে না।</small>
 <div className={s.composerFooter}><button type="button" className={s.outline} disabled={p.disabled} onClick={p.onDictate}>{p.listening?<MicOff size={16}/>:<Mic size={16}/>} {p.listening?'শোনা বন্ধ করুন':'মাইকে উত্তর বলুন'}</button><button className={s.primary} disabled={p.disabled||p.listening||!p.question.trim()||!p.answer.trim()}>{p.busy==='answer'?<LoaderCircle size={16}/>:<Send size={16}/>}উত্তর দিন ও সরাসরি শেখান</button></div>
 </form><p className={s.note}>AI Q ও AI Ans শুধু খসড়া তৈরি করে। শেষের বাটন চাপলে আপনার উত্তর সংরক্ষণ করে বিদ্যমান যাচাইয়ের মাধ্যমে AL ISLAH-এর গ্রাহক-শেখায় যুক্ত হবে। ফল ও চালু হওয়ার অবস্থা নিচের ইতিহাসে দেখাবে।</p>
 </section>;}
