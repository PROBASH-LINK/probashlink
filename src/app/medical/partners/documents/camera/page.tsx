import Portal from '../../Portal';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';

export default async function Page({searchParams}:{searchParams:Promise<{offer?:string|string[]}>}) {
  const {offer}=await searchParams;
  const { t } = await readMedicalPreferences();
  return <Portal view="dashboard" panel="camera" title={t('Guided camera photo', 'নির্দেশিত ক্যামেরায় ছবি')} requestedOffer={typeof offer==='string'?offer:undefined}/>;
}
