'use client';
import {useRef,useState,type MouseEvent} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowRight,FlaskConical,Settings2,X} from 'lucide-react';
import {companyLabels,isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {useTheme} from '@/components/theme/ThemeProvider';
import AccountsShell from './AccountsShell';
import {AccountsContent} from './AccountsDashboard';
import {useAccountsLanguage} from './AccountsPreferences';
import {accountsCanReadReceipts} from './navigation';
import type {AccountReceipt} from './model';
import s from './accounts.module.css';

export type AccountsScenario='normal'|'empty'|'loading'|'error'|'denied';
const companies:CompanyId[]=['alislah','mahmuda','ayman','srp','thawabet'];
const scenarioLabels:Record<AccountsScenario,{bn:string;en:string}>={normal:{bn:'নমুনা কাজ',en:'Sample work'},empty:{bn:'খালি তালিকা',en:'Empty'},loading:{bn:'লোড হচ্ছে',en:'Loading'},error:{bn:'সংযোগ ব্যর্থ',en:'Read error'},denied:{bn:'অনুমতি নেই',en:'Access denied'}};
const sampleReceipts:AccountReceipt[]=Array.from({length:12},(_,index)=>({id:String(2041+index),voucher:`MR-${2041+index}`,passportId:String(1041+index),customer:['রাফি হাসান','নাদিয়া আক্তার','আরিফ হোসেন','সাদিয়া ইসলাম','সামির রহমান','মেহেদী আলম'][index%6],passportNo:`SAMPLE-${1041+index}`,date:`2026-10-${String(23-Math.floor(index/3)).padStart(2,'0')}`,amount:[7500,12000,8000,5000,18500,6500][index%6],method:index%3===1?'Cash':'Bank transfer',status:(['pending','rejected','approved','pending','approved','pending'] as const)[index%6],attachmentUrl:null}));

export default function AccountsPreview({company,scenario}:{company:CompanyId;scenario:AccountsScenario}){
 const router=useRouter(),{theme}=useTheme(),{language}=useAccountsLanguage();
 const [page,setPage]=useState(0),[query,setQuery]=useState(''),[destination,setDestination]=useState<string|null>(null),[refreshed,setRefreshed]=useState(false),[showSettings,setShowSettings]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),returnFocus=useRef<HTMLElement|null>(null);
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const source=scenario==='empty'?[]:sampleReceipts;
 const matching=source.filter(row=>[row.voucher,row.customer,row.passportNo].join(' ').toLocaleLowerCase().includes(query.toLocaleLowerCase()));
 const ready=(scenario==='normal'||scenario==='empty')&&accountsCanReadReceipts(company,'HR');
 const pageSize=3,rows=ready?matching.slice(page*pageSize,(page+1)*pageSize):[];
 function navigate(nextCompany:CompanyId,nextScenario:AccountsScenario){router.push(`/upgrade-preview/accounts?${new URLSearchParams({company:nextCompany,scenario:nextScenario})}`,{scroll:true});}
 function openDestination(path:string|null){returnFocus.current=document.activeElement as HTMLElement|null;document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(d=>{if(d!==dialog.current)d.close();});setDestination(path);dialog.current?.showModal();}
 function intercept(event:MouseEvent<HTMLDivElement>){const anchor=(event.target as Element).closest('a[href]'),href=anchor?.getAttribute('href');if(!href||!href.startsWith('/management/'))return;event.preventDefault();event.stopPropagation();openDestination(href);}
 return <div className={s.shell} data-theme={theme} lang={language} style={{display:'block'}}>
  <aside className={s.previewBar} aria-label={t('প্রিভিউ নিয়ন্ত্রণ','Preview controls')}><span><FlaskConical size={19}/><strong>{t('Accounts · লোকাল প্রিভিউ','Accounts · Local preview')}</strong><small>{t('নমুনা তথ্য','Sample data')}</small></span><button className={s.previewSettings} type="button" aria-expanded={showSettings} aria-controls="accounts-preview-controls" onClick={()=>setShowSettings(value=>!value)}><Settings2 size={16}/>{t('প্রিভিউ সেটিংস','Preview settings')}</button><div id="accounts-preview-controls" className={s.previewControls} data-open={showSettings}><label>{t('কোম্পানি','Company')}<select aria-label={t('প্রিভিউ কোম্পানি','Preview company')} value={company} onChange={e=>{if(isCompanyId(e.target.value))navigate(e.target.value,scenario);}}>{companies.map(id=><option key={id} value={id}>{companyLabels[id]}</option>)}</select></label><label>{t('পরিস্থিতি','Scenario')}<select aria-label={t('প্রিভিউ পরিস্থিতি','Preview scenario')} value={scenario} onChange={e=>navigate(company,e.target.value as AccountsScenario)}>{Object.entries(scenarioLabels).map(([id,label])=><option value={id} key={id}>{label[language]}</option>)}</select></label></div></aside>
  <div onClickCapture={intercept} onAuxClickCapture={intercept}><AccountsShell company={company} profile={{id:`sample-accounts-${company}`,name:t('নমুনা ব্যবহারকারী','Sample user'),role:'HR'}} onSignOut={()=>openDestination(null)} preview><AccountsContent company={company} rows={rows} total={ready?matching.length:null} loading={scenario==='loading'} error={scenario==='error'?'PREVIEW_READ_ERROR':null} page={page} pageSize={pageSize} onPage={setPage} query={query} onQuery={value=>{setQuery(value);setPage(0);}} onRefresh={()=>setRefreshed(true)} canReadReceipts={scenario!=='denied'&&accountsCanReadReceipts(company,'HR')} preview/>{refreshed&&<p className={s.hint} role="status">{t('নমুনা তথ্য আবার দেখানো হয়েছে। Live তথ্য আনা হয়নি।','Sample records refreshed. No live data was requested.')}</p>}</AccountsShell></div>
  <dialog className={s.dialog} ref={dialog} aria-label={t('বর্তমান কাজের পেজ','Existing workspace')} onClose={()=>{if(returnFocus.current?.isConnected)returnFocus.current.focus();}}><header className={s.dialogHeader}><h2>{t('বর্তমান কাজের পেজ','Existing workspace')}</h2><button className={s.closeButton} type="button" autoFocus aria-label={t('বন্ধ করুন','Close')} onClick={()=>dialog.current?.close()}><X size={21}/></button></header><div className={s.detailBody}><p>{destination?t('এই মেনু বর্তমান সিস্টেমের নিচের পেজে যুক্ত আছে। লোকাল প্রিভিউতে আসল হিসাব বা কোনো লেনদেন খোলা হয়নি।','This menu connects to the existing page below. The local preview has not opened live records or performed a transaction.'):t('এই প্রিভিউতে কোনো আসল লগইন সেশন নেই।','This preview has no real signed-in session.')}</p>{destination&&<code style={{overflowWrap:'anywhere'}}>{destination}</code>}<button className={s.primary} type="button" onClick={()=>dialog.current?.close()}>{t('ড্যাশবোর্ডে ফিরুন','Back to dashboard')}<ArrowRight size={17}/></button></div></dialog>
 </div>;
}
