import {CentralServiceError, parseCentralOrder, serviceGate, type CentralCompany} from './model';

/** Values must be read from owner-approved server configuration, never an office form. */
export type MedicalOfficeConfiguration = {
 company: CentralCompany;
 officeName: string;
 clinic: null | {name:string;address:string;reportingInstructions:string;confirmedByMaster:boolean};
 contact: string | null;
};
export type MedicalReferral = {
 reference:string;
 company:CentralCompany;
 officeName:string;
 candidateName:string;
 passportNo:string;
 issuedAt:string;
 draft:boolean;
 watermark:string|null;
 payment:{state:'pending'|'approved';label:string;amountMinor:number;currency:'BDT'};
 clinic:{name:string;address:string;reportingInstructions:string};
 contact:string;
 instructions:readonly string[];
 disclaimer:string;
};
const validText=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=max&&v===v.trim()&&!/[\u0000-\u001f\u007f]/.test(v);
function fail(code:string):never{throw new CentralServiceError(code);}
function configuration(value:MedicalOfficeConfiguration,company:CentralCompany){
 if(!value||value.company!==company||!validText(value.officeName,160)||(value.contact!==null&&!validText(value.contact,160)))fail('INVALID_MEDICAL_OFFICE_CONFIGURATION');
 if(value.clinic!==null&&(!validText(value.clinic.name,200)||!validText(value.clinic.address,500)||!validText(value.clinic.reportingInstructions,500)||typeof value.clinic.confirmedByMaster!=='boolean'))fail('INVALID_MEDICAL_CLINIC_CONFIGURATION');
 return value;
}

/** No booking, payment or message is performed. The request's identity never comes from printed inputs. */
export function buildMedicalReferral(orderInput:unknown,configInput:MedicalOfficeConfiguration,reference:string,now:string,mode:'draft'|'issued'):MedicalReferral{
 const order=parseCentralOrder(orderInput),config=configuration(configInput,order.identity.company);
 if(!/^MED-[A-Z0-9-]{4,60}$/.test(reference)||!['draft','issued'].includes(mode))fail('INVALID_REFERRAL_INPUT');
 const gate=serviceGate(order,'medical_referral',now);
 if(!gate.allowed)fail(gate.code);
 const clinicReady=Boolean(config.clinic?.confirmedByMaster&&config.contact);
 if(mode==='issued'&&!clinicReady)fail('MEDICAL_CLINIC_SETUP_REQUIRED');
 const draft=mode==='draft';
 return {
  reference,company:order.identity.company,officeName:config.officeName,candidateName:order.candidateName,
  passportNo:order.identity.passportNo,issuedAt:now,draft,watermark:draft?'নমুনা - চূড়ান্ত নয়':null,
  payment:{state:order.fee.state==='approved'?'approved':'pending',label:order.fee.state==='approved'?'মাস্টার কর্তৃক ফি যাচাইকৃত':'ফি জমার তথ্য সাবমিট - যাচাই বাকি (Pending)',amountMinor:order.fee.amountMinor,currency:'BDT'},
  clinic:config.clinic?{name:config.clinic.name,address:config.clinic.address,reportingInstructions:config.clinic.reportingInstructions}:{name:'[মেডিক্যাল সেন্টারের নাম]',address:'[মেডিক্যাল সেন্টারের ঠিকানা]',reportingInstructions:'[অফিস কর্তৃক নিশ্চিত সময় / রিপোর্টিং নির্দেশনা]'},
  contact:config.contact||'[অফিসের যোগাযোগ]',
  instructions:[
   'অফিস থেকে মেডিক্যাল সেন্টার ও রিপোর্টিং নির্দেশনা নিশ্চিত করে যাত্রা করুন।',
   'মূল পাসপোর্ট, প্রয়োজনীয় কপি এবং এই প্রিন্ট করা referral slip সঙ্গে রাখুন।',
   'ফি Pending থাকলে অফিসের নির্দেশ অনুযায়ী পরে নিষ্পত্তি করুন; এই স্লিপ Paid receipt নয়।',
  ],
  disclaimer:draft?'এটি কেবল নকশার নমুনা। বাস্তব মেডিক্যাল পরীক্ষা বা booking-এর জন্য ব্যবহারযোগ্য নয়।':'এটি অফিসের Medical referral slip; মেডিক্যাল ফলাফল, Paid receipt বা সেন্টারের confirmed booking নয়।',
 };
}

/** Render for the already-bound private delivery job. No credentials or reusable storage URL are included. */
export function medicalDocumentNotice(orderInput:unknown,configInput:MedicalOfficeConfiguration,reference:string,now:string):string{
 const referral=buildMedicalReferral(orderInput,configInput,reference,now,'draft');
 return [
  'মেডিক্যালের জন্য পাসপোর্ট কপি',
  `অফিস: ${referral.officeName}`,
  `রেফারেন্স: ${referral.reference}`,
  `যাত্রীর নাম: ${referral.candidateName}`,
  `পাসপোর্ট: ${referral.passportNo}`,
  `ফি: ${referral.payment.label}`,
  'সংযুক্ত পাসপোর্ট কপির ভিত্তিতে মেডিক্যালের পরবর্তী নির্দেশনা দিন।',
 ].join('\n');
}
