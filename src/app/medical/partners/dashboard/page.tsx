import Portal from '../Portal';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';

export default async function Page() {
  const { t } = await readMedicalPreferences();
  return <Portal view="dashboard" title={t('Partner work', 'পার্টনারের কাজ')} />;
}
