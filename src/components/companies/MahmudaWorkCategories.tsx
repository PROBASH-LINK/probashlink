'use client';
import Image from 'next/image';
import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {CheckCircle2,Layers3,Pencil,Plus,RefreshCw,Search,X} from 'lucide-react';
import {companyDetails} from '@/lib/companies/catalog';
import {createMahmudaCategoryClient,WorkCategoryRequestError,type MahmudaCategoryDraft,type MahmudaCategorySnapshot,type MahmudaWorkCategory} from '@/lib/companies/mahmuda-work-category-client';
import s from './mahmuda-work-categories.module.css';

const amount=(value:number)=>`৳ ${value.toLocaleString('bn-BD')}`;
type Editor={id?:number;revision?:string;trade:string;type:'Normal'|'B2B'};
export function MahmudaWorkCategoryTable({rows,baseAmount,onEdit,disabled=false}:{rows:MahmudaWorkCategory[];baseAmount:number;onEdit:(row:MahmudaWorkCategory)=>void;disabled?:boolean}){
 return <div className={s.tableWrap}><table className={s.table}><thead><tr><th scope="col">কাজের ক্যাটাগরি</th><th scope="col">ধরন</th><th scope="col">গন্তব্য</th><th scope="col">অনুমোদিত মূল প্যাকেজ</th><th scope="col"><span className={s.srOnly}>পরিবর্তন</span></th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><th scope="row">{row.trade}</th><td><span className={s.badge}>{row.type}</span></td><td>{row.destination}</td><td className={s.amount}>{amount(baseAmount)}</td><td><button type="button" disabled={disabled} onClick={()=>onEdit(row)} aria-label={`${row.trade} সম্পাদনা করুন`}><Pencil size={14}/>সম্পাদনা</button></td></tr>)}</tbody></table></div>;
}
export default function MahmudaWorkCategories(){
 const client=useMemo(()=>createMahmudaCategoryClient(),[]);
 const [data,setData]=useState<MahmudaCategorySnapshot>(),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState('');
 const [filter,setFilter]=useState<'Normal'|'B2B'>('Normal'),[search,setSearch]=useState(''),[editor,setEditor]=useState<Editor|null>(null);
 const [saving,setSaving]=useState(false),[pending,setPending]=useState<MahmudaCategoryDraft|null>(null),[saveError,setSaveError]=useState<WorkCategoryRequestError|null>(null),[success,setSuccess]=useState('');
 const nameInput=useRef<HTMLInputElement>(null),requestGeneration=useRef(0),mounted=useRef(true);
 async function load(){
  const generation=++requestGeneration.current;setLoading(true);setLoadError('');
  try{const snapshot=await client.load();if(mounted.current&&generation===requestGeneration.current)setData(snapshot);}catch(error){if(mounted.current&&generation===requestGeneration.current){setData(undefined);setLoadError(error instanceof Error?error.message:'ক্যাটাগরি লোড করা যায়নি।');}}finally{if(mounted.current&&generation===requestGeneration.current)setLoading(false);}
 }
 useEffect(()=>{let active=true;mounted.current=true;client.load().then(snapshot=>{if(active)setData(snapshot);}).catch(error=>{if(active)setLoadError(error instanceof Error?error.message:'ক্যাটাগরি লোড করা যায়নি।');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;mounted.current=false;};},[client]);
 const editorKey=editor?String(editor.id??'new'):null;
 useEffect(()=>{if(editorKey)nameInput.current?.focus();},[editorKey]);
 const locked=saving||pending!==null;
 function edit(row?:MahmudaWorkCategory){if(locked)return;setEditor(row?{id:row.id,revision:row.revision,trade:row.trade,type:row.type}:{trade:'',type:filter});setSaveError(null);setSuccess('');}
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!editor||!data||saving||saveError?.refreshRequired)return;
  const trade=editor.trade.trim();if(!trade){setSaveError(new WorkCategoryRequestError('কাজের ক্যাটাগরির নাম লিখুন।'));return;}
  const draft:MahmudaCategoryDraft=pending??{action:editor.id?'update':'create',category:{...(editor.id?{id:editor.id,revision:editor.revision}:{}),trade,type:editor.type,rate:String(data.saudiBaseAmount),destination:'Saudi Arabia'}};
  setSaving(true);setSaveError(null);setSuccess('');
  try{const saved=await client.save(draft);setData(current=>current?{...current,categories:[...current.categories.filter(row=>row.id!==saved.id),saved].sort((a,b)=>a.trade.localeCompare(b.trade))}:current);setPending(null);setEditor(null);setFilter(saved.type);setSuccess(draft.action==='create'?'নতুন কাজের ক্যাটাগরি সংরক্ষিত হয়েছে।':'কাজের ক্যাটাগরি হালনাগাদ হয়েছে।');}
  catch(error){const issue=error instanceof WorkCategoryRequestError?error:new WorkCategoryRequestError('সংরক্ষণের ফল নিশ্চিত করা যায়নি। একই অনুরোধ আবার চেষ্টা করুন।',true);setSaveError(issue);setPending(issue.uncertain?draft:null);}
  finally{setSaving(false);}
 }
 const rows=(data?.categories??[]).filter(row=>row.type===filter&&`${row.trade} ${row.destination}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 return <section className={s.root} aria-labelledby="mahmuda-work-categories-title">
  <header className={s.header}><div className={s.brand}><Image src={companyDetails.mahmuda.logo} alt="Mahmuda Global" width={66} height={66}/><div><p className={s.eyebrow}>Mahmuda Global</p><h1 id="mahmuda-work-categories-title">Work Categories</h1><p>মাহমুদার কাজের ক্যাটাগরি ও Normal / B2B তালিকা পরিচালনা করুন।</p></div></div><div className={s.actions}><button type="button" disabled={loading||locked} onClick={()=>{void load();}}><RefreshCw size={16}/>রিফ্রেশ</button><button type="button" className={s.primary} disabled={!data||loading||locked} onClick={()=>edit()}><Plus size={17}/>ক্যাটাগরি যোগ করুন</button></div></header>
  <div className={s.policy}><Layers3 size={20}/><div><strong>সৌদি আরবের মূল প্যাকেজ {data?amount(data.saudiBaseAmount):'লোড হচ্ছে…'}</strong><p>ক্যাটাগরি যোগ বা সম্পাদনা করলে পাসপোর্টের অনুমোদিত প্যাকেজ মূল্য ও আগের হিসাব পরিবর্তিত হবে না। মেডিকেল, তাকামুল, ট্রেনিং ও মানপাওয়ারের সেবামূল্য আলাদা।</p></div></div>
  {success&&<p className={s.success} role="status"><CheckCircle2 size={18}/>{success}</p>}
  {editor&&data&&<form className={s.editor} onSubmit={event=>{void save(event);}} aria-labelledby="work-category-editor-title"><div className={s.editorHeading}><h2 id="work-category-editor-title">{editor.id?'ক্যাটাগরি সম্পাদনা':'নতুন কাজের ক্যাটাগরি'}</h2><button type="button" className={s.iconButton} disabled={locked} aria-label="ক্যাটাগরি ফর্ম বন্ধ করুন" onClick={()=>{setEditor(null);setSaveError(null);}}><X size={19}/></button></div><div className={s.fields}><label className={s.trade}>কাজের ক্যাটাগরির নাম<input ref={nameInput} required maxLength={160} value={editor.trade} disabled={locked||saveError?.refreshRequired} onChange={event=>setEditor({...editor,trade:event.target.value})} placeholder="যেমন: Barista"/></label><label>ধরন<select value={editor.type} disabled={locked||saveError?.refreshRequired} onChange={event=>setEditor({...editor,type:event.target.value as Editor['type']})}><option value="Normal">Normal</option><option value="B2B">B2B</option></select></label><label>গন্তব্য<input value="Saudi Arabia" readOnly/></label><label>অনুমোদিত মূল প্যাকেজ<input value={amount(data.saudiBaseAmount)} readOnly aria-describedby="work-category-price-help"/></label></div><p className={s.help} id="work-category-price-help">প্যাকেজ মূল্য Master-এর কার্যকর নীতি থেকে আসে। এই ফর্মে মূল্য পরিবর্তন করা যায় না।</p>{saveError&&<div className={s.error} role="alert"><p>{saveError.message}</p>{saveError.refreshRequired&&<button type="button" onClick={()=>{setEditor(null);setSaveError(null);void load();}}>সর্বশেষ তথ্য লোড করুন</button>}</div>}<div className={s.editorFooter}>{pending&&<p>ফল নিশ্চিত না হওয়া পর্যন্ত একই অনুরোধ পুনরায় পাঠান।</p>}<button type="button" disabled={locked} onClick={()=>{setEditor(null);setSaveError(null);}}>বাতিল</button><button type="submit" className={s.primary} disabled={saving||saveError?.refreshRequired}>{saving?'সংরক্ষণ হচ্ছে…':pending?'একই অনুরোধ আবার পাঠান':'ক্যাটাগরি সংরক্ষণ করুন'}</button></div></form>}
  <div className={s.catalogue}><div className={s.toolbar}><div className={s.tabs} role="group" aria-label="ক্যাটাগরির ধরন">{(['Normal','B2B'] as const).map(type=><button type="button" key={type} aria-pressed={filter===type} onClick={()=>setFilter(type)}>{type}<span>{data?.categories.filter(row=>row.type===type).length??0}</span></button>)}</div><label className={s.search}><Search size={17}/><span className={s.srOnly}>কাজের ক্যাটাগরি খুঁজুন</span><input type="search" maxLength={160} value={search} onChange={event=>setSearch(event.target.value)} placeholder="কাজের ক্যাটাগরি খুঁজুন…"/></label></div>
   {loadError?<div className={s.empty} role="alert"><p>{loadError}</p><button type="button" disabled={locked} onClick={()=>{void load();}}>আবার লোড করুন</button></div>:loading?<div className={s.empty} role="status">কাজের ক্যাটাগরি লোড হচ্ছে…</div>:!rows.length?<div className={s.empty}><Layers3 size={28}/><p>{search?'এই নামে কোনো ক্যাটাগরি পাওয়া যায়নি।':`এখনো কোনো ${filter} ক্যাটাগরি নেই।`}</p></div>:<MahmudaWorkCategoryTable rows={rows} baseAmount={data!.saudiBaseAmount} disabled={locked} onEdit={row=>edit(row)}/>}
  </div><p className={s.footerNote}>ক্যাটাগরির পরিবর্তন আগের পাসপোর্টের তথ্য বা হিসাব পুনর্লিখন করবে না।</p>
 </section>;
}
