import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {taskDay,taskReminderDraft,type TaskLanguage,type TaskState,type WorkflowTask} from './tasks';

function internalDraft(company:CompanyId, event:readonly string[], reference:string, title:string,
    state:TaskState, deadline:string|null, language:TaskLanguage) {
  if(!isCompanyId(company))return null;
  const body=taskReminderDraft(reference,title,state,deadline,language);
  if(!body)return null;
  const audience=state==='overdue'?'management':'assigned_staff';
  return {
    key:JSON.stringify(['whatsapp-draft',company,...event,taskDay(deadline),audience]),
    company, audience, state:'internal_review' as const, body,
  };
}

/** Receives a projection of the current authorized workflow page, not an outbound recipient. */
export function workflowNotificationDraft(company:CompanyId, task:WorkflowTask, language:TaskLanguage) {
  let scope:unknown;
  try{scope=JSON.parse(task.id);}catch{return null;}
  if(!Array.isArray(scope)||scope.length!==3||scope[0]!==company||scope[2]!==task.stage||
      typeof scope[1]!=='string'||!/^[1-9]\d{0,15}$/.test(scope[1])||
      !['passport','visa','handback','medical','flight','iqama'].includes(task.stage))return null;
  return internalDraft(company,['workflow',scope[1],task.stage],task.reference,task.title[language],task.state,task.plannedFlightDay,language);
}

export function followupNotificationDraft(company:CompanyId, leadId:number, state:TaskState, deadline:string|null, language:TaskLanguage) {
  if(!Number.isSafeInteger(leadId)||leadId<1)return null;
  const title=language==='bn'?'লিড ফলো-আপ যাচাই করে পরের পদক্ষেপ ঠিক করুন।':'Review the lead follow-up and confirm the next action.';
  return internalDraft(company,['lead-followup',String(leadId)],`LEAD-${leadId}`,title,state,deadline,language);
}
