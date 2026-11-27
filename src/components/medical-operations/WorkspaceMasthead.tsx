'use client';

import Image from 'next/image';
import type {ReactNode} from 'react';
import {Activity, ChartNoAxesCombined, Megaphone, ShieldCheck} from 'lucide-react';
import {compactBrandArtwork} from '@/lib/branding/brand-assets';
import MedicalWorkspaceMenu from '@/components/medical-ui/MedicalWorkspaceMenu';
import {MedicalDisplayControls,useMedicalText} from '@/components/medical-ui/MedicalPreferences';
import styles from './workspace-masthead.module.css';

type Context = 'operations' | 'master' | 'marketing';

const identities = {
  operations: {title: ['Medical Sector Management', 'মেডিকেল সেক্টর ব্যবস্থাপনা'] as const, Icon: Activity},
  master: {title: ['Medical Executive Overview', 'মেডিকেল নির্বাহী সারসংক্ষেপ'] as const, Icon: ChartNoAxesCombined},
  marketing: {title: ['Medical Marketing', 'মেডিকেল মার্কেটিং'] as const, Icon: Megaphone},
} as const;

export function WorkspaceMasthead({context, actions, scope, role}: {
  context: Context;
  actions: ReactNode;
  scope: string;
  role?: string | null;
}) {
  const t = useMedicalText();
  const {title: [titleEn, titleBn], Icon} = identities[context];
  return <header className={styles.header} data-context={context}>
    <div className={styles.toolbar}>
      <span className={styles.brand} lang="en">
        <Image src={compactBrandArtwork.light} alt="" width={32} height={32}/> PROBASH LINK
      </span>
      <div className={styles.tools}>
        <MedicalWorkspaceMenu context={context}/>
        <MedicalDisplayControls/>
        {actions}
      </div>
    </div>
    <div className={styles.band}>
      <div className={styles.emblem} aria-hidden="true"><Icon strokeWidth={1.6}/></div>
      <div className={styles.heading}>
        <h1>{t(titleEn, titleBn)}</h1>
        <p>{scope}</p>
      </div>
      {role && <span className={styles.role}><ShieldCheck size={17} aria-hidden="true"/>{role}</span>}
    </div>
  </header>;
}
