'use client';
import {useRef,useState} from 'react';
import Link from 'next/link';
import {replyToSampleInquiry,sampleAgencyLabels,sampleStaff,sampleTopics,takeSampleInquiry,useSampleInquiry,type SampleInquiry} from '../website-inquiry/local-inquiry';
import {ConversationHistory,HandoverCard,type HandoverDetail,type InboxMessage} from '@/app/management/lead-inbox/[company]/ConversationHistory';

const inquiry:HandoverDetail={
 state:'awaiting_staff',reason:'গ্রাহক স্টাফের সঙ্গে কথা বলতে চেয়েছেন।',language:'bn',country:'মালয়েশিয়া',
 work:'কারখানার কাজ',requestedAgency:null,summary:'গ্রাহক মালয়েশিয়ায় কারখানার কাজ সম্পর্কে তথ্য চেয়েছেন। পরবর্তী ধাপ একজন স্টাফের কাছ থেকে জানতে চান।',
 updatedAt:'2026-01-12T03:35:00Z',
};
const messages:InboxMessage[]=[
 {provider_event:'sample-customer-2',occurred_at:'2026-01-12T03:35:00Z',source:'customer',direction:'inbound',channel:'whatsapp',
   kind:'text',body:'পরবর্তী ধাপ জানতে একজন স্টাফের সঙ্গে কথা বলতে চাই।'},
 {provider_event:'sample-ai',occurred_at:'2026-01-12T03:31:00Z',source:'ai',direction:'outbound',channel:'whatsapp',
   kind:'assistant',body:'কোন দেশ ও কাজের বিষয়ে জানতে চান?',delivery_status:'read',delivery_at:'2026-01-12T03:32:00Z'},
 {provider_event:'sample-customer-1',occurred_at:'2026-01-12T03:30:00Z',source:'customer',direction:'inbound',channel:'whatsapp',
   kind:'text',body:'মালয়েশিয়ায় কারখানার কাজের বিষয়ে জানতে চাই।'},
];
const activeInquiry:HandoverDetail={...inquiry,state:'staff_active',country:'সৌদি আরব',work:'গুদামের কাজ',
 reason:'গ্রাহক স্টাফের সহায়তা চেয়েছেন।',summary:'গুদামের কাজ সম্পর্কে তথ্য জানতে চেয়েছেন। দায়িত্বপ্রাপ্ত স্টাফ পরবর্তী প্রশ্নের উত্তর দিচ্ছেন।'};
const activeMessages:InboxMessage[]=[
 {provider_event:'sample-staff',occurred_at:'2026-01-12T04:10:00Z',source:'staff',direction:'outbound',channel:'messenger',
   kind:'staff_reply',body:'আপনার কোন কাজের অভিজ্ঞতা আছে জানালে প্রাসঙ্গিক তথ্য বুঝিয়ে দিতে পারব।',delivery_status:'delivered',delivery_at:'2026-01-12T04:11:00Z'},
 {provider_event:'sample-customer-3',occurred_at:'2026-01-12T04:01:00Z',source:'customer',direction:'inbound',channel:'messenger',
   kind:'text',body:'সৌদি আরবে গুদামের কাজের ধরন সম্পর্কে জানতে চাই।'},
];
function WebsiteStaffThread({website}:{website:SampleInquiry}){
 const request=useRef(''),[reply,setReply]=useState(''),[notice,setNotice]=useState('');
 const topic=sampleTopics[website.topic],hasAnswer=website.messages.at(-1)?.source==='staff';
 const handover:HandoverDetail={state:website.takenAt?'staff_active':'awaiting_staff',language:'bn',reason:null,
   country:topic.country,work:topic.work,requestedAgency:website.preferredAgency?sampleAgencyLabels[website.preferredAgency]:null,
   summary:website.messages[0].text,updatedAt:website.takenAt??website.messages[0].at};
 function takeOver(){
   try{takeSampleInquiry(website.receipt,website.agency);setNotice('নমুনা অনুসন্ধানের দায়িত্ব নিয়েছেন।');}
   catch{setNotice('নমুনা অনুসন্ধানের দায়িত্ব নেওয়া যায়নি।');}
 }
 function publish(){
   if(!reply.trim())return;
   request.current ||= crypto.randomUUID();
   try{
     replyToSampleInquiry(website.receipt,website.agency,request.current,reply);
     setReply('');setNotice('গ্রাহকের নমুনা ওয়েবসাইট রসিদে উত্তরটি যোগ হয়েছে।');
   }catch{setNotice('এই নমুনা রসিদে উত্তর যোগ করা যায়নি।');}
 }
 return <>
   <h2>{website.receipt} · {sampleAgencyLabels[website.agency]} · {sampleStaff(website.agency)}</h2>
   <HandoverCard detail={handover} onTakeover={takeOver}/>
   <ConversationHistory messages={website.messages.slice().reverse().map<InboxMessage>(m=>({provider_event:m.id,occurred_at:m.at,
     body:m.text,kind:m.source==='staff'?'staff_reply':'text',source:m.source??'customer',channel:'website',
     direction:m.source==='staff'?'outbound':'inbound',delivery_status:m.source==='staff'?'published':null}))}/>
   {website.takenAt&&!hasAnswer&&<form className="space-y-2 rounded border p-3" onSubmit={e=>{e.preventDefault();publish();}}>
     <label>ওয়েবসাইটের নমুনা উত্তর <textarea rows={3} required maxLength={500} className="block w-full rounded border p-2"
       value={reply} onChange={e=>{setReply(e.target.value);request.current='';setNotice('');}}/></label>
     <button type="submit" className="rounded border px-3 py-1" disabled={!reply.trim()}>নমুনা রসিদে উত্তর দিন</button>
   </form>}
   {notice&&<p role="status">{notice}</p>}
 </>;
}
export default function SampleInbox({openWebsite=false,selectedAgency}:{openWebsite?:boolean;selectedAgency?:string}){
 const website=useSampleInquiry();
 const [detail,setDetail]=useState(inquiry),[lead,setLead]=useState(openWebsite?'website':'1042');
 const first=lead==='1042';
 return <main className="mx-auto max-w-3xl space-y-4 p-4" lang="bn">
   <header><h1 className="text-xl font-semibold">নমুনা স্টাফ ইনবক্স</h1>
     <p>এখানে দায়িত্ব নেওয়া শুধু এই নমুনা পাতায় দেখা যাবে।</p>
   </header>
   <label>আমার নমুনা লিড <select className="rounded border p-1" value={lead} onChange={e=>setLead(e.target.value)}>
     <option value="1042">১০৪২ · WhatsApp · মালয়েশিয়া</option><option value="1043">১০৪৩ · Messenger · সৌদি আরব</option>
     <option value="website">ওয়েবসাইট · এই ট্যাবের নমুনা অনুসন্ধান</option>
   </select></label>
   {lead==='website'?(website&&(!selectedAgency||website.agency===selectedAgency)?<WebsiteStaffThread key={website.receipt} website={website}/>:
     <p>এই নমুনা ইনবক্সে ওয়েবসাইটের বরাদ্দকৃত অনুসন্ধান নেই।</p>):<>
     <HandoverCard detail={first?detail:activeInquiry} onTakeover={first?()=>setDetail({...inquiry,state:'staff_active',updatedAt:new Date().toISOString()}):undefined}/>
     <ConversationHistory messages={first?messages:activeMessages}/>
   </>}
   {first&&detail.state==='staff_active'&&<button type="button" className="rounded border px-3 py-1" onClick={()=>setDetail(inquiry)}>নমুনা আবার দেখুন</button>}
   <p><Link href="/upgrade-preview/website-inquiry" prefetch={false} className="underline">নমুনা ওয়েবসাইট অনুসন্ধান খুলুন</Link></p>
 </main>;
}
