'use client';
import {useState} from 'react';
import Link from 'next/link';
import {ArrowLeft,Moon,Sun} from 'lucide-react';
import ProbashLinkBrand from '@/components/branding/ProbashLinkBrand';
import {useTheme} from '@/components/theme/ThemeProvider';
import {usePaymentLanguage} from '@/components/medical-payments/usePaymentLanguage';
import master from '@/components/master-dashboard/master-control-center.module.css';
import shell from '@/components/medical-payments/payment-review-shell.module.css';
import tabs from '@/components/medical-payments/center-account.module.css';
import AccountSetup from './AccountSetup';
import TransferVerification from './TransferVerification';
import {accountsError,useReceiptAccounts} from './client';
import s from './passport-accounts.module.css';
import RecoverSubmission from './RecoverSubmission';
export default function PassportAccountsDashboard(){
 const {theme,setPreference}=useTheme(),{language,setLanguage,t}=usePaymentLanguage();
 const [tab,setTab]=useState<'verification'|'setup'>('verification');
 const {data,loading,error,busy,refresh,command,pending,recover}=useReceiptAccounts();
 return <div className={`${master.shell} ${shell.shell}`} data-theme={theme} lang={language}><a className={shell.skip} href="#passport-account-content">{t('মূল কনটেন্টে যান','SKIP TO CONTENT')}</a><header className={shell.topbar}><Link className={shell.brand} href="/admin?view=finance&scope=all"><ProbashLinkBrand role="master" theme={theme}/></Link><span className={shell.context}>{t('মাস্টার / অর্থ ও হিসাব','MASTER / FINANCE & ACCOUNTS')}</span><div className={shell.preferences}><div className={shell.segment} role="group" aria-label={t('ভাষা','LANGUAGE')}><button aria-pressed={language==='bn'} onClick={()=>setLanguage('bn')}>বাংলা</button><button aria-pressed={language==='en'} onClick={()=>setLanguage('en')}>EN</button></div><div className={shell.segment}><button aria-label={t('লাইট মোড','LIGHT MODE')} aria-pressed={theme==='light'} onClick={()=>setPreference('light')}><Sun size={18}/></button><button aria-label={t('ডার্ক মোড','DARK MODE')} aria-pressed={theme==='dark'} onClick={()=>setPreference('dark')}><Moon size={18}/></button></div></div></header><nav className={shell.navigation}><Link className={shell.back} href="/admin?view=finance&scope=all"><ArrowLeft size={16}/>{t('ফাইন্যান্স','FINANCE')}</Link><div className={shell.services}><Link href="/admin/passport-payments?company=alislah" aria-current="page">{t('পাসপোর্ট পেমেন্ট যাচাই','PASSPORT PAYMENT VERIFICATION')}</Link></div></nav><div id="passport-account-content" className={shell.content}><nav className={tabs.tabs} aria-label={t('পাসপোর্ট পেমেন্ট বিভাগ','PASSPORT PAYMENT SECTIONS')}><button type="button" aria-pressed={tab==='verification'} disabled={busy} onClick={()=>setTab('verification')}>{t('পেমেন্ট যাচাই','PAYMENT VERIFICATION')}</button><button type="button" aria-pressed={tab==='setup'} disabled={busy} onClick={()=>setTab('setup')}>{t('অ্যাকাউন্ট সেটআপ','ACCOUNT SETUP')}</button></nav><main className={s.workspace} data-theme={theme}>
 {pending&&<RecoverSubmission language={language} busy={busy} recover={recover}/>}
 {error&&<p className={s.error} role="alert">{accountsError(error,language)} <button type="button" className={s.button} onClick={refresh}>{t('আবার চেষ্টা করুন','TRY AGAIN')}</button></p>}{loading&&!data&&<p role="status" className={s.empty}>{t('হিসাব লোড হচ্ছে…','LOADING ACCOUNTS…')}</p>}
 {data&&!data.canManage&&<p role="alert" className={s.error}>{t('এই পেজটি শুধু Master-এর জন্য।','THIS PAGE IS FOR MASTER ONLY.')}</p>}
 {data?.canManage&&(tab==='setup'?<AccountSetup data={data} language={language} busy={busy||loading||Boolean(pending)} command={command}/>:<>{!data.enabled&&<p className={s.notice}>{t('প্রথমে ACCOUNT SETUP-এ প্রকৃত অ্যাকাউন্ট ও প্রারম্ভিক ব্যালেন্স দিয়ে চালু করুন।','Complete ACCOUNT SETUP with actual account details and opening balances before activation.')}</p>}<TransferVerification data={data} language={language} busy={busy||loading||Boolean(pending)} loading={loading} refresh={refresh} command={command}/></>)}
 </main></div></div>;
}
