import Portal from '../../Portal';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';

export default async function Page() {
  const { t } = await readMedicalPreferences();
  return <Portal view="manager" panel="exceptions" title={t('Manager exception review', 'ম্যানেজারের ব্যতিক্রম পর্যালোচনা')} />;
}
