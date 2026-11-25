import Portal from '../../Portal';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';

export default async function Page() {
  const { t } = await readMedicalPreferences();
  return <Portal view="manager" panel="verification" title={t('Medical manager document verification center', 'মেডিকেল ম্যানেজার নথি যাচাই কেন্দ্র')}/>;
}
