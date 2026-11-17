import {redirect} from 'next/navigation';
import KsaExpenses from '@/components/ksa-expenses/KsaExpenses';
import {requireMasterOwner} from '@/lib/security/master-owner';

export default async function Page({searchParams}:{searchParams:Promise<{tab?:string|string[]}>}) {
  const {tab} = await searchParams;
  if(tab !== 'work'){await requireMasterOwner();redirect('/admin/companies/alislah/ksa?tab=visa');}
  const canOpenMaster = tab === 'work' && await requireMasterOwner().then(() => true, () => false);
  return <KsaExpenses activeTab={tab === 'work' ? 'work' : 'visa'} canOpenMaster={canOpenMaster}/>;
}
