import Portal from '../Portal';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';

export default async function Page({searchParams}:{searchParams:Promise<{offer?:string|string[]}>}) {
  const {offer}=await searchParams;
  const { t } = await readMedicalPreferences();
  return <Portal view="dashboard" panel="documents" title={t('Partner document collection', 'পার্টনারের নথি সংগ্রহ')} requestedOffer={typeof offer==='string'?offer:undefined}/>;
}
