import {hasCompanyFinance,isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {staffCustomerChatHref} from '@/lib/lead-routing/customer-chat-path';
import {leadInboxHref} from '@/lib/leads/navigation';
import {canOpenManagementPath} from '@/lib/security/management-access';
import type {Copy,StaffDestination} from './model';

export type StaffNavItem={id:StaffDestination;label:Copy};
const definitions:readonly StaffNavItem[]=[
 {id:'today',label:{bn:'আজকের কাজ',en:'Today'}},
 {id:'chat',label:{bn:'চ্যাট',en:'Chat'}},
 {id:'leads',label:{bn:'আমার লিড',en:'My leads'}},
 {id:'passports',label:{bn:'আমার পাসপোর্ট',en:'My passports'}},
 {id:'inbox',label:{bn:'ইনবক্স',en:'Inbox'}},
 {id:'followups',label:{bn:'ফলো-আপ',en:'Follow-ups'}},
 {id:'services',label:{bn:'পেইড সার্ভিস',en:'Paid services'}},
 {id:'commissions',label:{bn:'আমার কমিশন',en:'My commissions'}},
 {id:'tools',label:{bn:'সহায়ক টুলস',en:'Tools'}},
 {id:'profile',label:{bn:'আমার প্রোফাইল',en:'My profile'}},
];
const legacy:Partial<Record<StaffDestination,string>>={
 today:'',passports:'/passports',inbox:'/whatsapp-chat',followups:'/follow-ups',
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
 if(company==='alislah'){
  if(destination==='leads')return leadInboxHref(selected);
  const suffix=Object.hasOwn(legacy,destination)?legacy[destination]:undefined;
  if(suffix===undefined)return null;
  const pathname=`/management/dashboard${suffix}`;
  return canOpenManagementPath('Staff',pathname)?pathname:null;
 }
 const section=Object.hasOwn(isolated,destination)?isolated[destination]:undefined;
 if(section===undefined||destination==='commissions'&&!hasCompanyFinance(company))return null;
 const pathname=`/management/companies/${company}`;
 if(destination==='today')return pathname;
 const query=new URLSearchParams({module:section});
 if(destination==='leads'){
  query.set('view','leads');
  if(selected)query.set('lead',selected);
 }
 return `${pathname}?${query}`;
}

export function staffNavItems(company:CompanyId,username?:string):StaffNavItem[] {
 return definitions.filter(item=>!['inbox','leads','followups'].includes(item.id)).flatMap(item=>staffHref(company,item.id,undefined,username)?[{...item,label:{...item.label}}]:[]);
}
