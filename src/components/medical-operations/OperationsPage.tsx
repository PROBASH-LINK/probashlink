import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {isOperationsView,masterOperationsView,medicalOperationsEnabled} from '@/lib/medical/operations-preview';
import {readMedicalPreferences} from '@/lib/medical/ui-preferences-server';
import OperationsWorkspace from './OperationsWorkspace';

export default async function OperationsPage({mode,params}:{mode:'manager'|'master';params:Promise<{view?:string[]}>}){
  if(!medicalOperationsEnabled((await headers()).get('host')??''))notFound();
  const {view}=await params;
  const selected=view?.[0]??(mode==='master'?'executive':'today');
  if((view?.length??0)>1||!isOperationsView(selected)||(mode==='master')!==masterOperationsView(selected))notFound();
  const {lang,theme}=await readMedicalPreferences();
  return <OperationsWorkspace key={selected} view={selected} mode={mode} lang={lang} theme={theme}/>;
}
