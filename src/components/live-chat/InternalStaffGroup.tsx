'use client';

import {useEffect,useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import {createCompanyChatAdapter} from '@/components/companies/ThawabetChats';
import {type CompanyId} from '@/lib/companies/catalog';
import {StaffGroup} from './StaffGroup';
import StaffShell from '@/components/staff-dashboard/StaffShell';
import staffStyles from '@/components/staff-dashboard/staff.module.css';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import {loadVerifiedProfile,signOut} from '@/lib/security/browser-session';

export default function InternalStaffGroup({company,profile}: {company: CompanyId;profile?:ManagementProfile}) {
  const router = useRouter();
  const workspace = useMemo(() => company === 'alislah' ? undefined : createCompanyChatAdapter(company), [company]);
  const [legacyProfile,setLegacyProfile]=useState<ManagementProfile|null|undefined>(undefined);
  useEffect(()=>{
    if(company!=='alislah')return;
    const controller=new AbortController();
    void loadVerifiedProfile('management',{workspace:true,signal:controller.signal})
      .then(value=>{if(!controller.signal.aborted)setLegacyProfile(value);})
      .catch(()=>{if(!controller.signal.aborted)setLegacyProfile(null);});
    return ()=>controller.abort();
  },[company]);
  const verified=profile??legacyProfile;
  if(company==='alislah'&&legacyProfile===undefined)return <p role="status">Loading staff workspace…</p>;
  if(verified?.role==='Staff')return <StaffShell company={company} profile={verified} onSignOut={()=>{void signOut();}}>
    <div className={`${staffStyles.moduleCard} ${staffStyles.groupModule}`}>
      <StaffGroup workspace={workspace} onBack={()=>router.back()}/>
    </div>
  </StaffShell>;
  return <main className="mx-auto flex h-dvh max-w-5xl flex-col">
    <StaffGroup workspace={workspace} onBack={() => router.back()} />
  </main>;
}
