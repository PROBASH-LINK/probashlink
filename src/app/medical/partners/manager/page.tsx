import Portal from '../Portal';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';

export default async function Page() {
  const { t } = await readMedicalPreferences();
  return <Portal view="manager" title={t('Nationwide partner management', 'দেশব্যাপী পার্টনার ব্যবস্থাপনা')} />;
}
