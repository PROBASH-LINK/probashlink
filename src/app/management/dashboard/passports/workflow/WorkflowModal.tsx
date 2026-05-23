"use client";

import { X } from "lucide-react";
import { useWorkflowLogic } from "./useWorkflowLogic";
import WorkflowStepViews from "./WorkflowStepViews";

interface WorkflowModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (id: number, field: string, value: string) => void;
  passport: any;
  editingField: string;
  currentStatus: string;
  selectedCountry: string;
  workflowColumns: any[];
}

export default function WorkflowModal({ isOpen, onClose, onSuccess, passport, editingField, currentStatus, selectedCountry, workflowColumns }: WorkflowModalProps) {
  
  const logic = useWorkflowLogic({ isOpen, passport, editingField, currentStatus, selectedCountry, onSuccess, onClose });

  const columnData = workflowColumns.find(col => col.key === editingField);
  const currentOptions = columnData ? columnData.options : [];

  if (!isOpen || !passport) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden scale-in-95 border border-gray-100 flex flex-col max-h-[90vh]">
        
        <div className="bg-slate-900 p-6 text-white flex justify-between items-center shrink-0">
          <div>
              <p className="text-[9px] text-gray-400 uppercase tracking-widest mb-1">Updating Stage</p>
              <h3 className="font-black text-xl">{columnData?.label || "Update"}</h3>
          </div>
          <button onClick={onClose} className="hover:text-red-500 w-8 h-8 flex items-center justify-center transition"><X size={18}/></button>
        </div>
        
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
            {/* 🚀 Render the specific form based on editingField */}
            <WorkflowStepViews 
                states={logic.states} 
                setters={logic.setters} 
                handlers={logic.handlers} 
                calculations={logic.calculations} 
                passport={passport} 
                editingField={editingField} 
                currentStatus={currentStatus} 
                currentOptions={currentOptions} 
            />
        </div>

      </div>
    </div>
  );
}