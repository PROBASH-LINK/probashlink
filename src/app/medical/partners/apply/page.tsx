import Portal from '../Portal';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';

export default async function Page() {
  const { t } = await readMedicalPreferences();
  return <Portal view="apply" title={t('Apply as a partner', 'পার্টনার হিসেবে আবেদন')} />;
}
