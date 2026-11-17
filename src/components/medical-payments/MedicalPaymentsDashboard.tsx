'use client';
import {useState} from 'react';
import MedicalPaymentsWorkspace from './MedicalPaymentsWorkspace';
import CenterAccountWorkspace from './CenterAccountWorkspace';
import PaymentReviewShell from './PaymentReviewShell';
import {usePaymentLanguage} from './usePaymentLanguage';
import s from './center-account.module.css';
export default function MedicalPaymentsDashboard({transport}:{transport?:typeof fetch}){
 const [tab,setTab]=useState<'verification'|'accounts'>('verification');
 const {t}=usePaymentLanguage();
 return <PaymentReviewShell service="medical">
  <nav className={s.tabs} aria-label={t('মেডিকেল পেমেন্টের অংশ','Medical payment sections')}>
   <button type="button" aria-pressed={tab==='verification'} onClick={()=>setTab('verification')}>{t('পেমেন্ট যাচাই','Payment verification')}</button>
   <button type="button" aria-pressed={tab==='accounts'} onClick={()=>setTab('accounts')}>{t('মেডিকেল সেন্টারের হিসাব','Medical center accounts')}</button>
  </nav>
  {tab==='verification'?<MedicalPaymentsWorkspace transport={transport}/>:<CenterAccountWorkspace send={transport}/>}
 </PaymentReviewShell>;
}
