'use client';

import Link from 'next/link';
import {useEffect, useState} from 'react';
import {ArrowLeft, HeartPulse, Languages} from 'lucide-react';
import type {CompanyId} from '@/lib/companies/catalog';
import {PassportMedicalPaymentPanel, passportRegistrationLanguageKey} from '@/components/passport-reader/PassportReaderRegistration';
import form from '@/components/passport-reader/passport-reader-registration.module.css';
import s from './medical-payment-page.module.css';

/** Resume a saved payment without reopening registration or creating a new passport. */
export default function MedicalPaymentPage({company, passportId, appearanceRole}: {company: CompanyId; passportId: number; appearanceRole?: string}) {
  const [language, setLanguage] = useState<'bn' | 'en'>('bn');
  useEffect(() => {try {setLanguage(localStorage.getItem(passportRegistrationLanguageKey(appearanceRole, window.location.pathname)) === 'en' ? 'en' : 'bn');} catch {}}, [appearanceRole]);
  const bn = language === 'bn';
  const back = company === 'alislah' ? '/management/dashboard/passports' : `/management/companies/${company}?module=passports`;
  return <main className={s.page}>
    <div className={`${form.dialog} ${s.frame}`} data-step="payment" data-company={company} data-role={appearanceRole ?? 'Admin'}>
      <header className={form.header}>
        <span className={form.headerIcon}><HeartPulse size={20}/></span>
        <h1 className={s.title}>{bn ? 'মেডিক্যাল পেমেন্ট' : 'Medical Payment'}</h1>
        <div className={form.headerActions}><button type="button" className={form.languageButton} aria-label={bn ? 'Switch to English' : 'বাংলায় দেখুন'} onClick={() => setLanguage(bn ? 'en' : 'bn')}><Languages size={14}/>{bn ? 'EN' : 'বাংলা'}</button></div>
      </header>
      <div className={form.body}><PassportMedicalPaymentPanel company={company} passportId={passportId} language={language}/></div>
      <footer className={form.footer}><Link className={form.button} href={back}><ArrowLeft size={14}/>{bn ? 'পাসপোর্ট তালিকা' : 'Passport List'}</Link></footer>
    </div>
  </main>;
}
