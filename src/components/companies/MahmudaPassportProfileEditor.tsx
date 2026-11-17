'use client';
import {useEffect,useMemo,useRef,useState,type FormEvent}from 'react';
import {FileImage,RefreshCw,Save,ShieldCheck,X}from 'lucide-react';
import {createPassportProfileClient,PassportProfileError,type MahmudaPassportProfileDraft,type MahmudaPassportProfileSnapshot}from '@/lib/companies/mahmuda-passport-profile';
import s from './mahmuda-passport-profile.module.css';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const draftFrom=(data:MahmudaPassportProfileSnapshot):MahmudaPassportProfileDraft=>({name:data.profile.name,passportNo:data.profile.passportNo,mobile:data.profile.mobile,category:data.profile.category,rateType:data.profile.rateType,date:/^\d{4}-\d{2}-\d{2}$/.test(data.profile.date)?data.profile.date:'',reason:''});
export default function MahmudaPassportProfileEditor({id,onClose,onSaved,onEditScan}:{id:number;onClose:()=>void;onSaved:()=>void;onEditScan:()=>void}){
 const client=useMemo(()=>createPassportProfileClient(),[]),nameRef=useRef<HTMLInputElement>(null),dialogRef=useRef<HTMLDialogElement>(null);
 const[data,setData]=useState<MahmudaPassportProfileSnapshot>(),[draft,setDraft]=useState<MahmudaPassportProfileDraft>(),[loading,setLoading]=useState(true),[error,setError]=useState<PassportProfileError|null>(null),[saving,setSaving]=useState(false);
 const[pending,setPending]=useState<{revision:string;profile:MahmudaPassportProfileDraft}|null>(null);
 const locked=saving||pending!==null;
 useEffect(()=>{const dialog=dialogRef.current;dialog?.showModal();return()=>dialog?.close();},[]);
 useEffect(()=>{let active=true;client.read(id).then(v=>{if(active){setData(v);setDraft(draftFrom(v));}}).catch(e=>{if(active)setError(e instanceof PassportProfileError?e:new PassportProfileError('তথ্য লোড করা যায়নি।'));}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[client,id]);
 useEffect(()=>{if(data)nameRef.current?.focus();},[data]);
 async function reload(){setLoading(true);setError(null);try{const value=await client.read(id);setData(value);setDraft(draftFrom(value));}catch(e){setError(e instanceof PassportProfileError?e:new PassportProfileError('তথ্য লোড করা যায়নি।'));}finally{setLoading(false);}}
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!draft||!data||saving||error?.refreshRequired)return;
  const request=pending??{revision:data.profile.revision,profile:{...draft,name:draft.name.trim(),passportNo:draft.passportNo.trim().toUpperCase(),mobile:draft.mobile.trim(),category:draft.category.trim(),reason:draft.reason.trim()}};
  setSaving(true);setError(null);
  try{await client.save(id,request.revision,request.profile);setPending(null);onSaved();}
  catch(e){const issue=e instanceof PassportProfileError?e:new PassportProfileError('সংরক্ষণের ফল নিশ্চিত করা যায়নি। একই অনুরোধ আবার পাঠান।',true);setError(issue);setPending(issue.uncertain?request:null);}
  finally{setSaving(false);}
 }
 const categoryOptions=data?.categories.filter(c=>c.type===draft?.rateType)??[];
 const originalCategory=data?.profile.category;
 return <dialog ref={dialogRef} aria-modal="true" aria-labelledby="mahmuda-profile-heading" className={s.dialog} onCancel={event=>{event.preventDefault();if(!locked)onClose();}}>
   <header><div><p>Mahmuda Global · #{data?.profile.uniqueId||id}</p><h2 id="mahmuda-profile-heading">পাসপোর্টের তথ্য সম্পাদনা</h2></div><button type="button" disabled={locked} aria-label="পাসপোর্ট ফর্ম বন্ধ করুন" onClick={onClose}><X size={20}/></button></header>
   {loading?<div className={s.loading} role="status">পাসপোর্টের তথ্য লোড হচ্ছে…</div>:!data||!draft?<div className={s.loading} role="alert"><p>{error?.message||'তথ্য পাওয়া যায়নি।'}</p><button type="button" onClick={()=>{void reload();}}>আবার লোড করুন</button></div>:<form onSubmit={event=>{void submit(event);}}>
    <div className={s.body}>
     <div className={s.notice}><ShieldCheck size={21}/><p>পরিচয়, যোগাযোগ ও কাজের তথ্য সংশোধন করা যাবে। মূল প্যাকেজ, আদায়–বকেয়া, দায়িত্বপ্রাপ্ত স্টাফ ও তাঁর কমিশন অপরিবর্তিত থাকবে। সংশোধনের কারণসহ আগের ও নতুন তথ্য সংরক্ষিত থাকবে।</p></div>
     <fieldset disabled={locked||error?.refreshRequired} className={s.fields}>
      <label className={s.wide}>পুরো নাম<input ref={nameRef} required minLength={2} maxLength={160} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value.toUpperCase()})}/></label>
      <label>পাসপোর্ট নম্বর<input required minLength={5} maxLength={20} pattern="[A-Za-z0-9]{5,20}" value={draft.passportNo} onChange={e=>setDraft({...draft,passportNo:e.target.value.toUpperCase()})}/></label>
      <label>WhatsApp / মোবাইল<input required type="tel" minLength={7} maxLength={24} pattern={'\\+?[0-9 \\(\\)\\-]{7,24}'} value={draft.mobile} onChange={e=>setDraft({...draft,mobile:e.target.value})}/></label>
      <label>ক্যাটাগরির ধরন<select value={draft.rateType} onChange={e=>setDraft({...draft,rateType:e.target.value as 'Normal'|'B2B',category:''})}><option value="Normal">Normal</option><option value="B2B">B2B</option></select></label>
      <label>কাজের ক্যাটাগরি<select required value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}><option value="">ক্যাটাগরি নির্বাচন করুন</option>{originalCategory&&data.profile.rateType===draft.rateType&&!categoryOptions.some(c=>c.trade===originalCategory)&&<option value={originalCategory}>{originalCategory} (বর্তমান)</option>}{categoryOptions.map((c,i)=><option key={`${c.trade}:${i}`} value={c.trade}>{c.trade}</option>)}</select></label>
      <label>রেজিস্ট্রেশনের তারিখ<input required type="date" min="1900-01-01" max={today()} value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label>
      <div className={s.context}><span>দায়িত্বপ্রাপ্ত স্টাফ</span><strong>{data.profile.staffName||'—'}</strong><span>মূল প্যাকেজ</span><strong>৳ {data.profile.baseAmount.toLocaleString('bn-BD')}</strong></div>
      <label className={s.wide}>সংশোধনের কারণ<textarea required minLength={5} maxLength={500} rows={2} value={draft.reason} onChange={e=>setDraft({...draft,reason:e.target.value})} placeholder="কোন তথ্য কেন সংশোধন করছেন লিখুন"/></label>
     </fieldset>
     {error&&<div className={s.error} role="alert"><p>{error.message}</p>{error.refreshRequired&&<button type="button" onClick={()=>{void reload();}}><RefreshCw size={15}/>সর্বশেষ তথ্য লোড করুন</button>}</div>}
     {pending&&<p className={s.pending} role="status">ফল নিশ্চিত না হওয়া পর্যন্ত ফর্মের তথ্য বদলাবেন না। একই অনুরোধ আবার পাঠান।</p>}
    </div>
    <footer><button type="button" disabled={locked} onClick={onEditScan}><FileImage size={16}/>স্ক্যান কপি সম্পাদনা</button><div><button type="button" disabled={locked} onClick={onClose}>বাতিল</button><button className={s.primary} type="submit" disabled={saving||error?.refreshRequired}><Save size={16}/>{saving?'সংরক্ষণ হচ্ছে…':pending?'একই অনুরোধ আবার পাঠান':'তথ্য সংরক্ষণ করুন'}</button></div></footer>
   </form>}
 </dialog>;
}
