import {hasCompanyFinance,isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {canOpenCompanySection} from '@/lib/companies/module-access';
import {staffCustomerChatHref} from '@/lib/lead-routing/customer-chat-path';
import {leadInboxHref} from '@/lib/leads/navigation';
import {canOpenManagementPath} from '@/lib/security/management-access';
import type {Copy,StaffDestination} from './model';

export type StaffNavItem={id:StaffDestination;label:Copy};
const definitions:readonly StaffNavItem[]=[
 {id:'today',label:{bn:'আজকের কাজ ও করণীয়',en:'Today & Tasks'}},
 {id:'chat',label:{bn:'যোগাযোগ',en:'Communication'}},
 {id:'group',label:{bn:'স্টাফ গ্রুপ',en:'Staff Group'}},
 {id:'leads',label:{bn:'আমার লিড ও ক্লায়েন্ট',en:'My leads & clients'}},
 {id:'passports',label:{bn:'আমার পাসপোর্ট',en:'My Passports'}},
 {id:'workflow',label:{bn:'আমার ওয়ার্কফ্লো',en:'My Workflow'}},
 {id:'inbox',label:{bn:'WhatsApp ইনবক্স',en:'WhatsApp Inbox'}},
 {id:'calls',label:{bn:'কল',en:'Calls'}},
 {id:'followups',label:{bn:'ফলো-আপ',en:'Follow-ups'}},
 {id:'services',label:{bn:'পেইড সার্ভিস',en:'Paid services'}},
 {id:'commissions',label:{bn:'আমার কমিশন',en:'My commissions'}},
 {id:'tools',label:{bn:'সহায়ক টুলস',en:'Tools'}},
 {id:'profile',label:{bn:'আমার প্রোফাইল',en:'My profile'}},
];
const legacy:Partial<Record<StaffDestination,string>>={
 today:'',calls:'/whatsapp-calls',passports:'/passports',inbox:'/whatsapp-chat',followups:'/follow-ups',
 services:'/paid-services',tools:'/tools',profile:'/profile',
};
const isolated:Partial<Record<StaffDestination,string>>={
 today:'overview',profile:'account',tools:'tools',leads:'leads',inbox:'leads',passports:'passports',
 followups:'followups',services:'paid-services',commissions:'commissions',
};

function safeLeadId(value:string):string|null {
 if(!/^[0-9]+$/.test(value))return null;
 const id=Number(value);
 return Number.isSafeInteger(id)&&id>0?String(id):null;
}

/** Presentation links only. Existing destination pages verify the Staff actor and company. */
export function staffHref(company:CompanyId,destination:StaffDestination,recordId?:string,username?:string):string|null {
 if(!isCompanyId(company)||!definitions.some(item=>item.id===destination))return null;
 // Only the existing lead inbox has a verified record selector. Never carry a
 // caller-supplied selector into passport, payment, profile or company URLs.
 const selected=destination==='leads'&&recordId!==undefined?safeLeadId(recordId):undefined;
 if(selected===null)return null;
 if(destination==='chat')return staffCustomerChatHref(company,username);
 if(destination==='group')return `/management/staff-chat/${company}`;
 if(destination==='workflow'){
  const fullWorkflow='/management/dashboard/passports/workflow';
  if(company==='alislah'&&canOpenManagementPath('Staff',fullWorkflow))return fullWorkflow;
  if(company!=='alislah'&&canOpenCompanySection(company,'staff','workflow'))return `/management/agencies/${company}?module=workflow`;
  // The processing workspace is restricted. Staff can see status on their assigned passports.
  const passports=staffHref(company,'passports');
  return passports?`${passports}${passports.includes('?')?'&':'?'}view=workflow`:null;
 }
 if(company==='alislah'){
  if(destination==='leads')return leadInboxHref(selected);
  const suffix=Object.hasOwn(legacy,destination)?legacy[destination]:undefined;
  if(suffix===undefined)return null;
  const pathname=`/management/dashboard${suffix}`;
  return canOpenManagementPath('Staff',pathname)?pathname:null;
 }
 const section=Object.hasOwn(isolated,destination)?isolated[destination]:undefined;
 if(section===undefined||destination==='commissions'&&!hasCompanyFinance(company))return null;
 const pathname=`/management/agencies/${company}`;
 if(destination==='today')return pathname;
 const query=new URLSearchParams({module:section});
 if(destination==='leads'){
  query.set('view','leads');
  if(selected)query.set('lead',selected);
 }
 return `${pathname}?${query}`;
}

export function staffDestinationLabel(destination:StaffDestination){
 return definitions.find(item=>item.id===destination)?.label;
}

export function staffNavItems(company:CompanyId,username?:string):StaffNavItem[] {
 return definitions.filter(item=>['today','chat','leads','inbox','followups','calls','passports','workflow'].includes(item.id)&&staffHref(company,item.id,undefined,username));
}
