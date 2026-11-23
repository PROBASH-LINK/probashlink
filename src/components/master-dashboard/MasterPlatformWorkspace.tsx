'use client';

import Link from 'next/link';
import { platformSections, type PlatformSection } from '@/lib/master-dashboard/platform-sections';
import { useMasterLanguage } from './MasterDashboardPreferences';
import { MasterAgencyManagement, MasterUserAccess, MasterAuditOverview } from './MasterAccessAdministration';
import MasterOperationalOverview from './MasterOperationalOverview';
import s from './master-platform.module.css';

export default function MasterPlatformWorkspace({ section }: { section: PlatformSection }) {
  const { language } = useMasterLanguage();
  return <div className={s.workspace}>
    <nav className={s.sections} aria-label={language === 'bn' ? 'মাস্টার প্রশাসন' : 'Master administration'}>
      {Object.entries(platformSections).map(([key, label]) => <Link key={key} href={`/admin?section=${key}`}
        prefetch={false} aria-current={section === key ? 'page' : undefined}>{label[language]}</Link>)}
    </nav>
    <section key={section} aria-labelledby="platform-section-title">
      {(section === 'agencies' || section === 'users' || section === 'audit') &&
        <h1 id="platform-section-title" className={s.title}>{platformSections[section][language]}</h1>}
      {section === 'agencies' ? <MasterAgencyManagement/> : section === 'users' ? <MasterUserAccess/>
        : section === 'audit' ? <MasterAuditOverview/> : <MasterOperationalOverview section={section} language={language}/>}
    </section>
  </div>;
}
