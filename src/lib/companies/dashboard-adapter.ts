import type {IsolatedCompanyId} from './catalog';
import {unavailableProcessingStages,type Overview} from '@/lib/dashboard/overview';
import type {CompanyReport} from './report-gateway';
const labels:Record<string,string>={medical:'Medical FIT',police:'Police clearance',biometric:'Biometric',mofa:'MOFA attestation',visa:'Visa stamping',work:'Work permit',permission:'BMET permission',manpower:'Manpower card',scheduled:'Flight scheduled',ticket:'Ticket issued',flight:'Flight confirmed'};
export function thawabetDashboardSnapshot(value:unknown,company:IsolatedCompanyId='thawabet'):Overview {
 const r=value as CompanyReport;
 if(!r||r.company!==company||!r.generatedAt||Number.isNaN(Date.parse(r.generatedAt))||['leads','passports','activePassports','interviews','staff','conversations','followupsToday','followupsOverdue'].some(key=>!Number.isSafeInteger((r as unknown as Record<string,unknown>)[key])||Number((r as unknown as Record<string,unknown>)[key])<0))throw Error('Could not verify this company report.');
 if(!r.processing||Object.keys(labels).some(k=>!Number.isSafeInteger(r.processing[k])||r.processing[k]<0)||!Array.isArray(r.leadsByStatus)||r.leadsByStatus.some(x=>typeof x.label!=='string'||!Number.isSafeInteger(x.count)||x.count<0)||!Array.isArray(r.receiptsByStatus))throw Error('Incomplete company report.');
 const pending=r.receiptsByStatus.find(x=>x.label==='Pending')?.count??0;
 if(!Number.isSafeInteger(pending)||pending<0)throw Error('Incomplete company report.');
 return {checkedAt:r.generatedAt,today:new Date(r.generatedAt).toLocaleDateString('en-CA',{timeZone:'Asia/Dhaka'}),passports:r.passports,activePassports:r.activePassports,interviews:r.interviews,staff:r.staff,leads:r.leads,conversations:r.conversations,followupsToday:r.followupsToday,followupsOverdue:r.followupsOverdue,pendingReceipts:pending,stages:r.leadsByStatus,processing:Object.entries(labels).map(([key,label])=>({key,label,count:r.processing[key],...(['medical','visa','work','permission','manpower'].includes(key)?{href:'/management/dashboard/passports/workflow'}:{})})),processingUnavailable:unavailableProcessingStages,finance:{available:false,received:null,outstanding:null,anomalies:0,daily:[]},notices:[],activity:[]};
}
// Explicit destinations: never fall back to an AL ISLAH page on unknown routes.
export function thawabetDashboardHref(value:string,company:IsolatedCompanyId='thawabet'):string {
 const u=new URL(value,'https://workspace.invalid');
 const suffix=u.pathname.replace(/^\/management\/dashboard/,'');
 const resource=suffix==='/whatsapp-chat'?'leads':suffix==='/follow-ups'?'followups':suffix==='/staff-list'?'staff':suffix==='/money-receipt'?'receipts':suffix==='/passports'?'passports':suffix==='/passports/workflow'?'workflow':null;
 if(!resource)throw Error('UNMAPPED_COMPANY_DESTINATION');
 const query=new URLSearchParams(u.searchParams);
 query.set('module',resource);
 return `/management/companies/${company}?${query}`;
}
