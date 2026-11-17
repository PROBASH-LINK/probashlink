'use client';
import {useState} from 'react';
import {ArrowUpRight,Clock3,FileText,RefreshCw} from 'lucide-react';
import {useTheme} from '@/components/theme/ThemeProvider';
import {useCompanyAdminLanguage} from '@/components/company-admin/CompanyAdminPreferences';
import {useAccountsLanguage} from '@/components/accounts/AccountsPreferences';
import {useAccountsRuntime} from '@/components/accounts/AccountsRuntime';
import {accountLabel,proofHref,type TransferView} from '@/lib/receipt-accounts/model';
import {accountsError,useReceiptAccounts,useTransferQueue} from './client';
import TransferFundsModal from './TransferFundsModal';
import s from './passport-accounts.module.css';
import RecoverSubmission from './RecoverSubmission';
export default function CompanyClearanceWorkspace(){
 const {theme}=useTheme(),companyLanguage=useCompanyAdminLanguage(),accountsLanguage=useAccountsLanguage(),runtime=useAccountsRuntime();const {language,setLanguage}=runtime?.profile.role==='HR'?accountsLanguage:companyLanguage;
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const {data,loading,error,busy,refresh,command,pending:unconfirmed,recover}=useReceiptAccounts();
 const [selected,setSelected]=useState<{accountId:string;transfer?:TransferView}|null>(null),[notice,setNotice]=useState('');
 const money=(minor:number)=>`৳ ${(minor/100).toLocaleString(language==='bn'?'bn-BD':'en-GB',{maximumFractionDigits:2})}`;
 const mother=data?.accounts.find(a=>a.mother&&a.active),source=data?.accounts.find(a=>a.id===selected?.accountId),destination=selected?.transfer?data?.accounts.find(a=>a.id===selected.transfer!.toAccountId):mother;
 const queue=useTransferQueue('open',Boolean(data),data),pending=queue.transfers;
 return <div className={s.workspace} data-theme={theme} lang={language}><div className={s.toolbar}><button className={s.button} disabled={loading||busy} onClick={refresh}><RefreshCw size={15}/>{t('হালনাগাদ','REFRESH')}</button></div>
 {unconfirmed&&<RecoverSubmission language={language} busy={busy} recover={recover}/>}
 {(error||queue.error)&&<p role="alert" className={s.error}>{accountsError(error||queue.error,language)}</p>}{notice&&<p role="status" className={s.notice}>{notice}</p>}{loading&&!data&&<p role="status" className={s.empty}>{t('হিসাব লোড হচ্ছে…','LOADING ACCOUNTS…')}</p>}
 {data&&<>{!data.enabled&&<p className={s.notice}>{t('Master অ্যাকাউন্টের নাম, নম্বর, প্রারম্ভিক ব্যালেন্স ও মাদার অ্যাকাউন্ট সেটআপ করে চালু করলে ট্রান্সফার করা যাবে।','Transfers become available after Master saves the account details, opening balances and Mother Account, then activates the system.')}</p>}
 <section className={s.panel}><header className={s.panelHead}><h2>TRANSFER FUNDS</h2></header><div className={s.panelBody}>{data.accounts.filter(a=>!a.mother&&(a.active||a.balanceMinor!==0)).map(a=><article className={s.sourceRow} key={a.id}><div><strong>{accountLabel(a)}</strong>{!a.active&&<small>{t('নতুন রিসিপ্টে বন্ধ · বাকি হিসাব আছে','INACTIVE FOR COLLECTIONS · BALANCE REMAINS')}</small>}<p>{money(a.balanceMinor)}</p></div><button className={`${s.button} ${s.primary}`} disabled={!data.enabled||!data.canCollect||!mother||a.balanceMinor<=0||busy||Boolean(unconfirmed)} onClick={()=>{setNotice('');setSelected({accountId:a.id});}}>TRANSFER<ArrowUpRight size={15}/></button></article>)}{!data.accounts.some(a=>!a.mother&&(a.active||a.balanceMinor!==0))&&<p className={s.empty}>{t('এখনও সংগ্রহের অ্যাকাউন্ট যুক্ত হয়নি।','NO COLLECTION ACCOUNT HAS BEEN ADDED.')}</p>}</div></section>
 <section className={s.panel}><header className={s.panelHead}><h2>AWAITING CLEARANCE</h2><span className={s.badge}>{pending.length}</span></header><div className={s.panelBody}>{queue.loading?<p role="status" className={s.empty}>{t('লোড হচ্ছে…','LOADING…')}</p>:!pending.length?<p className={s.empty}>{t('ট্রান্সফার জমা দিলে এখানে দেখা যাবে।','SUBMITTED TRANSFERS WILL APPEAR HERE.')}</p>:pending.map(tr=><article className={s.transferRow} key={tr.id}><div className={s.transferTop}><div><strong>{tr.fromLabel}</strong><small>{new Date(tr.submittedAt).toLocaleString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'})} · {tr.reference}</small><small>→ {tr.toLabel}</small></div><b>{money(tr.amountMinor)}</b></div><div className={s.transferBottom}><span>{t('ব্যাংক চার্জ','BANK CHARGE')}: {money(tr.feeMinor)}</span><span className={s.badge} data-state={tr.state}><Clock3 size={12}/>{tr.state==='returned'?t('সংশোধন প্রয়োজন','CORRECTION REQUESTED'):'AWAITING CLEARANCE'}</span></div><div className={s.proofLinks}>{tr.slips.map((slip,index)=><a key={slip.id} href={proofHref(slip.id)} target="_blank" rel="noopener noreferrer"><FileText size={12}/>{t('স্লিপ','SLIP')} {index+1}</a>)}</div>{tr.state==='returned'&&<><p className={s.muted}>{tr.returnReason}</p><button className={s.button} disabled={busy||Boolean(unconfirmed)||!data.canCollect||!data.enabled} onClick={()=>setSelected({accountId:tr.fromAccountId,transfer:tr})}>{t('সংশোধন করে জমা দিন','CORRECT & RESUBMIT')}</button></>}</article>)}{queue.hasMore&&<button className={s.button} disabled={busy||queue.moreBusy} onClick={()=>void queue.loadMore()}>{queue.moreBusy?t('লোড হচ্ছে…','LOADING…'):t('আরও দেখুন','LOAD MORE')}</button>}</div></section></>}
 {selected&&source&&destination&&<TransferFundsModal actorId={data?.actorId??''} source={source} mother={destination} transfer={selected.transfer} language={language} onLanguage={setLanguage} onClose={()=>setSelected(null)} onSubmit={async(payload,id)=>{await command(selected.transfer?'resubmit':'transfer',payload,id);setNotice(t('তথ্য সংরক্ষিত হয়েছে; Master-এর ক্লিয়ারেন্সের অপেক্ষায়।','Saved and awaiting Master clearance.'));}}/>}
 </div>;
}
