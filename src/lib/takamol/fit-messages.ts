/** Pure delivery plan only. Call with server-loaded company/passport/staff/payment data.
 * This module does not create payments, send messages, or claim delivery. */
export type TakamolFitInput = {
 companyId:string; passportId:string; passengerName:string; passportNumber:string;
 medicalStatus:string; trigger?:'medical_fit'|'manual'; source:'regular'|'legacy_representative'; passengerWhatsApp:string;
 staff:{id:string;name:string;companyId:string;whatsApp:string};
 payment:{id:string;companyId:string;passportId:string;status:'pending'|'submitted'|'approved';startedByStaff?:boolean;amount:number;currency:'BDT';token:string};
 publicOrigin:string;
};
function text(value:string){if(typeof value!=='string'||!value.trim()||value.length>160||/[\x00-\x1f\x7f]/.test(value))throw Error('INVALID_RECORD');return value.trim();}
function phone(value:string){if(typeof value!=='string'||!/^\+?[0-9 ()-]+$/.test(value))throw Error('INVALID_WHATSAPP');let n=value.replace(/\D/g,'');if(/^01[3-9]\d{8}$/.test(n))n='88'+n;if(!/^[1-9]\d{7,14}$/.test(n)||(n.startsWith('880')&&!/^8801[3-9]\d{8}$/.test(n)))throw Error('INVALID_WHATSAPP');return n;}
export function planTakamolFitMessages(input:TakamolFitInput){
 const company=text(input.companyId),passportId=text(input.passportId),staffId=text(input.staff.id),paymentId=text(input.payment.id);
 if(input.source!=='regular'||(!['manual','medical_fit'].includes(input.trigger??'medical_fit'))||((input.trigger??'medical_fit')==='medical_fit'&&input.medicalStatus.toUpperCase()!=='FIT'))throw Error('NOT_ELIGIBLE');
 if(input.staff.companyId!==company||input.payment.companyId!==company||input.payment.passportId!==passportId)throw Error('RECORD_SCOPE_MISMATCH');
 if(input.payment.status!=='pending')return {paymentId,messages:[],paymentUrl:null};
 if(input.payment.amount!==25000||input.payment.currency!=='BDT')throw Error('PAYMENT_AMOUNT_MISMATCH');
 if(!/^[A-Za-z0-9_-]{32,128}$/.test(input.payment.token))throw Error('INVALID_PAYMENT_TOKEN');
 const origin=new URL(input.publicOrigin);
 const local=origin.hostname==='127.0.0.1'||origin.hostname==='localhost';
 if((origin.protocol!=='https:'&&!(local&&origin.protocol==='http:'))||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw Error('INVALID_PAYMENT_ORIGIN');
 const paymentUrl=new URL('/takamol-pay/'+input.payment.token,origin).href;
 if(input.trigger==='manual'||input.payment.startedByStaff===true)return {paymentId,paymentUrl,messages:[]};
 const name=text(input.passengerName),passport=text(input.passportNumber),staffName=text(input.staff.name);
 const destinations=[phone(input.staff.whatsApp),phone(input.passengerWhatsApp)];
 const staffIntro=`আপনার দায়িত্বে থাকা ${name}, পাসপোর্ট ${passport} মেডিকেলে FIT হয়েছেন।`;
 const passengerIntro=`${name}, পাসপোর্ট ${passport}-এর মেডিকেল ফলাফল FIT হয়েছে।`;
 const messages=[{role:'staff' as const,to:destinations[0],key:`${company}:${paymentId}:staff:${staffId}`,text:`${staffName}, ${staffIntro} এখন তাঁর তাকামুল করতে হবে। তাকামুল ফি ২৫,০০০ টাকা। পেমেন্ট লিংক: ${paymentUrl}`},{role:'passenger_or_agent' as const,to:destinations[1],key:`${company}:${paymentId}:passenger`,text:`${passengerIntro} এখন তাকামুল করতে হবে। দ্রুত তাকামুলের ফি ২৫,০০০ টাকা পেমেন্ট করুন। পেমেন্ট লিংক: ${paymentUrl}`}];
 // One real number must not get duplicate requests when staff is the entered agent.
 return {paymentId,paymentUrl,messages:messages.filter((m,i)=>destinations.indexOf(m.to)===i)};
}
