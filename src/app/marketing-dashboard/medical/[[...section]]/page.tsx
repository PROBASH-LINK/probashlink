import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import MedicalMarketingWorkspace from '@/components/marketing-dashboard/MedicalMarketingWorkspace';
import {isMedicalMarketingSection,medicalMarketingEnabled} from '@/lib/medical/marketing-preview';

export const dynamic='force-dynamic';
export const metadata={title:'মেডিকেল মার্কেটিং · PROBASH LINK', robots:{index:false,follow:false}};

export default async function MedicalMarketingPage({params}:{params:Promise<{section?:string[]}>}) {
  if (!medicalMarketingEnabled((await headers()).get('host')??'')) notFound();
  const {section}=await params;
  const active=section?.[0]??'overview';
  if ((section?.length??0)>1||!isMedicalMarketingSection(active)) notFound();
  return <MedicalMarketingWorkspace key={active} section={active}/>;
}
