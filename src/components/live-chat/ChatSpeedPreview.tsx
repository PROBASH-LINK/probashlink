'use client';
import {Profiler,memo,useCallback,useMemo,useRef,useState,type ProfilerOnRenderCallback} from 'react';
import {ChatMessageThreadView} from './ChatMessageThread';
import type {ChatMessage} from '@/lib/live-chat/messages';
import type {useTeamReactions} from './TeamReactions';
const benchmarkNow=Date.UTC(2026,9,27,6);
type ThreadProps=Parameters<typeof ChatMessageThreadView>[0];
function Measured({thread,onRender}:{thread:ThreadProps;onRender:ProfilerOnRenderCallback}){return <Profiler id="thread" onRender={onRender}><ChatMessageThreadView {...thread}/></Profiler>;}
const Optimized=memo(Measured);
export default function ChatSpeedPreview(){
 const [optimized,setOptimized]=useState(false),[text,setText]=useState(''),[summary,setSummary]=useState('');
 const timings=useRef<number[]>([]);
 const onRender=useCallback<ProfilerOnRenderCallback>((_id,_phase,duration)=>{timings.current.push(duration);},[]);
 const thread=useMemo<ThreadProps>(()=>({messages:Array.from({length:300},(_,i)=>({id:`fixture-${i}`,content:`নমুনা মেসেজ ${i+1}: সৌদিতে কাজের প্রস্তুতি নিয়ে প্রশ্ন ও উত্তর।`,sender_type:i%3===0?'customer':'staff',created_at:new Date(benchmarkNow-i*60000).toISOString(),message_type:'text',status:'read'} as ChatMessage)).reverse(),loading:false,error:false,threadSearch:'',searchMatchId:null,reactionMessage:null,onReactionChange:()=>{},reactions:{rows:[],enabled:false,error:'',busy:null,react:async()=>false,whatsapp:false} as ReturnType<typeof useTeamReactions>,preview:false,now:benchmarkNow,conversationId:'fixture',phoneNumber:'web:fixture'}),[]);
 const Renderer=optimized?Optimized:Measured;
 function switchMode(value:boolean){timings.current=[];setOptimized(value);setText('');setSummary('');}
 return <main style={{maxWidth:1100,margin:'auto',padding:20}}><h1>Lead Center · Render benchmark</h1><p>নমুনা ৩০০টি message; কোনো API বা বাস্তব customer data নেই। Layout ও message content অপরিবর্তিত।</p><button onClick={()=>switchMode(false)}>আগের rendering</button> <button onClick={()=>switchMode(true)}>উন্নত rendering</button><p>Mode: {optimized?'optimized':'baseline'}</p><label>পরীক্ষার reply<input aria-label="Benchmark reply" value={text} onChange={e=>setText(e.target.value)} style={{border:'1px solid #aaa',display:'block',width:'100%',padding:12}}/></label><button onClick={()=>setSummary(JSON.stringify({mode:optimized?'optimized':'baseline',commits:timings.current.length,renderMs:Number(timings.current.reduce((a,b)=>a+b,0).toFixed(2))}))}>ফল দেখুন</button><output aria-label="Benchmark result" style={{display:'block'}}>{summary}</output><div aria-label="Message history" style={{height:450,overflow:'auto',marginTop:20}}><Renderer thread={thread} onRender={onRender}/></div></main>;
}
