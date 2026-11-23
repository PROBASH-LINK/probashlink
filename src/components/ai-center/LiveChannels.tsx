'use client';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ChevronRight,LoaderCircle,Radio,ShieldCheck} from 'lucide-react';
import {aiRequest} from './client';
import styles from './ai-center.module.css';
import WhatsAppHealth from './WhatsAppHealth';
type ChannelState={channel:string;account_id:string;enabled:boolean;webhook_verified_at:string|null;verified_at:string};
type LiveState={channels:ChannelState[];queue:Record<string,number>;signatureReady:boolean;signatureReadyByChannel?:Record<string,boolean>;verifyReady:boolean;training:boolean;webhook:string};
export default function LiveChannels({training,setTraining}:{training:boolean;setTraining:(value:boolean)=>Promise<void>}){
  const query=useQuery({queryKey:['ai-center','channels'],queryFn:()=>aiRequest<LiveState>('channels'),retry:false,refetchInterval:30000});
  const conversations=useQuery({queryKey:['ai-center','conversations'],queryFn:()=>aiRequest<{rows:{id:string;contact_name:string;phone_number:string;is_ai_active:boolean}[]}>('conversations'),retry:false});
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[checks,setChecks]=useState<{channel:string;ok:boolean;name?:string;error?:string}[]>([]);
  const [setup,setSetup]=useState<{app_id:string;app_name:string;waba_id:string;phone_id:string;current_callback:string|null;callback_url:string;registered:boolean}|null>(null);
  const [notificationTemplates,setNotificationTemplates]=useState<{name:string;status:string;category?:string;error?:string;detail?:string}[]>([]);
  const currentCallback=setup?.registered?setup.callback_url:setup?.current_callback;
  const labels:Record<string,string>={whatsapp:'WhatsApp',facebook_1:'Facebook page 1',facebook_2:'Facebook page 2'};
  const errors:Record<string,string>={PROVIDER_REJECTED:'Token বা account access গ্রহণ করেনি',TOKEN_REQUIRED:'Token প্রয়োজন',PHONE_ID_REQUIRED:'Phone ID প্রয়োজন',PROVIDER_UNAVAILABLE:'Provider পাওয়া যাচ্ছে না'};
  async function action(run:()=>Promise<unknown>){setBusy(true);setError('');try{await run();await Promise.all([query.refetch(),conversations.refetch()]);}catch(error){setError((error as Error).message);}finally{setBusy(false);}}
  return <div className={styles.livePanel}>
    <div className={styles.modeNote}><ShieldCheck size={23}/><div><strong>{query.isPending?'Channel status লোড হচ্ছে…':query.error?'Channel status পাওয়া যায়নি':query.data?.channels.some(c=>c.enabled)?'Live auto-reply চালু':'Auto-reply প্রস্তুতি'}</strong><p>Channel যাচাই → Meta-তে webhook যুক্ত → auto-reply চালু।</p></div></div>
    {query.error&&<p className={styles.error} role="alert">{query.error.message}</p>}
    <button className={styles.secondary} disabled={busy} onClick={()=>action(async()=>{const result=await aiRequest<{results:typeof checks}>('inspect-channels','POST',{});setChecks(result.results);})}>{busy?<LoaderCircle className={styles.spin} size={16}/>:<Radio size={16}/>}Channel access যাচাই করুন</button>
    {checks.map(c=><p className={c.ok?styles.success:styles.error} key={c.channel}>{labels[c.channel]} · {c.ok?c.name||'যাচাই হয়েছে':errors[c.error||'']||'সংযোগ যাচাই হয়নি'}</p>)}
    <div style={{marginTop:12}}><WhatsAppHealth/></div>
    <details className={styles.advanced}><summary>Official notification templates</summary>
      <p>Lead, follow-up, report, receipt ও workflow-এর text/PDF/ছবি। Template approval ও delivery আলাদাভাবে যাচাই হয়।</p>
      <button disabled={busy} className={styles.secondary} onClick={()=>action(async()=>{const r=await aiRequest<{templates:typeof notificationTemplates}>('notification-templates','POST',{});setNotificationTemplates(r.templates);})}>Notification template status</button>
      <button disabled={busy} className={styles.secondary} onClick={()=>action(async()=>{const r=await aiRequest<{templates:typeof notificationTemplates}>('notification-templates-create','POST',{});setNotificationTemplates(r.templates);})}>Submit missing notification templates</button>
      {notificationTemplates.map(t=><p key={t.name}>{t.name} · {t.status} {t.category||''} {t.error||''} {t.detail||''}</p>)}
    </details>
    {query.data&&<><label className={styles.field} style={{marginTop:18}}>Webhook callback URL<input readOnly value={query.data.webhook} onFocus={e=>e.currentTarget.select()}/></label><p className={styles.setupNote}>Meta app-এ এই URL ও আপনার verify token দিন। WhatsApp-এর messages এবং Messenger-এর messages subscription যুক্ত করুন।</p>
      <div className={styles.readiness}><span data-ready={query.data.signatureReady}>{query.data.signatureReady?'✓':'○'} App signature secret</span><span data-ready={query.data.verifyReady}>{query.data.verifyReady?'✓':'○'} Verify token</span></div>
      <button className={styles.secondary} disabled={busy} onClick={()=>action(async()=>setSetup(await aiRequest('whatsapp-setup-inspect','POST',{})))}>WhatsApp webhook setup যাচাই</button>
      {setup&&<div className={styles.modeNote} style={{marginTop:14}}><div><strong>{setup.app_name} · {setup.app_id}</strong><p>Phone {setup.phone_id} · Business account {setup.waba_id}</p><p>বর্তমান callback: {currentCallback?new URL(currentCallback).origin+new URL(currentCallback).pathname:'কোনো callback নেই'}</p><p>{setup.registered?'Webhook registration যাচাই হয়েছে।':'এই app-এর WhatsApp webhook dashboard-এর সঙ্গে যুক্ত হবে।'}</p>{!setup.registered&&<button className={styles.primary} disabled={busy} onClick={()=>action(async()=>setSetup(await aiRequest('whatsapp-setup-apply','POST',{})))}>Meta-তে webhook যুক্ত করুন</button>}</div></div>}
      <button className={styles.secondary} disabled={busy} onClick={()=>action(async()=>{await aiRequest('facebook-setup-apply','POST',{});})}>Facebook Messenger ও Comments যুক্ত করুন</button>
      <label className={styles.modeToggle}><input type="checkbox" checked={training} disabled={busy} onChange={e=>action(()=>setTraining(e.target.checked))}/><span>Training / human review<small>চালু থাকলে AI গ্রাহককে নিজে উত্তর পাঠাবে না।</small></span></label>
      {query.data.channels.filter(c=>c.channel!=='ultramsg').map(c=><div className={styles.channelRow} key={c.channel}><div><strong>{labels[c.channel]||c.channel}</strong><small>{c.account_id} · {c.webhook_verified_at?'Webhook verified':'Webhook verify বাকি'}</small></div><button className={c.enabled?styles.secondary:styles.primary} disabled={busy||(!c.enabled&&(!(query.data?.signatureReadyByChannel?.[c.channel]??query.data?.signatureReady)||!c.webhook_verified_at||training))} onClick={()=>action(()=>aiRequest('channels','PATCH',{channel:c.channel,enabled:!c.enabled}))}>{c.enabled?'Pause':'Auto-reply চালু'}</button></div>)}
      <div className={styles.queue}><span>Queued <strong>{query.data.queue.queued||0}</strong></span><span title="Provider গ্রহণ করেছে; delivery নিশ্চিত করতে inbox দেখুন">Accepted / sent <strong>{query.data.queue.sent||0}</strong></span><span>Failed <strong>{query.data.queue.failed||0}</strong></span><span>Review <strong>{query.data.queue.review||0}</strong></span><button className={styles.textButton} disabled={busy||!(query.data.queue.queued||query.data.queue.processing)} onClick={()=>action(()=>aiRequest('process-queue','POST',{}))}>Pending process <ChevronRight size={14}/></button></div>
    </>}
    <details className={styles.advanced}><summary>Human takeover <ChevronRight size={16}/></summary><p className={styles.setupNote}>AI বন্ধ করলে পরবর্তী উত্তর আপনার টিম দেবে। ইতিমধ্যে provider-এ পাঠানো বার্তা ফেরানো যাবে না।</p>{conversations.error&&<p role="alert" className={styles.error}>{conversations.error.message}</p>}{conversations.data?.rows.map(row=><div className={styles.channelRow} key={row.id}><div><strong>{row.contact_name||row.phone_number}</strong><small>{row.is_ai_active?'AI permitted':'Human takeover'}</small></div><button disabled={busy} className={styles.secondary} onClick={()=>action(()=>aiRequest('takeover','PATCH',{id:row.id,active:!row.is_ai_active}))}>{row.is_ai_active?'Take over':'Resume AI'}</button></div>)}</details>
    {error&&<p role="alert" className={styles.error}>{error}</p>}
  </div>;
}
