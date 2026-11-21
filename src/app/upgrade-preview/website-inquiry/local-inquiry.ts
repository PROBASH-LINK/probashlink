'use client';
import {useSyncExternalStore} from 'react';
import {companyLabels,isCompanyId,type CompanyId} from '@/lib/companies/catalog';

const storageKey='probashlink.preview.website-inquiry.v1';
const changed='probashlink-preview-inquiry-changed';
export const sampleTopics={
 factory:{country:'মালয়েশিয়া',work:'কারখানার কাজ'},
 warehouse:{country:'সৌদি আরব',work:'গুদামের কাজ'},
};
export type SampleTopic=keyof typeof sampleTopics;
export {companyLabels as sampleAgencyLabels};
export type SampleAgency=CompanyId;
export const sampleStaff=(agency:SampleAgency)=>'SAMPLE-'+agency.toUpperCase()+'-01';
type Message={id:string;at:string;text:string;source?:'customer'|'staff'};
export type SampleInquiry={receipt:string;topic:SampleTopic;messages:Message[];preferredAgency:SampleAgency|null;agency:SampleAgency;takenAt:string|null};
const firstSampleAgency:SampleAgency='alislah';
function snapshot(){
 try{return sessionStorage.getItem(storageKey)??'';}catch{return '';}
}
function unpack(raw:string):SampleInquiry|null{
 try{
   const item=JSON.parse(raw);
   if(!item||typeof item.receipt!=='string'||!Object.hasOwn(sampleTopics,item.topic)||!Array.isArray(item.messages)||!item.messages.length||
     !item.messages.every((m:Message)=>m&&typeof m.id==='string'&&typeof m.text==='string'&&typeof m.at==='string'&&Number.isFinite(Date.parse(m.at))))return null;
   // The first preview stored only customer messages, without assignment or takeover fields.
   if(item.agency!==undefined&&!isCompanyId(item.agency))return null;
   if(item.preferredAgency!=null&&!isCompanyId(item.preferredAgency))return null;
   return {...item,agency:item.agency??item.preferredAgency??firstSampleAgency,preferredAgency:item.preferredAgency??null,takenAt:item.takenAt??null};
 }catch{return null;}
}
function subscribe(listener:()=>void){
 window.addEventListener(changed,listener);window.addEventListener('pageshow',listener);
 return ()=>{window.removeEventListener(changed,listener);window.removeEventListener('pageshow',listener);};
}
export function useSampleInquiry(){
 return unpack(useSyncExternalStore(subscribe,snapshot,()=>''));
}
function persist(inquiry:SampleInquiry){
 sessionStorage.setItem(storageKey,JSON.stringify(inquiry));
 window.dispatchEvent(new Event(changed));
}
export function saveSampleMessage(topic:SampleTopic,text:string,requestId:string,receipt:string|null,preferredAgency:SampleAgency|null=null){
 const saved=unpack(snapshot()),body=text.trim();
 if(!body||body.length>500)throw Error('INVALID_MESSAGE');
 if(saved?.messages.some(m=>m.id===requestId))return saved.receipt;
 if(receipt&&saved?.receipt!==receipt)throw Error('INQUIRY_CHANGED');
 if(!receipt&&saved)return saved.receipt;
 const next:SampleInquiry=saved??{receipt:'SAMPLE-'+crypto.randomUUID().slice(0,8),topic,messages:[],preferredAgency,
   agency:preferredAgency??firstSampleAgency,takenAt:null};
 next.messages.push({id:requestId,at:new Date().toISOString(),text:body,source:'customer'});
 persist(next);
 return next.receipt;
}
function ownedSample(receipt:string,agency:SampleAgency){
 const item=unpack(snapshot());
 if(!item||item.receipt!==receipt||item.agency!==agency)throw Error('WRONG_SAMPLE_OWNER');
 return item;
}
export function takeSampleInquiry(receipt:string,agency:SampleAgency){
 const item=ownedSample(receipt,agency);
 if(!item.takenAt)persist({...item,takenAt:new Date().toISOString()});
}
export function replyToSampleInquiry(receipt:string,agency:SampleAgency,requestId:string,text:string){
 const item=ownedSample(receipt,agency),body=text.trim();
 if(!item.takenAt||!body||body.length>500)throw Error('INVALID_SAMPLE_REPLY');
 if(item.messages.some(m=>m.id===requestId&&m.source==='staff'))return;
 if(item.messages.at(-1)?.source==='staff')throw Error('ALREADY_ANSWERED');
 persist({...item,messages:[...item.messages,{id:requestId,at:new Date().toISOString(),text:body,source:'staff'}]});
}
