'use client';
import Link from 'next/link';
import {Phone,MessageCircle,ShieldCheck,BellRing} from 'lucide-react';
import {WhatsAppCallTarget} from './StaffCallingHost';
import {unlockChatAudio} from '@/lib/live-chat/notification-sound';
import type {CallingCompany} from '@/lib/live-chat/calling-company';
import css from './WhatsAppCallingCenter.module.css';

export default function HumanCallingPage({conversation,company='alislah'}:{conversation:string|null;company?:CallingCompany}){
 const label=company==='thawabet'?'THAWABET RL-1439':company==='ayman'?'Fly AYMAN':company==='mahmuda'?'Mahmuda Global':'AL ISLAH RL-1628';
 const inbox=company!=='alislah'?`/management/companies/${company}?module=leads`:'/management/dashboard/whatsapp-chat';
 return <main className={css.lobby}>
  <WhatsAppCallTarget company={company} conversation={conversation} name="নির্বাচিত গ্রাহক"/>
  <span className={css.eyebrow}>{label} · STAFF CALLING</span>
  <h1>সরাসরি গ্রাহকের সঙ্গে কথা বলুন</h1>
  <p>গ্রাহকের WhatsApp কল রিসিভ করুন অথবা অনুমতি নিয়ে তাঁকে কল করুন। স্টাফের কলে AI অংশ নেবে না।</p>
  <button type="button" className={css.launch} onClick={()=>{unlockChatAudio();window.dispatchEvent(new Event('alislah-call-open'));}}><Phone size={20}/>কল প্যানেল খুলুন</button>
  <div className={css.lobbyGrid}>
   <article><Phone/><h2>গ্রাহক → স্টাফ</h2><p>নতুন কল এলে কল প্যানেলে রিসিভ করুন। নিজের অনুমোদিত গ্রাহকের কলই দেখবেন; নতুন অনির্ধারিত গ্রাহকের কল {label}-এর সব অনুমোদিত স্টাফ পাবেন। যিনি আগে ধরবেন, শুধু তিনিই কথা বলবেন।</p></article>
   <article><MessageCircle/><h2>স্টাফ → গ্রাহক</h2><p>WhatsApp chat খুলে ফোন চিহ্ন চাপুন। গ্রাহকের calling permission থাকলে কল করুন; না থাকলে আগে অনুমতির অনুরোধ পাঠান।</p><Link href={inbox}>WhatsApp chat খুলুন →</Link></article>
   <article><BellRing/><h2>ফোন লক থাকলেও কলের সতর্কতা</h2><p>নতুন Android app-এ sign in করুন এবং App notifications-এ কলের অনুমতি ও শব্দ চালু রাখুন। Notification-এর রিসিভ বোতাম থেকে এই সুরক্ষিত কল পেজ খুলবে। ফোনের OS, নেটওয়ার্ক ও notification অনুমতি প্রযোজ্য।</p><Link href="/mobile/notification-settings">App notification settings →</Link></article>
   <article><ShieldCheck/><h2>মাইক্রোফোন আপনার নিয়ন্ত্রণে</h2><p>কল রিসিভ বা শুরু করার সময় মাইক্রোফোনের অনুমতি লাগবে। কল শেষ হলে মাইক্রোফোন বন্ধ হয়। অন্য স্টাফ কল ধরলে একই কল দ্বিতীয়বার ধরা যাবে না।</p></article>
  </div>
 </main>;
}
