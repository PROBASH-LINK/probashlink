import {redirect} from 'next/navigation';
import {requireMasterOwner} from '@/lib/security/master-owner';

export default async function Page(){
  await requireMasterOwner();
  redirect('/admin/companies/alislah/ksa?tab=visa&supplier=SANAULLAH');
}
