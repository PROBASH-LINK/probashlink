import Portal from '../../Portal';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';

export default async function Page() {
  const { t } = await readMedicalPreferences();
  return <Portal view="manager" panel="assignments" title={t('Medical manager assignment center', 'মেডিকেল ম্যানেজার বরাদ্দ কেন্দ্র')} />;
}
