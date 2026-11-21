'use client';

import {useMemo} from 'react';
import {useRouter} from 'next/navigation';
import {createCompanyChatAdapter} from '@/components/companies/ThawabetChats';
import {type CompanyId} from '@/lib/companies/catalog';
import {StaffGroup} from './StaffGroup';

export default function InternalStaffGroup({company}: {company: CompanyId}) {
  const router = useRouter();
  const workspace = useMemo(() => company === 'alislah' ? undefined : createCompanyChatAdapter(company), [company]);
  return <main className="mx-auto flex h-dvh max-w-5xl flex-col">
    <StaffGroup workspace={workspace} onBack={() => router.back()} />
  </main>;
}
