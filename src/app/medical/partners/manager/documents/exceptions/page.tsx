import Portal from '../../../Portal';
import { readMedicalPreferences } from '@/lib/medical/ui-preferences-server';

export default async function Page() {
  const { t } = await readMedicalPreferences();
  return <Portal view="manager" panel="document_exceptions" title={t('Document exception review', 'নথির ব্যতিক্রম পর্যালোচনা')}/>;
}
