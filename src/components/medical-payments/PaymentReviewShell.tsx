'use client';

import type {ReactNode} from 'react';
import {ArrowLeft,Moon,Sun} from 'lucide-react';
import ProbashLinkBrand from '@/components/branding/ProbashLinkBrand';
import {useTheme} from '@/components/theme/ThemeProvider';
import master from '@/components/master-dashboard/master-control-center.module.css';
import {usePaymentLanguage} from './usePaymentLanguage';
import s from './payment-review-shell.module.css';

export default function PaymentReviewShell({service,children}:{service:'medical'|'takamol';children:ReactNode}){
 const {theme,setPreference}=useTheme();
 const {language,setLanguage,t}=usePaymentLanguage();
 return <div className={`${master.shell} ${s.shell}`} data-theme={theme} lang={language}>
  <a className={s.skip} href="#payment-review-content">{t('মূল কনটেন্টে যান','Skip to content')}</a>
  <header className={s.topbar}>
   <a className={s.brand} href="/admin?view=finance&scope=all" aria-label={t('মাস্টার ফাইন্যান্স খুলুন','Open Master Finance')}><ProbashLinkBrand role="master" theme={theme}/></a>
   <span className={s.context}>{t('মাস্টার','Master')} / {t('অর্থ ও হিসাব','Finance')}</span>
   <div className={s.preferences}>
    <div className={s.segment} role="group" aria-label={t('ভাষা','Language')}>
     <button type="button" aria-pressed={language==='bn'} onClick={()=>setLanguage('bn')}>বাংলা</button>
     <button type="button" aria-pressed={language==='en'} onClick={()=>setLanguage('en')}>EN</button>
    </div>
    <div className={s.segment} role="group" aria-label={t('ডিসপ্লে মোড','Appearance')}>
     <button type="button" aria-label={t('লাইট থিম','Light mode')} aria-pressed={theme==='light'} onClick={()=>setPreference('light')}><Sun size={18}/></button>
     <button type="button" aria-label={t('ডার্ক থিম','Dark mode')} aria-pressed={theme==='dark'} onClick={()=>setPreference('dark')}><Moon size={18}/></button>
    </div>
   </div>
  </header>
  <nav className={s.navigation} aria-label={t('পেমেন্ট যাচাইয়ের পেজ','Payment verification pages')}>
   <a className={s.back} href="/admin?view=finance&scope=all"><ArrowLeft size={16}/>{t('ফাইন্যান্স','Finance')}</a>
   <div className={s.services}>
    {service==='medical'&&<a href="/admin/medical-payments" aria-current="page">{t('মেডিকেল পেমেন্ট যাচাই','Medical Payment Verification')}</a>}
    {service==='takamol'&&process.env.NEXT_PUBLIC_TAKAMOL_WORKFLOW_ENABLED==='true'&&<a href="/admin/takamol-payments" aria-current="page">{t('তাকামুল পেমেন্ট যাচাই','Takamol Payment Verification')}</a>}
   </div>
  </nav>
  <div id="payment-review-content" className={s.content} tabIndex={-1}>{children}</div>
 </div>;
}
