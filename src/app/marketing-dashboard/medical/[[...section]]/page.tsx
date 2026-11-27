import type {Metadata} from 'next';
import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import MedicalMarketingWorkspace from '@/components/marketing-dashboard/MedicalMarketingWorkspace';
import {MedicalPreferencesProvider} from '@/components/medical-ui/MedicalPreferences';
import {readMedicalPreferences} from '@/lib/medical/ui-preferences-server';
import {isMedicalMarketingSection,medicalMarketingEnabled} from '@/lib/medical/marketing-preview';

export const dynamic='force-dynamic';
export async function generateMetadata():Promise<Metadata>{
  const {t}=await readMedicalPreferences();
  return {title:t('Medical Marketing · PROBASH LINK','মেডিকেল মার্কেটিং · PROBASH LINK'), robots:{index:false,follow:false}};
}

export default async function MedicalMarketingPage({params}:{params:Promise<{section?:string[]}>}) {
  if (!medicalMarketingEnabled((await headers()).get('host')??'')) notFound();
  const {section}=await params;
  const active=section?.[0]??'overview';
  if ((section?.length??0)>1||!isMedicalMarketingSection(active)) notFound();
  const {lang,theme}=await readMedicalPreferences();
  return <MedicalPreferencesProvider lang={lang} theme={theme}>
    <MedicalMarketingWorkspace key={active} section={active}/>
  </MedicalPreferencesProvider>;
}
