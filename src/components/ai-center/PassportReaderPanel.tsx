'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowUpRight,Check,FileScan,LoaderCircle,RefreshCw,ShieldCheck} from 'lucide-react';
import {useFinanceLanguage} from '@/lib/company-finance/language';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {type CompanyId} from '@/lib/companies/catalog';
import css from './passport-reader.module.css';

type State={company:CompanyId;enabled:boolean;provider:string;model:string;counts:{total:number;completed:number;needsReview:number;failed:number;running:number};lastReadAt:string|null};
export function PassportReaderShortcut({company}:{company:CompanyId}){const {language}=useFinanceLanguage();const english=language==='en';return <Link className={css.shortcut} href={`/admin/ai/passport-reader?company=${company}`}><FileScan size={20}/><span><strong>{english?'Passport Reader':'পাসপোর্ট রিডার'}</strong><small>{english?'Read passport details and review':'পাসপোর্ট থেকে তথ্য পড়া ও যাচাই'}</small></span><ArrowUpRight size={17}/></Link>;}
export default function PassportReaderPanel({company}:{company:CompanyId}){
  const {language,setLanguage}=useFinanceLanguage();
  const [busy,setBusy]=useState(false),[saveError,setSaveError]=useState(false);
  const queryClient=useQueryClient();
  const queryKey=['passport-reader-settings',company] as const;
  const query=useQuery({queryKey,queryFn:async({signal})=>{const response=await fetch(`/api/passport-reader/settings?company=${company}`,{cache:'no-store',signal});const value=await response.json();if(!response.ok||value.company!==company||typeof value.enabled!=='boolean'||!value.counts)throw Error();return value as State;},retry:false});
  const state=query.data,loading=query.isFetching,error=query.isError||saveError;
  const alive=useRef(true);const bn=language==='bn',t=(b:string,e:string)=>bn?b:e;
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  async function toggle(){if(!state||busy)return;setBusy(true);setSaveError(false);try{const response=await fetch('/api/passport-reader/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({company,enabled:!state.enabled}),cache:'no-store'});const value=await response.json();if(!response.ok||value.company!==company||typeof value.enabled!=='boolean')throw Error();if(alive.current)queryClient.setQueryData(queryKey,value);}catch{if(alive.current)setSaveError(true);}finally{if(alive.current)setBusy(false);}}
  const passportHref=company==='alislah'?'/management/dashboard/passports':`/management/companies/${company}?module=passports`;
  return <section className={css.panel} aria-labelledby="passport-reader-title">
    <header className={css.header}><span className={css.icon}><FileScan size={24}/></span><div><h2 id="passport-reader-title">{t('পাসপোর্ট রিডার','Passport Reader')}</h2><p>{t('কপি আপলোড → তথ্য যাচাই → সংরক্ষণ','Upload copy → Review details → Save')}</p></div><button type="button" className={css.language} onClick={()=>setLanguage(bn?'en':'bn')}>{bn?'EN':'বাংলা'}</button></header>
    <div className={css.control}><div><strong>{t('পাসপোর্ট থেকে তথ্য পড়া','Read passport details')}</strong><p>{t('এই কোম্পানির নতুন রেজিস্ট্রেশনে AI ব্যবহার','AI for this company’s new registrations')}</p></div><button className={css.toggle} type="button" role="switch" aria-checked={state?.enabled??false} disabled={!state||loading||busy} onClick={()=>void toggle()}>{busy?<LoaderCircle size={15} className={css.spin}/>:state?.enabled?<Check size={15}/>:null}{state?.enabled?t('চালু','Enabled'):t('বন্ধ','Disabled')}</button></div>
    {error&&<p className={css.error} role="alert">{t('তথ্য লোড বা সংরক্ষণ হয়নি। আবার চেষ্টা করুন।','Could not load or save settings. Please retry.')}</p>}
    <div className={css.stats} aria-busy={loading}>{[['total',t('মোট পাঠ','Total reads')],['completed',t('পড়া সম্পন্ন','Read completed')],['needsReview',t('যাচাই প্রয়োজন','Needs review')],['failed',t('পড়া ব্যর্থ','Read failed')]].map(([key,label])=><div key={key}><strong>{loading?'—':Number(state?.counts[key as keyof State['counts']]??0).toLocaleString(bn?'bn-BD':'en-GB')}</strong><span>{label}</span></div>)}</div>
    <div className={css.details}><span>{t('গত ৩০ দিন','Last 30 days')}</span><span>{state?.provider==='openai'?'OpenAI':state?.provider==='gemini'?'Gemini':'—'} · {state?.model||'—'}</span><button type="button" aria-label={t('রিফ্রেশ','Refresh')} disabled={loading||busy} onClick={()=>{setSaveError(false);void query.refetch();}}><RefreshCw size={15} className={loading?css.spin:undefined}/></button></div>
    <p className={css.note}><ShieldCheck size={16}/>{t('AI-এর পড়া তথ্য যাচাই করে সংরক্ষণ করুন। পাসপোর্ট কপি ও ছবি ব্যক্তিগতভাবে সংরক্ষিত থাকবে।','Review the extracted details before saving. Passport copies and passenger photos are stored privately.')}</p>
    <footer className={css.footer}><Link href={passportHref}>{t('পাসপোর্ট তালিকা খুলুন','Open Passport List')}<ArrowUpRight size={16}/></Link><Link className={css.secondary} href={`/admin/ai/workspace?company=${company}`}>{t('AI ওয়ার্কস্পেস','AI workspace')}</Link></footer>
  </section>;
}
