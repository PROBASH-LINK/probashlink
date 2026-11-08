'use client';
import {useState} from 'react';
import {CheckCircle2,LoaderCircle,PlugZap,ShieldCheck} from 'lucide-react';
import {aymanProviderSelftest,aymanWhatsappConnect,type AymanProviderSelftest,type AymanWhatsappConnect} from '@/lib/master-ai/ayman-provider-selftest-contract';
import s from './master-ai.module.css';
type DiagnosticValue=boolean|number|null;
const diagnosticValue=(value:DiagnosticValue)=>value===null?'null (যাচাই হয়নি)':typeof value==='boolean'?`${value} (${value?'হ্যাঁ':'না'})`:String(value);
function ConnectionDetails({result}:{result:AymanProviderSelftest}){
 const m=result.messenger,w=result.whatsapp,a=result.openai,d=result.signedDispatch;
 const rows:ReadonlyArray<readonly[string,DiagnosticValue]>=[
  ['Facebook · configured',m.configured],['Facebook · pageMatches',m.pageMatches],['Facebook · appMatches',m.appMatches],['Facebook · permissionsReady',m.permissionsReady],['Facebook · messagesSubscribed',m.messagesSubscribed],['Facebook · feedSubscribed',m.feedSubscribed],['Facebook · status',m.status],['Facebook · errorCode',m.errorCode],
  ['WhatsApp · configured',w.configured],['WhatsApp · ready',w.ready],['WhatsApp · wabaMatches',w.wabaMatches],['WhatsApp · phoneMatches',w.phoneMatches],['WhatsApp · appMatches',w.appMatches],['WhatsApp · permissionsReady',w.permissionsReady],['WhatsApp · cloudApi',w.cloudApi],['WhatsApp · businessApp',w.businessApp],['WhatsApp · status',w.status],['WhatsApp · errorCode',w.errorCode],
  ['AI · ready',a.ready],['AI · status',a.status],['AI · errorCode',a.errorCode],['মেসেজ গ্রহণ · accepted',d.accepted],['মেসেজ গ্রহণ · status',d.status],['মেসেজ গ্রহণ · errorCode',d.errorCode],
 ];
 return <details><summary>সংযোগের বিস্তারিত</summary><p>Master-এর জন্য প্রতিটি সংযোগের যাচাই ও নিরাপদ ফলাফল দেখানো হচ্ছে। null মানে যাচাই সম্পন্ন হয়নি।</p><div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'left'}}><thead><tr><th scope="col">যাচাই</th><th scope="col">ফলাফল</th></tr></thead><tbody>{rows.map(([name,value])=><tr key={name}><th scope="row">{name}</th><td>{diagnosticValue(value)}</td></tr>)}</tbody></table></div></details>;
}
export default function AymanProviderSelftestPanel(){
 const [busy,setBusy]=useState(false),[result,setResult]=useState<AymanProviderSelftest|null>(null),[error,setError]=useState('');
 const [reviewConnect,setReviewConnect]=useState(false),[connectBusy,setConnectBusy]=useState(false),[connectResult,setConnectResult]=useState<AymanWhatsappConnect|null>(null),[connectError,setConnectError]=useState('');
 async function inspect(){
  if(busy||connectBusy)return;setBusy(true);setError('');setResult(null);setReviewConnect(false);setConnectResult(null);setConnectError('');
  try{
   const response=await fetch('/api/admin/ai/ayman/provider-selftest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'inspect'}),cache:'no-store',signal:AbortSignal.timeout(105000)});
   const value=await response.json();if(!response.ok)throw Error();setResult(aymanProviderSelftest(value));
  }catch{setError('সংযোগ পরীক্ষা সম্পন্ন হয়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।');}
  finally{setBusy(false);}
 }
 async function connect(){
  if(!reviewConnect||busy||connectBusy)return;setConnectBusy(true);setConnectResult(null);setConnectError('');
  try{
   const response=await fetch('/api/admin/ai/ayman/whatsapp-connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'connect-whatsapp',confirm:true}),cache:'no-store',signal:AbortSignal.timeout(105000)});
   const value=await response.json();if(!response.ok)throw Error();setConnectResult(aymanWhatsappConnect(value));setReviewConnect(false);
  }catch{setConnectError('WhatsApp সংযোগের ফল নিশ্চিত হয়নি। সংযোগের অবস্থা আবার যাচাই করুন।');}
  finally{setConnectBusy(false);}
 }
 const messenger=result?.messenger;
 const messengerReady=messenger?.configured&&messenger.pageMatches&&messenger.appMatches&&messenger.permissionsReady&&messenger.messagesSubscribed&&messenger.feedSubscribed;
 const whatsapp=result?.whatsapp;
 const whatsappIdentityReady=whatsapp?.wabaMatches&&whatsapp.phoneMatches&&whatsapp.appMatches&&whatsapp.permissionsReady&&whatsapp.cloudApi===true;
 return <section className={s.panel} aria-labelledby="ayman-provider-selftest-title"><h2 id="ayman-provider-selftest-title"><PlugZap size={20}/> AYMAN · সংযোগ পরীক্ষা</h2>
 <p>AI, Facebook ও WhatsApp-এর নিজস্ব সংযোগ পরীক্ষা করুন। এই পরীক্ষায় গ্রাহককে কোনো মেসেজ পাঠানো হয় না।</p>
 <div className={s.actions}><button disabled={busy||connectBusy} onClick={inspect}>{busy?<><LoaderCircle size={16}/> পরীক্ষা চলছে…</>:<><CheckCircle2 size={16}/> সংযোগ পরীক্ষা করুন</>}</button><button disabled={busy||connectBusy||reviewConnect||!whatsapp?.configured||!whatsappIdentityReady} onClick={()=>{setReviewConnect(true);setConnectResult(null);setConnectError('');}}><ShieldCheck size={16}/> WhatsApp CRM সংযোগ পর্যালোচনা</button></div>
 {reviewConnect&&<div role="region" aria-label="AYMAN WhatsApp সংযোগ পরিবর্তন পর্যালোচনা"><h3>WhatsApp সংযোগ পরিবর্তন পর্যালোচনা</h3><p>নিশ্চিত করলে যাচাইকৃত AYMAN WhatsApp অ্যাকাউন্টের নতুন মেসেজ গ্রহণের সংযোগ AYMAN CRM-এর সঙ্গে যুক্ত হবে। সিস্টেম অ্যাকাউন্ট, নম্বর, অ্যাপ ও প্রয়োজনীয় অনুমতি পুনরায় যাচাই করবে।</p><div className={s.actions}><button disabled={busy||connectBusy} onClick={connect}>{connectBusy?'সংযোগ যাচাই হচ্ছে…':'AYMAN WhatsApp সংযোগ নিশ্চিত করুন'}</button><button disabled={connectBusy} onClick={()=>setReviewConnect(false)}>বাতিল</button></div></div>}
 {connectError&&<p className={s.error} role="alert">{connectError}</p>}
 {connectResult&&<div role="status"><p>{connectResult.connected&&connectResult.callbackVerified&&connectResult.phoneOverrideSafe?'AYMAN WhatsApp CRM সংযোগ যাচাই সফল।':'WhatsApp CRM সংযোগ যাচাই অসম্পূর্ণ।'}</p><p>connected: {diagnosticValue(connectResult.connected)} · callbackVerified: {diagnosticValue(connectResult.callbackVerified)} · phoneOverrideSafe: {diagnosticValue(connectResult.phoneOverrideSafe)} · status: {diagnosticValue(connectResult.status)} · errorCode: {diagnosticValue(connectResult.errorCode)}</p></div>}
 {error&&<p className={s.error} role="alert">{error}</p>}
 {result&&<div role="status" aria-live="polite"><p>পরীক্ষার সময়: {new Date(result.checkedAt).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})}</p>
 <ul><li>AI: <strong>{result.openai.ready?'পরীক্ষা সফল':'যাচাই সম্পন্ন হয়নি'}</strong></li>
 <li>Facebook Page ও কমেন্ট: <strong>{messengerReady?'প্রস্তুত':'প্রয়োজনীয় সংযোগ বা অনুমতি অসম্পূর্ণ'}</strong></li>
 <li>মেসেজ গ্রহণের সংযোগ: <strong>{result.signedDispatch.accepted?'পরীক্ষা সফল':'যাচাই সম্পন্ন হয়নি'}</strong></li>
 <li>WhatsApp: <strong>{result.whatsapp.ready?'প্রস্তুত':result.whatsapp.configured?'সেটআপ অসম্পূর্ণ':'এখনো যুক্ত হয়নি'}</strong></li>
 <li>WhatsApp অ্যাকাউন্ট, নম্বর, অ্যাপ ও API অনুমতি: <strong>{whatsappIdentityReady?'যাচাই সফল':'যাচাই সম্পন্ন হয়নি'}</strong></li>
 <li>WhatsApp Cloud API: <strong>{whatsapp?.cloudApi===true?'শনাক্ত হয়েছে':whatsapp?.cloudApi===false?'শনাক্ত হয়নি':'যাচাই হয়নি'}</strong> · Business App: <strong>{whatsapp?.businessApp===true?'সংযুক্ত':whatsapp?.businessApp===false?'সংযুক্ত নয়':'যাচাই হয়নি'}</strong></li></ul>
 {whatsapp?.businessApp===true&&<p>মোবাইল অ্যাপের উত্তর, আগের চ্যাট ও AI বিরতি আলাদাভাবে পরীক্ষা করতে হবে।</p>}
 <ConnectionDetails result={result}/>
 <p>গ্রাহকের আসল মেসেজ আসা ও উত্তরের ডেলিভারি আলাদাভাবে পরীক্ষা করতে হবে।</p></div>}
 </section>;
}
