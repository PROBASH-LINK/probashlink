"use client";

import {workflowPassport, type WorkflowPassport} from './workflow-types';
import {useState} from "react";
import {useCompanyAdminLanguage} from "@/components/company-admin/CompanyAdminPreferences";
import { X } from "lucide-react";
import { useWorkflowLogic } from "./useWorkflowLogic";
import WorkflowStepViews from "./WorkflowStepViews";

import type {OperationsAdapter} from '@/lib/companies/srp-operations';
interface WorkflowModalProps {
  workspace?:OperationsAdapter;
  mofaRequest?:boolean;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (id: number, field: string, value: string) => void;
  passport: Record<string, unknown> | null;
  editingField: string;
  currentStatus: string;
  selectedCountry: string;
  workflowColumns: {key: string; label: string; options: string[]}[];
}

export default function WorkflowModal(props: WorkflowModalProps) {
  const [mofaStage,setMofaStage]=useState<'takamol_status'|'tasheer_status'>('takamol_status');
  if (!props.isOpen || !props.passport) return null;
  return <OpenWorkflowModal key={`${props.workspace?.company??'alislah'}:${props.passport.id}:${props.editingField}:${props.currentStatus}:${mofaStage}`} {...props} mofaStage={mofaStage} setMofaStage={setMofaStage} passport={workflowPassport(props.passport)} />;
}
function OpenWorkflowModal({ isOpen, onClose, onSuccess, passport, editingField, currentStatus, selectedCountry, workflowColumns,workspace,mofaRequest=false,mofaStage,setMofaStage }: Omit<WorkflowModalProps, 'passport'> & {passport: WorkflowPassport; mofaStage: 'takamol_status'|'tasheer_status'; setMofaStage: (stage: 'takamol_status'|'tasheer_status') => void}) {

  const {language}=useCompanyAdminLanguage(),t=(bn:string,en:string)=>language==='bn'?bn:en;

  const activeField=mofaRequest?mofaStage:editingField;
  const activeStatus=mofaRequest?(typeof passport?.[activeField]==='string'?passport[activeField]:''):currentStatus;


  const logic = useWorkflowLogic({isOpen, passport, editingField:activeField, currentStatus:activeStatus, selectedCountry, onSuccess, onClose, workspace});

  const columnData = workflowColumns.find(col => col.key === editingField);
  const currentOptions = columnData ? columnData.options : [];

  if (!isOpen || !passport) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-surface-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden scale-in-95 border border-line-gray-100 flex flex-col max-h-[90vh]">

        <div className="bg-slate-900 p-6 text-white flex justify-between items-center shrink-0">
          <div>
              <p className="text-xs print:text-[9px] text-ink-gray-400 uppercase tracking-widest mb-1">Updating Stage</p>
              <h3 className="font-black text-xl">{columnData?.label || "Update"}</h3>
          </div>
          <button aria-label="Close workflow dialog" onClick={onClose} className="hover:text-ink-red-500 w-8 h-8 flex items-center justify-center transition"><X size={18}/></button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
            {mofaRequest&&<div className="grid grid-cols-2 gap-2" aria-label={t('মোফা ও ফিঙ্গারের ধাপ','MOFA and fingerprint steps')}>
              <button type="button" disabled={logic.states.uploading} aria-pressed={mofaStage==='takamol_status'} onClick={()=>setMofaStage('takamol_status')} className="rounded-xl border border-line-gray-200 p-3 text-xs font-bold aria-pressed:bg-emerald-700 aria-pressed:text-white">{t('তাকামুল পাস ও মোফা রিকোয়েস্ট','Takamol pass & MOFA request')}</button>
              <button type="button" disabled={logic.states.uploading} aria-pressed={mofaStage==='tasheer_status'} onClick={()=>setMofaStage('tasheer_status')} className="rounded-xl border border-line-gray-200 p-3 text-xs font-bold aria-pressed:bg-emerald-700 aria-pressed:text-white">{t('ফিঙ্গার শিডিউল','Finger schedule')}</button>
            </div>}
            <WorkflowStepViews states={logic.states} setters={logic.setters} handlers={logic.handlers} calculations={logic.calculations} passport={passport} editingField={activeField} currentStatus={activeStatus} currentOptions={currentOptions} workspace={workspace} />
            {workspace&&passport.documents?.length>0&&<div className="mt-4 border-t pt-3"><p className="text-xs font-semibold mb-2">Saved documents</p>{passport.documents.map((d:import('@/lib/companies/srp-operations').OperationDocument)=><a key={d.id} href={d.url} target="_blank" rel="noopener noreferrer" className="block text-sm text-emerald-700 py-1">{d.purpose} document</a>)}</div>}
        </div>

      </div>
    </div>
  );
}
