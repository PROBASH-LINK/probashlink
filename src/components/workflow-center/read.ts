'use client';
import type {TargetRole} from '@/lib/access-control/registry';
import type {WorkflowPage,WorkflowView} from '@/lib/workflow-center/contract';
import {useCentralData} from '@/components/central-dashboard/use-central-data';
import type {Language} from './presentation';

export type Viewer={userId:string;role:TargetRole;agency:string|null;language:Language;revision:number};
export type Filters={module:string;status:string;assignee:string};
export const noFilters:Filters={module:'',status:'',assignee:''};
export function useWorkflowRead(scope:Viewer,view:WorkflowView,page:number,filters:Filters,enabled=true){
  const params=new URLSearchParams({role:scope.role,view,page:String(page)});
  if(scope.agency)params.set('agency',scope.agency);
  for(const [key,value] of Object.entries(filters))if(value)params.set(key,value);
  const response=useCentralData(enabled?'/api/workflow-center?'+params.toString():null,scope.revision);
  const raw=response?.data as WorkflowPage|undefined;
  const data=response?.status===200&&raw?.userId===scope.userId&&raw.role===scope.role&&raw.agencyId===scope.agency&&raw.view===view&&
    Array.isArray(raw.items)&&raw.summary?raw:null;
  const state=!response?'loading':response.status===401?'signedOut':response.status===403?'denied':'unavailable';
  return {data,state} as const;
}
