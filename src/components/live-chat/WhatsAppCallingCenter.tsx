'use client';
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Phone,PhoneOff,Mic,MicOff,Volume2,Headset} from 'lucide-react';
import Link from 'next/link';
import {nativeCallAction,nativeCallRow,type NativeCallAction} from '@/lib/live-chat/human-calling';
import {callEnded,callError,gatherIce,waitAudioConnection,type VoiceCall} from '@/lib/live-chat/calling';
import {playChatAlert,unlockChatAudio} from '@/lib/live-chat/notification-sound';
import css from './WhatsAppCallingCenter.module.css';
import type {CallingLauncherState} from './StaffCallingHost';
import {CallHistoryPanel} from './CallHistoryPanel';
import {useCallHistory} from '@/lib/live-chat/use-call-history';
type Snapshot={enabled:boolean;admin:boolean;configure?:boolean;routing_mode?:'staff'|'ai';human_capacity?:number;active_staff_calls?:number;calls:VoiceCall[]};
type Permission={canCall:boolean;canRequest:boolean;permission:string};
type AiPreferences={conversation:string;call_ai_enabled:boolean;message_ai_enabled:boolean;staff_paused:boolean};
import {callingEndpoint,callingPage,type CallingCompany} from '@/lib/live-chat/calling-company';
async function fetchCall(url:string,body?:Record<string,unknown>){
 const r=await fetch(url,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(30000)});
 const data=await r.json();if(!r.ok)throw Error(data.error||'CALL_SERVICE_UNAVAILABLE');return data;
}
export function WhatsAppCallingCenter({conversation,name,company='alislah',requestCall,onLauncherStateChange}:{conversation:string|null;name:string;company?:CallingCompany;requestCall?:typeof fetchCall;onLauncherStateChange?:(state:CallingLauncherState)=>void}){
 const readCall=requestCall??fetchCall;
 const endpoint=callingEndpoint(company);
 const device=useRef<string>(''),audio=useRef<HTMLAudioElement>(null),pc=useRef<RTCPeerConnection|null>(null),stream=useRef<MediaStream|null>(null),current=useRef<string|null>(null);
 const [snapshot,setSnapshot]=useState<Snapshot>({enabled:false,admin:false,calls:[]}),[opened,setOpened]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[permission,setPermission]=useState<Permission|null>(null),[selected,setSelected]=useState<string|null>(null),[connected,setConnected]=useState(false),[muted,setMuted]=useState(false),[needsPlay,setNeedsPlay]=useState(false),[elapsed,setElapsed]=useState(0);
 const panel=useRef<HTMLElement>(null),mounted=useRef(false),refreshing=useRef(false);
 const [historySelected,setHistorySelected]=useState<string|null>(null);
 const [aiPreferences,setAiPreferences]=useState<AiPreferences|null>(null);
 const preferenceScope=JSON.stringify([opened,conversation,snapshot.routing_mode]);
 const [previousPreferenceScope,setPreviousPreferenceScope]=useState(preferenceScope);
 if(previousPreferenceScope!==preferenceScope){setPreviousPreferenceScope(preferenceScope);setAiPreferences(null);}
 const denied=useRef(false),nativeTap=useRef<(intent:NativeCallAction)=>Promise<void>>(async()=>{}),nativeHandled=useRef(new Set<string>());
 const lastRing=useRef<string|null>(null),guard=useRef(false),target=useRef(conversation),openedRef=useRef(false),callStart=useRef(0);
 useLayoutEffect(()=>{target.current=conversation;openedRef.current=opened;},[conversation,opened]);
 const cleanup=useCallback(()=>{document.documentElement.dataset.probashlinkCallState='idle';delete document.documentElement.dataset.probashlinkCallId;pc.current?.close();pc.current=null;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(audio.current)audio.current.srcObject=null;setConnected(false);setNeedsPlay(false);callStart.current=0;setElapsed(0);},[]);
 const refresh=useCallback(async()=>{
  if(!device.current)device.current=crypto.randomUUID();
  if(refreshing.current)return;refreshing.current=true;let data:Snapshot;
  try{data=await readCall(`${endpoint}?device=${device.current}`);}catch(e){if(['SIGN_IN_REQUIRED','NOT_AUTHORIZED'].includes((e as Error).message)){cleanup();current.current=null;setSelected(null);setSnapshot({enabled:false,admin:false,calls:[]});}throw e;}finally{refreshing.current=false;}
  if(!mounted.current)return;denied.current=false;setSnapshot(data);
  const existing=current.current?data.calls.find(c=>c.id===current.current):null;
  if(current.current&&!existing){cleanup();current.current=null;setSelected(null);setNotice('Call ended.');}
  if(existing?.state==='review')setError(callError('CALL_ACTION_REVIEW_REQUIRED'));
  return data;
 },[cleanup,endpoint,readCall]);
 const action=useCallback(async(kind:string,data:Record<string,unknown>={})=>{
  if(!device.current)device.current=crypto.randomUUID();
  if(!mounted.current&&kind!=='terminate')throw Error('CALL_UNAVAILABLE');
  return readCall(endpoint,{action:kind,data:{...data,device:device.current,request:crypto.randomUUID()}});
 },[endpoint,readCall]);
 const loadPermission=useCallback(async()=>{
  setPermission(null);if(!target.current)return;
  try{setPermission(await action('permission',{conversation:target.current}));}catch(e){setError(callError((e as Error).message));}
 },[action]);
 useEffect(()=>{
  if(!opened||!conversation||snapshot.routing_mode!=='ai')return;
  let active=true;
  void action('ai_preferences',{conversation}).then((data:AiPreferences)=>{
   if(active&&data.conversation===conversation)setAiPreferences(data);
  }).catch(e=>{if(active)setError(callError((e as Error).message));});
  return()=>{active=false;};
 },[opened,conversation,action,snapshot.routing_mode]);
 useEffect(()=>{
  mounted.current=true;let active=true,timer:ReturnType<typeof setTimeout>;
  const tick=async()=>{
   try{if(!denied.current&&(document.visibilityState==='visible'||current.current))await refresh();}catch(e){if(['SIGN_IN_REQUIRED','NOT_AUTHORIZED'].includes((e as Error).message))denied.current=true;if(active&&openedRef.current)setError(callError((e as Error).message));}
   if(active)timer=setTimeout(tick,current.current?1500:4000);
  };
  void tick();const wake=()=>{if(document.visibilityState==='visible')void refresh().catch(()=>{});};document.addEventListener('visibilitychange',wake);
  const open=()=>{unlockChatAudio();setOpened(true);setError('');setNotice('');void loadPermission();};window.addEventListener('alislah-call-open',open);
  return()=>{active=false;mounted.current=false;clearTimeout(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('alislah-call-open',open);pc.current?.close();stream.current?.getTracks().forEach(t=>t.stop());};
 },[refresh,loadPermission]);
 useEffect(()=>{
  const ring=snapshot.calls.find(c=>c.direction==='USER_INITIATED'&&c.state==='ringing'&&c.available!==false&&(!c.claimed||c.mine));
  if(ring&&!current.current&&ring.id!==lastRing.current){lastRing.current=ring.id;setOpened(true);setSelected(ring.id);setHistorySelected(ring.id);setNotice('Incoming WhatsApp call');}
 },[snapshot.calls]);
 useEffect(()=>{
  const ring=snapshot.calls.find(c=>c.direction==='USER_INITIATED'&&c.state==='ringing'&&c.available!==false&&!c.claimed&&Date.parse(c.created_at)>Date.now()-90000);
  if(!ring||requestCall)return;
  const alert=()=>{if(Date.parse(ring.created_at)>Date.now()-90000)playChatAlert();};
  alert();const t=setInterval(alert,4000);return()=>clearInterval(t);
 },[snapshot.calls,requestCall]);
 useEffect(()=>{
  const row=snapshot.calls.find(c=>c.id===current.current);
  if(row?.direction==='BUSINESS_INITIATED'&&row.mine&&row.remote_sdp&&pc.current?.signalingState==='have-local-offer'){
   void pc.current.setRemoteDescription({type:'answer',sdp:row.remote_sdp}).catch(()=>{setError(callError('AUDIO_CONNECTION_FAILED'));cleanup();});
  }
  const ready=row?.state==='accepted'&&pc.current?.connectionState==='connected';
  stream.current?.getAudioTracks().forEach(t=>{t.enabled=ready===true&&!muted;});
  if(ready&&!callStart.current)callStart.current=Date.now();
 },[snapshot.calls,connected,muted,cleanup]);
 useEffect(()=>{const t=setInterval(()=>{if(callStart.current)setElapsed(Math.floor((Date.now()-callStart.current)/1000));},1000);return()=>clearInterval(t);},[]);
 useEffect(()=>{
  const leave=()=>{
   document.documentElement.dataset.probashlinkCallState='idle';delete document.documentElement.dataset.probashlinkCallId;
   if(current.current)void fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'terminate',data:{call:current.current,request:crypto.randomUUID(),device:device.current}}),keepalive:true}).catch(()=>{});
   pc.current?.close();stream.current?.getTracks().forEach(t=>t.stop());
  };
  window.addEventListener('pagehide',leave);return()=>{window.removeEventListener('pagehide',leave);leave();};
 },[endpoint]);
 const media=async()=>{
  if(!navigator.mediaDevices?.getUserMedia||typeof RTCPeerConnection==='undefined')throw Error('AUDIO_CONNECTION_FAILED');
  try{stream.current=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});}catch{throw Error('MICROPHONE_DENIED');}
  if(!mounted.current){stream.current.getTracks().forEach(t=>t.stop());stream.current=null;throw Error('CALL_UNAVAILABLE');}
  stream.current.getAudioTracks().forEach(t=>{t.enabled=false;});
  const connection=new RTCPeerConnection();pc.current=connection;
  stream.current.getTracks().forEach(t=>connection.addTrack(t,stream.current!));
  connection.ontrack=e=>{if(audio.current){audio.current.srcObject=e.streams[0]||new MediaStream([e.track]);void audio.current.play().catch(()=>setNeedsPlay(true));}};
  connection.onconnectionstatechange=()=>{
   setConnected(connection.connectionState==='connected');
   if(connection.connectionState==='failed'&&pc.current===connection){setError(callError('AUDIO_CONNECTION_FAILED'));const owned=current.current;cleanup();if(owned)void action('terminate',{call:owned}).catch(()=>{});}
  };
  return connection;
 };
 const run=async(task:()=>Promise<void>,mediaOperation=false)=>{
  if(guard.current)return;const previous=current.current;guard.current=true;setBusy(true);setError('');setNotice('');
  try{await task();}catch(e){setError(callError((e as Error).message));if(!current.current||(mediaOperation&&!previous)){cleanup();if(current.current)void action('terminate',{call:current.current}).catch(()=>{});}}
  finally{guard.current=false;setBusy(false);void refresh().catch(()=>{});}
 };
 const answerWork=async(call:VoiceCall,expiresAt?:number)=>{
  if(current.current)throw Error('CALL_BUSY');
  // Obtain microphone before claiming, so denial doesn't lock the incoming call.
  const connection=await media();
  if(expiresAt!==undefined&&expiresAt<=Date.now())throw Error('CALL_UNAVAILABLE');
  const claimed=await action('claim',{call:call.id});current.current=call.id;setSelected(call.id);setMuted(false);
  await connection.setRemoteDescription({type:'offer',sdp:claimed.remote_sdp});
  await connection.setLocalDescription(await connection.createAnswer());await gatherIce(connection);
  const sdp=connection.localDescription?.sdp;if(!sdp)throw Error('AUDIO_CONNECTION_FAILED');
  await action('pre_accept',{call:call.id,sdp});await waitAudioConnection(connection);
  await action('accept',{call:call.id,sdp});setNotice('কল গ্রহণ করা হয়েছে।');
 };
 const answer=(call:VoiceCall)=>run(()=>answerWork(call),true);
 const dial=()=>run(async()=>{
  if(current.current)throw Error('CALL_BUSY');if(!conversation)throw Error('NOT_AUTHORIZED');
  const p:Permission=await action('permission',{conversation});setPermission(p);if(!p.canCall)throw Error('CUSTOMER_PERMISSION_REQUIRED');
  const connection=await media();await connection.setLocalDescription(await connection.createOffer());await gatherIce(connection);
  const made=await action('connect',{conversation,sdp:connection.localDescription?.sdp});current.current=made.call;
  if(!mounted.current){await action('terminate',{call:made.call});cleanup();current.current=null;return;}
  setSelected(made.call);setMuted(false);setNotice('কল করা হচ্ছে…');
 },true);
 const endWork=async(call:VoiceCall,reject=false)=>{
  let id=call.id;if(!call.mine&&reject){const claimed=await action('claim',{call:id});id=claimed.call;}
  await action(reject?'reject':'terminate',{call:id});cleanup();current.current=null;setSelected(null);setNotice(reject?'কল প্রত্যাখ্যান করা হয়েছে।':'কল শেষ হয়েছে।');
 };
 const end=(call:VoiceCall,reject=false)=>run(()=>endWork(call,reject));
 const toggleCallAi=()=>run(async()=>{
  if(!conversation||!aiPreferences||aiPreferences.conversation!==conversation)throw Error('NOT_AUTHORIZED');
  const saved:AiPreferences=await action('set_ai_preferences',{conversation,enabled:!aiPreferences.call_ai_enabled});
  if(target.current===conversation&&saved.conversation===conversation){
   setAiPreferences(saved);
   setNotice(saved.call_ai_enabled?'কলের AI চালু হয়েছে।':'কলের AI বন্ধ হয়েছে।');
  }
 });
 const setRouting=(mode:'staff'|'ai')=>run(async()=>{
  const saved=await action('set_routing',{mode});
  setSnapshot(v=>({...v,routing_mode:saved.routing_mode}));
  setNotice(saved.routing_mode==='staff'?'নতুন কল স্টাফ রিসিভ করবেন। AI নতুন কল ধরবে না।':'নতুন কলের জন্য AI routing চালু হয়েছে।');
 });
 useLayoutEffect(()=>{nativeTap.current=intent=>run(async()=>{
  setOpened(true);unlockChatAudio();
  if(!device.current)device.current=crypto.randomUUID();
  const fresh:Snapshot=await readCall(`${endpoint}?device=${device.current}`);
  const row=nativeCallRow(intent,fresh.calls);
  if(!row)throw Error('CALL_UNAVAILABLE');
  if(current.current&&current.current!==row.id)throw Error('CALL_BUSY');
  setSnapshot(fresh);setSelected(row.id);
  if(intent.action==='answer')await answerWork(row,intent.expiresAt);
  else await endWork(row,intent.action==='decline');
 },intent.action==='answer');});
 useEffect(()=>{
  const receive=(event:Event)=>{
   const intent=nativeCallAction((event as CustomEvent).detail);
   if(!intent||!callingPage(window.location.pathname))return;
   const key=intent.callId+':'+intent.action;
   if(nativeHandled.current.has(key)){event.preventDefault();return;}
   if(guard.current)return;
   event.preventDefault();nativeHandled.current.add(key);
   void nativeTap.current(intent);
  };
  window.addEventListener('probashlink-native-call',receive);
  return()=>window.removeEventListener('probashlink-native-call',receive);
 },[]);
 useEffect(()=>{
  const active=Boolean(current.current&&pc.current&&stream.current?.getAudioTracks().some(t=>t.readyState==='live'));
  document.documentElement.dataset.probashlinkCallState=active?'active':'idle';
  if(active)document.documentElement.dataset.probashlinkCallId=current.current!;else delete document.documentElement.dataset.probashlinkCallId;
 },[selected,connected]);
 const selectedCall=snapshot.calls.find(c=>c.id===selected)||snapshot.calls.find(c=>c.mine)||snapshot.calls.find(c=>c.direction==='USER_INITIATED'&&c.available!==false&&!c.claimed);
 const talking=connected&&selectedCall?.state==='accepted';
 const activeCallCount=snapshot.calls.length;
 useEffect(()=>{
  onLauncherStateChange?.({company,available:Boolean(snapshot.enabled||current.current),opened,callCount:activeCallCount,talking:Boolean(talking)});
 },[company,snapshot.enabled,opened,activeCallCount,talking,selected,busy,onLauncherStateChange]);
 const history=useCallHistory({opened,enabled:snapshot.enabled,company,conversation,device,
  activeSignature:snapshot.calls.map(c=>`${c.id}:${c.state}`).join(','),readCall});
 const focusedCall=[...snapshot.calls,...history.calls].find(c=>c.id===historySelected);
 const callChatHref=(id:string|null)=>company!=='alislah'?`/management/companies/${company}?module=leads${id?`&conversation=${encodeURIComponent(id)}`:''}`:`/management/dashboard/whatsapp-chat${id?`?conversation=${encodeURIComponent(id)}`:''}`;
 useEffect(()=>{
  if(!opened||!panel.current)return;const previous=document.activeElement as HTMLElement|null;
  const root=panel.current;
  const focusable=()=>Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),a[href],summary,[tabindex="0"]')).filter(item=>item.getClientRects().length>0);
  focusable()[0]?.focus();
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpened(false);return;}if(e.key!=='Tab')return;const items=focusable(),first=items[0],last=items.at(-1);if(e.shiftKey&&(document.activeElement===first||!root.contains(document.activeElement))){e.preventDefault();last?.focus();}else if(!e.shiftKey&&(document.activeElement===last||!root.contains(document.activeElement))){e.preventDefault();first?.focus();}};
  root.addEventListener('keydown',key);return()=>{root.removeEventListener('keydown',key);previous?.focus();};
 },[opened]);
 return <>
  <audio ref={audio} autoPlay playsInline aria-hidden="true"/>
  {opened&&<div className={css.overlay} role="presentation"><section ref={panel} className={css.panel} role="dialog" aria-modal="true" aria-label="WhatsApp Calls">
   <CallHistoryPanel history={history.calls} activeCalls={snapshot.calls} loading={history.loading} error={history.error}
    onRetry={history.retry} selectedId={focusedCall?.id??selectedCall?.id??null}
    onSelect={call=>{setHistorySelected(call.id);if(!callEnded(call.state))setSelected(call.id);setError('');}}
    conversation={conversation} name={name} scopeLabel={history.truncated?'সাম্প্রতিক ১০০টি কল · আরও পুরোনো কল আছে':history.scopeLabel}
    onClose={()=>setOpened(false)}>
   <div className={css.callControls}>
   {!snapshot.enabled?<p>Calling setup is being completed. Please try again shortly.</p>:<>
    {(selectedCall||(!focusedCall&&conversation))&&<div className={css.identity}><div className={css.avatar}><Phone size={28}/></div><strong>{selectedCall?.conversation===conversation&&name?name:selectedCall?.peer||(conversation?name:'')||'Select a WhatsApp chat'}</strong><span>{talking?`${Math.floor(elapsed/60)}:${String(elapsed%60).padStart(2,'0')}`:selectedCall?.state==='accepted'?'Connecting audio…':selectedCall?.state==='review'?'Provider status needs review':selectedCall?.state==='ringing'?'Ringing…':notice||'Secure WhatsApp voice call'}</span></div>}
    {selectedCall&&!callEnded(selectedCall.state)&&<div className={css.controls}>
     {selectedCall.direction==='USER_INITIATED'&&selectedCall.state==='ringing'&&selectedCall.available!==false&&!selectedCall.claimed?<><button type="button" disabled={busy} className={css.answer} onClick={()=>void answer(selectedCall)}><Phone size={20}/>রিসিভ করুন</button><button type="button" disabled={busy} className={css.end} onClick={()=>void end(selectedCall,true)}><PhoneOff size={20}/>প্রত্যাখ্যান</button></>:selectedCall.mine?<><button type="button" disabled={!connected} onClick={()=>setMuted(v=>!v)}>{muted?<MicOff size={20}/>:<Mic size={20}/>} {muted?'মাইক চালু':'মাইক বন্ধ'}</button><button type="button" className={css.end} disabled={busy} onClick={()=>void end(selectedCall)}><PhoneOff size={20}/>কল শেষ করুন</button></>:<p>Another staff member or device is handling this call.</p>}
    </div>}
    {!selectedCall&&conversation&&(!focusedCall||focusedCall.conversation===conversation)&&<div className={css.outgoing}>
     <p>{permission?.canCall?'The customer has allowed WhatsApp calls.':permission?'Customer permission is required before you can call.':'Checking calling permission…'}</p>
     <button type="button" className={css.answer} disabled={busy||!permission?.canCall} onClick={()=>void dial()}><Phone size={18}/>গ্রাহককে কল করুন</button>
     {permission&&!permission.canCall&&<button type="button" disabled={busy||!permission.canRequest} onClick={()=>void run(async()=>{await action('permission_request',{conversation});setNotice('Permission request accepted by WhatsApp. Wait for the customer to allow calls.');await loadPermission();})}>কল করার অনুমতি চান</button>}
     <button type="button" disabled={busy} onClick={()=>void loadPermission()}>অনুমতি আবার যাচাই করুন</button>
     <small>Outgoing calls may incur Meta charges. Permission requests follow messaging charges.</small>
    </div>}

   </>}
   {snapshot.configure&&!snapshot.enabled&&<button type="button" disabled={busy} onClick={()=>void run(async()=>{await action('setup');setNotice('WhatsApp calling is activated for AL ISLAH.');})}>Complete AL ISLAH calling setup</button>}
   {!selectedCall&&focusedCall?.conversation&&focusedCall.conversation!==conversation&&<Link href={callChatHref(focusedCall.conversation)} onClick={()=>setOpened(false)}>এই গ্রাহকের চ্যাট খুলুন</Link>}
   {!selectedCall&&!focusedCall&&!conversation&&<p className={css.chatHint}>নতুন কল করতে <Link href={callChatHref(null)} onClick={()=>setOpened(false)}>WhatsApp চ্যাট খুলুন</Link>।</p>}
   {busy&&<p role="status">Connecting to WhatsApp…</p>}
   {notice&&!selectedCall&&<p role="status">{notice}</p>}
   {error&&<p role="alert" className={css.error}>{error}</p>}
   {needsPlay&&<button type="button" onClick={()=>{void audio.current?.play().then(()=>setNeedsPlay(false)).catch(()=>setError('Your browser blocked audio. Check its sound settings.'));}}><Volume2 size={18}/>Enable call audio</button>}
   </div>
   <details className={css.callSettings}><summary>কলের সেটিংস ও সাহায্য</summary>
   {snapshot.enabled&&<section className={css.routing} aria-label="কল রিসিভের ব্যবস্থা"><strong><Headset size={17}/> {snapshot.routing_mode==='staff'?'স্টাফ কল রিসিভ করবেন':'AI কল গ্রহণের ব্যবস্থা'}</strong><p>{snapshot.routing_mode==='staff'?'এই মোডে নতুন কলে AI যুক্ত হবে না। অনুমোদিত স্টাফ রিসিভ করে গ্রাহকের সঙ্গে কথা বলবেন।':'AI নতুন কল ধরতে পারে। স্টাফের সরাসরি কলের জন্য Master স্টাফ মোড বেছে নিতে পারেন।'}</p>{typeof snapshot.human_capacity==='number'&&<p>স্টাফ কলের সীমা: {snapshot.human_capacity} · চলমান কথোপকথন: {snapshot.active_staff_calls??0}। প্রতি স্টাফ একবারে একটি কল।</p>}{snapshot.configure&&<div><button type="button" aria-pressed={snapshot.routing_mode==='staff'} disabled={busy||snapshot.routing_mode==='staff'} onClick={()=>void setRouting('staff')}>স্টাফ মোড</button><button type="button" aria-pressed={snapshot.routing_mode==='ai'} disabled={busy||snapshot.routing_mode==='ai'} onClick={()=>void setRouting('ai')}>AI মোড</button></div>}</section>}
   {conversation&&snapshot.routing_mode!=='staff'&&<section className={css.aiPreference} aria-label="কলের AI নিয়ন্ত্রণ">
    <div><strong>কলের AI</strong><small>মেসেজের AI থেকে আলাদা নিয়ন্ত্রণ</small></div>
    <button type="button" role="switch" aria-label="কলের AI" aria-checked={aiPreferences?.call_ai_enabled??false} disabled={busy||!aiPreferences||aiPreferences.conversation!==conversation} onClick={()=>void toggleCallAi()}>{aiPreferences?(aiPreferences.call_ai_enabled?'চালু':'বন্ধ'):'লোড হচ্ছে…'}</button>
    {aiPreferences&&<p>মেসেজের AI: {aiPreferences.message_ai_enabled?'চালু':'বন্ধ'}।{aiPreferences.staff_paused?' Staff-pause চলছে—এখন AI কল ধরবে না।':' কর্মী কল গ্রহণ করলে তাঁর অগ্রাধিকার থাকবে।'}</p>}
   </section>}
   <footer>কল রিসিভ বা শুরু করলে মাইক্রোফোনের অনুমতি লাগবে। নতুন Android app-এ incoming-call notification চালু রাখুন। <Link href={company!=='alislah'?`/management/companies/${company}/calls`:'/management/dashboard/whatsapp-calls'}>কল ব্যবহারের পেজ</Link></footer>
   </details>
   </CallHistoryPanel>
  </section></div>}
 </>;
}
