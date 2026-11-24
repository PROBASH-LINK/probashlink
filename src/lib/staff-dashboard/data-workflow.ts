import { operationsBusinessClient } from '@/lib/operations/business-client';
import { requireStaffAuthority } from './server';
import { denied, invalid, object, positiveId, revision, staffScope, unavailable } from './data';

const stages={medical:['IN-PROGRESS','UNDER REVIEW'],flight:['BOOKING']} as const;
const previous={medical:['','PENDING','IN-PROGRESS','UNDER REVIEW'],flight:['','PENDING','NOT BOOKED']} as const;
export function workflowInput(role:unknown,agency:unknown,section:unknown,id:unknown) {
  const scope=staffScope(role,agency);
  if(!positiveId(id)||(section!=='medical'&&section!=='flight'))return invalid();
  if(scope.role!=='operations_staff'||scope.agency!=='alislah')return denied();
  return {role:scope.role,agency:scope.agency,section,id} as const;
}
export function workflowValue(section:keyof typeof stages,value:unknown):value is string {
  return typeof value==='string'&&(stages[section] as readonly string[]).includes(value);
}
export async function workflowActor(request:Request,scope:ReturnType<typeof workflowInput>){
  const actor=await requireStaffAuthority(scope.role,scope.agency,scope.section==='medical'?'medical.edit':'flight.edit');
  if(!actor.permissions.includes(scope.section==='medical'?'medical.view':'flight.view'))return denied();
  // This applies the native management gate and the original application's preview-write policy.
  await operationsBusinessClient('alislah',request);
  return actor;
}
export function workflowOptions(raw:unknown,scope:ReturnType<typeof workflowInput>,userId:string) {
  if(!object(raw)||raw.role!==scope.role||raw.agencyId!==scope.agency||raw.section!==scope.section||raw.id!==scope.id||
    typeof raw.available!=='boolean'||!Array.isArray(raw.options))return unavailable();
  const options=raw.options,current=raw.current;
  if(raw.available){
    if(!revision(raw.revision)||!options.length||new Set(options).size!==options.length||
      !(current===null||typeof current==='string'&&(previous[scope.section] as readonly string[]).includes(current))||
      !options.every(v=>workflowValue(scope.section,v)&&v!==current))return unavailable();
  }else if(current!==null||raw.revision!==null||options.length)return unavailable();
  return {userId,role:scope.role,agencyId:scope.agency,section:scope.section,id:scope.id,available:raw.available,current,options,revision:raw.revision};
}
