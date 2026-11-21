'use client';

import {createContext,useContext} from 'react';
import type {CompanyScope} from '@/lib/master-dashboard/control-center';

export type CommunicationObservation={
  scope:CompanyScope;at:string;unassigned:number|null;inquiries:number|null;active:number|null;
  agencies:ReadonlyMap<string,{verified:boolean|null;roster:number|null;assigned:number|null}>;
  activity:{whatsapp:string|null;messenger:string|null;website:string|null};
  receipts:{whatsapp:string|null;messenger:string|null};
  controls:{facebookEnabled:boolean|null;facebookVerifiedAt:string|null;whatsappLane:string|null;agentEnabled:boolean|null};
};
export const AgencyCommunicationContext=createContext<CommunicationObservation|null>(null);
export const useAgencyCommunicationObservation=()=>useContext(AgencyCommunicationContext);

const timestamp=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value))?value:null;
const flag=(value:unknown)=>typeof value==='boolean'?value:null;
const count=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;

export function observeReport(scope:CompanyScope,body:{
  asOf?:unknown;agencies?:unknown;totals?:{unassigned?:unknown;inquiries?:unknown;active?:unknown};activity?:Record<string,unknown>;lastReceipt?:unknown;
  receipts?:Record<string,unknown>;controls?:Record<string,unknown>;
}|null|undefined):CommunicationObservation|null {
  if (!body || !Array.isArray(body.agencies)) return null;
  const at=timestamp(body.asOf);
  if (!at || (scope!=='all' && body.agencies.length!==1)) return null;
  const agencies=new Map<string,{verified:boolean|null;roster:number|null;assigned:number|null}>();
  for (const row of body.agencies) {
    if(typeof row?.id!=='string'||!row.id.trim()||agencies.has(row.id)||(scope!=='all'&&row.id!==scope)) return null;
    const staff:unknown=row.staff;
    const roster=Array.isArray(staff)&&staff.every(s=>typeof s?.id==='string'&&s.id.length>0)&&
      new Set(staff.map(s=>s.id)).size===staff.length?staff.length:null;
    agencies.set(row.id,{verified:flag(row.verified),roster,assigned:count(row.assigned)});
  }
  const legacy=timestamp(body.lastReceipt),current=timestamp(body.receipts?.whatsapp);
  const whatsapp=legacy&&(!current||Date.parse(legacy)>Date.parse(current))?legacy:current;
  return {scope,at,agencies,unassigned:count(body.totals?.unassigned),inquiries:count(body.totals?.inquiries),active:count(body.totals?.active),
    activity:{whatsapp:timestamp(body.activity?.whatsapp),messenger:timestamp(body.activity?.messenger),website:timestamp(body.activity?.website)},
    receipts:{whatsapp,messenger:timestamp(body.receipts?.messenger)},
    controls:{facebookEnabled:flag(body.controls?.facebookEnabled),facebookVerifiedAt:timestamp(body.controls?.facebookVerifiedAt),
      whatsappLane:typeof body.controls?.whatsappLane==='string'?body.controls.whatsappLane:null,agentEnabled:flag(body.controls?.agentEnabled)},
  };
}
