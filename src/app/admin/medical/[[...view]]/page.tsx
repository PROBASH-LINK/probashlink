import OperationsPage from '@/components/medical-operations/OperationsPage';
import {readMedicalPreferences} from '@/lib/medical/ui-preferences-server';
export const dynamic='force-dynamic';
export async function generateMetadata(){
  const {t}=await readMedicalPreferences();
  return {title:t('Medical Executive Overview · PROBASH LINK','মেডিকেল নির্বাহী সারসংক্ষেপ · PROBASH LINK'),robots:{index:false,follow:false}};
}
export default function Page({params}:{params:Promise<{view?:string[]}>}){
  return <OperationsPage mode="master" params={params}/>;
}
