'use client';
import {useEffect,useState} from 'react';
import {Download,LockKeyhole,PlusCircle,RefreshCw} from 'lucide-react';
import {dateText,localNow,money,sameId,serviceCatalogue,validSnapshot,type FinanceCommand,type FinanceSnapshot} from './types';
import {privateReportCsv,serviceFinancialResults,canCloseCancelledServiceCost} from './private-report';
import s from './finance.module.css';
export default function MasterFinancePanel({data,command}:{data:FinanceSnapshot;command:FinanceCommand}){
 const [passportScope,setPassportScope]=useState('');
 const [scoped,setScoped]=useState<{passportId:string;source:FinanceSnapshot;value:FinanceSnapshot}|null>(null);
 const [scopeError,setScopeError]=useState('');
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{
  if(!passportScope||!data.context.isMaster)return;
  const abort=new AbortController();
  fetch(`/api/mahmuda-finance?passport_id=${encodeURIComponent(passportScope)}`,{cache:'no-store',signal:abort.signal})
   .then(async response=>{
    const body:unknown=await response.json();
    if(!response.ok)throw Error('এই পাসপোর্টের ব্যক্তিগত হিসাব লোড হয়নি। আবার চেষ্টা করুন।');
    if(!validSnapshot(body)||!body.context.isMaster||body.context.userId!==data.context.userId||!body.privateSummary||!body.privateCosts
      ||body.passports.length!==1||body.passports.some(row=>!sameId(row.id,passportScope))||body.services.some(row=>!sameId(row.passportId,passportScope))
      ||body.privateCosts.some(row=>!sameId(row.passportId,passportScope)))throw Error('নির্বাচিত পাসপোর্টের হিসাব যাচাই হয়নি। আবার চেষ্টা করুন।');
    if(!abort.signal.aborted){setScoped({passportId:passportScope,source:data,value:body});setScopeError('');}
   }).catch(error=>{if(!abort.signal.aborted)setScopeError(error instanceof Error?error.message:'হিসাব লোড হয়নি।');});
  return()=>abort.abort();
 },[data,passportScope,refresh]);
 if(!data.context.isMaster||!data.privateSummary||!data.privateCosts)return null;
 const selectedPassport=data.passports.find(row=>sameId(row.id,passportScope));
 const scopedData=passportScope?(scoped?.passportId===passportScope&&scoped.source===data?scoped.value:null):data;
 const label=selectedPassport?`${selectedPassport.passportNo} · ${selectedPassport.name}`:'সব পাসপোর্ট ও সাধারণ ব্যবস্থাপনা ব্যয়';
 const scopedCommand:FinanceCommand=async(...args)=>{await command(...args);setRefresh(value=>value+1);};
 function download(){if(!scopedData)return;const blob=new Blob([privateReportCsv(scopedData,label)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`mahmuda-private-${passportScope||'all'}.csv`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <>
  <div className={s.toolbar}>
   <label className={s.field} style={{marginBottom:0,flex:1}}>ব্যক্তিগত হিসাবের পাসপোর্ট<select value={passportScope} onChange={event=>{setPassportScope(event.target.value);setScopeError('');setScoped(null);}}><option value="">সব পাসপোর্ট ও সাধারণ ব্যয়</option>{data.passports.map(row=><option key={row.id} value={String(row.id)}>{row.passportNo} · {row.name}</option>)}</select></label>
   <button type="button" disabled={!scopedData||!!scopeError} onClick={download}><Download size={16}/>নির্বাচিত হিসাব CSV</button>
  </div>
  <p className={s.help}><strong>{label}</strong>{passportScope?' — শুধু এই পাসপোর্টে নথিভুক্ত আয়, ব্যয় ও দায়। সাধারণ বিজ্ঞাপন/ভিডিও ব্যয় নিজের থেকে ভাগ করে বসানো হয়নি।':' — পাসপোর্টের সেবা ও সাধারণ ব্যবস্থাপনা ব্যয়সহ পূর্ণ হিসাব।'}</p>
  {scopeError?<div role="alert" className={s.error}>{scopeError}<button type="button" onClick={()=>{setScopeError('');setScoped(null);setRefresh(value=>value+1);}}><RefreshCw size={14}/>আবার চেষ্টা করুন</button></div>:scopedData?<PrivateFinanceContent key={passportScope||'all'} data={scopedData} command={scopedCommand} passportScope={passportScope}/>:<div role="status" className={s.skeleton}>নির্বাচিত পাসপোর্টের হিসাব লোড হচ্ছে…</div>}
 </>;
}

function PrivateFinanceContent({data,command,passportScope}:{data:FinanceSnapshot;command:FinanceCommand;passportScope:string}){
 const [mode,setMode]=useState<'service'|'marketing'>('service'),[serviceId,setServiceId]=useState(''),[category,setCategory]=useState('medical_extra'),[amount,setAmount]=useState(''),[note,setNote]=useState(''),[proof,setProof]=useState(''),[campaign,setCampaign]=useState(''),[expenseDate,setExpenseDate]=useState(()=>localNow().slice(0,10)),[covered,setCovered]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 if(!data.context.isMaster||!data.privateSummary||!data.privateCosts)return null;
 const summary=data.privateSummary;
 const serviceResults=serviceFinancialResults(data);
 const selected=data.services.find(x=>x.id===serviceId);
 const notIncurred=mode==='service'&&category==='service_not_incurred';
 const canCloseWithoutCost=!!selected&&canCloseCancelledServiceCost(data,selected)&&!data.privateCosts.some(row=>row.serviceId===selected.id&&row.category==='service_not_incurred');
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');setNotice('');try{
  if(mode==='service'){
   if(!selected)throw Error('একটি সেবা নির্বাচন করুন।');
   if(notIncurred&&!canCloseWithoutCost)throw Error('শুধু বাতিল, পরিশোধিত এবং বুকিং না হওয়া অপেক্ষমাণ সেবার শূন্য খরচ নিশ্চিত করা যাবে।');
   await command('record_service_cost',{serviceId:selected.id,amount:covered||notIncurred?0:Number(amount),category:covered?(selected.service==='mofa_finger'?'mofa_actual':'manpower_actual'):category,note:note.trim().replace(/\s+/g,' '),proof:proof.trim().replace(/\s+/g,' '),expenseDate,coveredElsewhere:covered},selected.revision);
  }else await command('record_marketing_cost',{amount:Number(amount),category,note:note.trim().replace(/\s+/g,' '),proof:proof.trim().replace(/\s+/g,' '),expenseDate,...(passportScope?{passportId:passportScope}:{}),...(campaign.trim()?{campaign:campaign.trim()}:{})},passportScope?data.passports[0]?.revision??null:null);
  setNotice('খরচের রেকর্ড সংরক্ষণ হয়েছে।');setAmount('');setNote('');setProof('');setCampaign('');setCovered(false);
 }catch(err){setError(err instanceof Error?err.message:'খরচ সংরক্ষণ নিশ্চিত হয়নি।');}finally{setBusy(false);}}
 return <>
  <div className={s.notice}><LockKeyhole size={17}/><span>এই অংশ শুধু আপনার Master অ্যাকাউন্টে দেখা যায়। কোম্পানির Admin, HR ও Staff এই খরচ বা লাভের তথ্য পান না।</span></div>
  {(summary.unrecordedBaseCostCount>0||summary.openPremiumRiskCount>0)&&<div className={s.warning}>মূল সেবাখরচ নথিভুক্ত হয়নি: {summary.unrecordedBaseCostCount.toLocaleString('bn-BD')}টি। প্রিমিয়াম তাকামুলের অবশিষ্ট বুকিংয়ের ঝুঁকি আছে: {summary.openPremiumRiskCount.toLocaleString('bn-BD')}টি। কাজ শেষ বা খরচ নিশ্চিত না হওয়া পর্যন্ত চূড়ান্ত লাভ দেখানো হচ্ছে না।</div>}
  {(summary.openMedicalRiskCount??0)>0&&<div className={s.warning}>{summary.openMedicalRiskCount?.toLocaleString('bn-BD')}টি মেডিকেলের অতিরিক্ত খরচের দায়িত্ব এখনো খোলা আছে। কাজ সম্পন্নের প্রমাণ নথিভুক্ত না হওয়া পর্যন্ত চূড়ান্ত লাভ দেখানো হচ্ছে না।</div>}
  {summary.unresolvedManpowerCount>0&&<div className={s.warning}>{summary.unresolvedManpowerCount.toLocaleString('bn-BD')}টি মানপাওয়ার সেবায় অফিস বা যাত্রীর আলাদা সরকারি/গেটওয়ে খরচের প্রমাণ নথিভুক্ত বাকি। প্রসেসিং সার্ভিস চার্জ আপনার আয়; আলাদা পরিশোধের প্রমাণ বা আপনার প্রকৃত ব্যয় নথিভুক্ত না হওয়া পর্যন্ত চূড়ান্ত লাভ অসম্পূর্ণ।</div>}
  <div className={s.metrics}>
   <article className={s.metric}><p>সেবায় আদায়</p><strong>{money(summary.serviceRevenue)}</strong><small>যাচাইকৃত সেবা-পেমেন্ট</small></article>
   <article className={s.metric}><p>সেবার নথিভুক্ত খরচ</p><strong>{money(summary.serviceCosts)}</strong><small>মূল খরচ ও অতিরিক্ত ব্যয়</small></article>
   <article className={s.metric}><p>বিজ্ঞাপন, ভিডিও ও অন্যান্য</p><strong>{money(summary.generalExpenses)}</strong><small>{passportScope?'এই পাসপোর্টের নামে নথিভুক্ত ব্যবস্থাপনা ব্যয়':'পাসপোর্ট না আসা প্রচারের খরচও অন্তর্ভুক্ত'}</small></article>
   <article className={s.metric}><p>{summary.profitComplete?'মোট লাভ / লোকসান':'নথিভুক্ত হিসাবে বর্তমান ফল'}</p><strong className={summary.recordedContribution<0?s.negative:s.positive}>{money(summary.profitComplete?summary.grossProfit:summary.recordedContribution)}</strong><small>{summary.profitComplete?'কমিশন, সেবার খরচ ও বাতিলের স্টাফ-দায়সহ':'খোলা খরচ ও বুকিংয়ের ঝুঁকি আছে; চূড়ান্ত লাভ নয়'}</small></article>
  </div>
  <div className={s.metrics}>
   <article className={s.metric}><p>অফিস থেকে কমিশন পাওয়া</p><strong>{money(summary.commissionReceived)}</strong></article>
   <article className={s.metric}><p>কমিশনের পাওনা</p><strong>{money(summary.commissionReceivable)}</strong></article>
   <article className={s.metric}><p>স্টাফকে দেওয়া অগ্রিম</p><strong>{money(summary.staffAdvanced)}</strong><small>এটি খরচ/ফেরতযোগ্য অগ্রিমের হিসাব</small></article>
   <article className={s.metric}><p>অফিস থেকে অগ্রিম ফেরত</p><strong>{money(summary.reimbursementReceived)}</strong><small>এই অর্থ নতুন আয় বা লাভ নয়</small></article>
  </div>
  <div className={s.notice}>অর্জিত ব্যবস্থাপনা কমিশন {money(summary.earnedCommission)} · বাতিল পাসপোর্টে ফেরত না পাওয়া স্টাফের অগ্রিম {money(summary.cancelledStaffLoss)} · বাতিল হলেও বাকি অর্জিত স্টাফ-দায় {money(summary.unpaidCancelledStaffLiability)}। এগুলো হিসাবের ফলে অন্তর্ভুক্ত।</div>
  <section className={s.panel}><div className={s.panelHead}><div><h2>প্রতিটি সেবার আয়, খরচ ও ফল</h2><p>আদায় যাচাই এবং খরচ/বুকিংয়ের ঝুঁকি নিশ্চিত হলে লাভ দেখানো হয়</p></div></div>
   {!serviceResults.length?<p className={s.empty}>এই পরিসরে কোনো সেবা নেই।</p>:<div className={s.tableWrap}><table className={s.table}><thead><tr><th>পাসপোর্ট / সেবা</th><th>যাচাইকৃত নিট আয়</th><th>নথিভুক্ত খরচ</th><th>বর্তমান ফল</th><th>সেবায় লাভ / লোকসান</th><th>হিসাবের অবস্থা</th></tr></thead><tbody>{serviceResults.map(row=><tr key={row.serviceId}><td><strong>{row.passportNo}</strong><small>{row.passengerName}</small><small>{row.serviceTitle}</small></td><td className={s.amount}>{money(row.revenue)}{row.refunded>0&&<small>ফেরত {money(row.refunded)}</small>}</td><td className={s.amount}>{money(row.costs)}</td><td className={`${s.amount} ${row.recordedResult<0?s.negative:''}`}>{money(row.recordedResult)}</td><td className={`${s.amount} ${row.profit!==null&&row.profit<0?s.negative:''}`}>{money(row.profit)}</td><td><span className={s.status} data-paid={row.complete}>{row.complete?'হিসাব সম্পূর্ণ':'অসম্পূর্ণ'}</span>{row.reasons.map(reason=><small key={reason}>{reason}</small>)}</td></tr>)}</tbody></table></div>}
   <div className={s.panelBody}><p className={s.help}>সেবার ফল = যাচাইকৃত সেবা-আয় − ওই সেবার নথিভুক্ত খরচ। ব্যবস্থাপনা কমিশন, সাধারণ ব্যয় এবং বাতিল পাসপোর্টের স্টাফ-দায় ওপরের সামগ্রিক হিসাবে যুক্ত আছে। অসম্পূর্ণ সারিতে বর্তমান ফল চূড়ান্ত লাভ নয়।</p></div>
  </section>
  <div className={s.split}>
   <section className={`${s.panel} ${s.privatePanel}`}><div className={s.panelHead}><div><h2>ব্যয়ের রেকর্ড</h2><p>প্রকৃত খরচ ও প্রমাণ সংরক্ষণ করুন</p></div><PlusCircle size={20}/></div><form className={s.panelBody} onSubmit={submit}>
    {error&&<div role="alert" className={s.error}>{error}</div>}{notice&&<div role="status" className={s.notice}>{notice}</div>}
    <label className={s.field}>খরচের ধরন<select value={mode} onChange={e=>{const next=e.target.value as 'service'|'marketing';setMode(next);setCategory(next==='service'?'medical_extra':'advertising');setCovered(false);}}><option value="service">পাসপোর্টের সেবার খরচ</option><option value="marketing">বিজ্ঞাপন / ভিডিও / অন্যান্য</option></select></label>
    {mode==='service'?<label className={s.field}>সেবা<select value={serviceId} required onChange={e=>{setServiceId(e.target.value);setCovered(false);const row=data.services.find(x=>x.id===e.target.value);setCategory(row?.service==='mofa_finger'?'mofa_actual':row?.service==='manpower'?'manpower_actual':row?.service==='medical'?'medical_extra':row?.service==='training'?'training_extra':row?.service.startsWith('takamul')?'takamul_extra':'service_other');}}><option value="">সেবা নির্বাচন করুন</option>{data.services.map(row=>{const p=data.passports.find(x=>sameId(x.id,row.passportId));return <option key={row.id} value={row.id}>{p?.passportNo??row.passportId} · {serviceCatalogue[row.service].title}</option>;})}</select></label>:<label className={s.field}>ক্যাম্পেইন / কাজের নাম<input value={campaign} maxLength={160} onChange={e=>setCampaign(e.target.value)} placeholder="যেমন: অক্টোবরের সৌদি নিয়োগ প্রচার"/></label>}
    <label className={s.field}>খাত<select value={category} onChange={e=>{setCategory(e.target.value);setCovered(false);}}>{mode==='marketing'?<><option value="advertising">পেইড বিজ্ঞাপন</option><option value="video">ভিডিও তৈরি</option><option value="other">অন্যান্য ব্যবস্থাপনা ব্যয়</option></>:<><option value="medical_extra">মেডিকেলের অতিরিক্ত খরচ</option><option value="mofa_actual">মোফা ও ফিঙ্গারের প্রকৃত খরচ</option><option value="manpower_actual">মানপাওয়ারের প্রকৃত পরিশোধ</option><option value="training_extra">ট্রেনিংয়ের অতিরিক্ত খরচ</option><option value="takamul_extra">তাকামুলের অতিরিক্ত খরচ</option><option value="service_other">অন্যান্য সেবাখরচ</option>{canCloseWithoutCost&&<option value="service_not_incurred">বাতিল সেবায় কোনো মূল খরচ হয়নি (যাচাইকৃত)</option>}</>}</select></label>
    {mode==='service'&&(selected?.service==='manpower'||selected?.service==='mofa_finger')&&!notIncurred&&<><p className={s.help}>সেবার প্রকৃত খরচের প্রমাণ লিখুন। অফিস বা যাত্রী খরচ আলাদাভাবে বহন করলে নিচের ঘোষণাটি যাচাই করে নির্বাচন করুন।</p><label className={s.check}><input type="checkbox" checked={covered} onChange={e=>setCovered(e.target.checked)}/>অফিস বা যাত্রী সরকারি/গেটওয়ে খরচ আলাদাভাবে পরিশোধ করেছেন; আমার এই সেবায় ওই খরচ শূন্য। নিচে তার প্রমাণ লিখছি।</label></>}
    <label className={s.field}>খরচের তারিখ<input type="date" value={expenseDate} onChange={e=>setExpenseDate(e.target.value)} required/></label>
    <label className={s.field}>টাকার পরিমাণ<input type="number" required={!covered&&!notIncurred} min="0.01" step="0.01" disabled={covered||notIncurred} value={covered||notIncurred?'0':amount} onChange={e=>setAmount(e.target.value)}/></label>
    <label className={s.field}>বিবরণ<textarea value={note} minLength={3} maxLength={500} onChange={e=>setNote(e.target.value)} required/></label>
    <label className={s.field}>রসিদ / লেনদেনের প্রমাণ<input value={proof} minLength={5} maxLength={500} onChange={e=>setProof(e.target.value)} required/></label>
    <button className={s.primary} disabled={busy} type="submit">{busy?'সংরক্ষণ হচ্ছে…':'খরচ সংরক্ষণ করুন'}</button>
   </form></section>
   <section className={s.panel}><div className={s.panelHead}><div><h2>খরচের ইতিহাস</h2><p>পাসপোর্ট, সেবা, খরচের তারিখ ও ক্যাম্পেইন</p></div></div>{!data.privateCosts.length?<p className={s.empty}>এখনো কোনো খরচের রেকর্ড নেই।</p>:<div className={s.tableWrap}><table className={s.table}><thead><tr><th>পাসপোর্ট / সেবা / খাত</th><th>তারিখ ও বিবরণ</th><th>পরিমাণ</th></tr></thead><tbody>{data.privateCosts.map(row=>{const passport=data.passports.find(p=>sameId(p.id,row.passportId)),service=data.services.find(item=>item.id===row.serviceId);return <tr key={row.id}><td><strong>{passport?.passportNo??'সাধারণ ব্যবস্থাপনা ব্যয়'}</strong>{passport&&<small>{passport.name}</small>}<small>{service?serviceCatalogue[service.service].title:'বিজ্ঞাপন, ভিডিও বা অন্যান্য'}</small><small>{({advertising:'পেইড বিজ্ঞাপন',video:'ভিডিও',medical_extra:'মেডিকেল অতিরিক্ত',medical_base:'মেডিকেল',takamul_booking:'তাকামুল বুকিং',training_base:'ট্রেনিং',training_extra:'ট্রেনিং অতিরিক্ত',mofa_actual:'মোফা ও ফিঙ্গারের প্রকৃত খরচ',manpower_actual:'মানপাওয়ার প্রকৃত খরচ',other:'অন্যান্য',service_not_incurred:'বাতিল সেবায় মূল খরচ হয়নি · যাচাইকৃত',service_other:'অন্যান্য সেবাখরচ',takamul_extra:'তাকামুল অতিরিক্ত'} as Record<string,string>)[row.category]??row.category}</small></td><td><strong>{row.expenseDate?dateText(`${row.expenseDate}T00:00:00+06:00`).split(',').slice(0,2).join(','):dateText(row.createdAt)}</strong>{row.campaign&&<small>ক্যাম্পেইন: {row.campaign}</small>}<small>{row.note}</small>{row.proof&&<small>প্রমাণ: {row.proof}</small>}{row.coveredElsewhere&&<small>অন্য পক্ষ বহন করেছে</small>}</td><td className={s.amount}>{money(row.amount)}</td></tr>;})}</tbody></table></div>}</section>
  </div>
 </>;
}
