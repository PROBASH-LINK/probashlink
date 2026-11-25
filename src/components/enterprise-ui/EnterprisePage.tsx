'use client';

import Link from 'next/link';
import type {ReactNode} from 'react';
import EnterpriseBrand from './EnterpriseBrand';
import {EnterpriseDisplayControls, useEnterpriseDisplay} from './EnterprisePreferences';
import s from './page.module.css';

/** A focused single-purpose enterprise page: brand bar, display controls, centered content. */
export default function EnterprisePage({eyebrow, title, lead, children, home = '/login'}: {
  eyebrow?: string; title: string; lead?: string; children: ReactNode; home?: string;
}) {
  const {language, theme, resolvedTheme} = useEnterpriseDisplay();
  return <div className={s.page} data-enterprise-ui="" data-enterprise-theme={theme} data-natural-case="" lang={language}>
    <header className={s.bar}>
      <Link href={home} aria-label="PROBASH LINK"><EnterpriseBrand on={resolvedTheme} width={150} decorative/></Link>
      <EnterpriseDisplayControls compact/>
    </header>
    <main className={s.body}>
      <div>{eyebrow && <p className={s.eyebrow}>{eyebrow}</p>}<h1 className={s.title}>{title}</h1>{lead && <p className={s.lead}>{lead}</p>}</div>
      {children}
    </main>
    <footer className={s.footer}><span>PROBASH LINK</span><span>{language === 'bn' ? 'এজেন্সির তথ্য ও দায়িত্ব আলাদা থাকে' : 'Agency records and ownership stay separate'}</span></footer>
  </div>;
}
