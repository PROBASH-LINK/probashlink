import {templateComponentsHash} from '@/lib/takamol/delivery';
export type PoliceNoticeKind='payment_request'|'payment_receipt'|'documents_request'|'clearance_complete';
export type PoliceAudience='passenger'|'staff';
const footer={type:'FOOTER',text:'AL ISLAH INTERNATIONAL RL-1628'};
const paymentButton={type:'BUTTONS',buttons:[{type:'URL',text:'পেমেন্ট করুন',url:'https://probashlink.com/police-clearance/pay#token={{1}}'}]};
/** Draft exact definitions. Nothing in this file asserts Meta approval or submits a template. */
export const policeTemplates={
 passenger_payment:{name:'alislah_police_payment_request_v1',category:'UTILITY',language:'bn',components:[
  {type:'BODY',text:'সম্মানিত {{1}}, পাসপোর্ট {{2}}। আপনার পুলিশ ক্লিয়ারেন্সের ফি {{3}} টাকা। নিচের বাটনে পেমেন্ট করে রেফারেন্স ও পেমেন্টের প্রমাণ জমা দিন। যাচাইয়ের পর পেমেন্ট নিশ্চিত হবে।'},footer,paymentButton]},
 staff_payment:{name:'alislah_police_staff_payment_request_v1',category:'UTILITY',language:'bn',components:[
  {type:'BODY',text:'আপনার দায়িত্বে থাকা যাত্রী {{1}}, পাসপোর্ট {{2}}-এর পুলিশ ক্লিয়ারেন্সের ফি {{3}} টাকা। পেমেন্ট সম্পন্ন করতে সহায়তা করুন। পেমেন্ট যাচাইয়ের পর নিশ্চিত হবে।'},footer,paymentButton]},
 passenger_receipt:{name:'alislah_police_payment_receipt_v1',category:'UTILITY',language:'bn',components:[
  {type:'HEADER',format:'DOCUMENT'},{type:'BODY',text:'সম্মানিত {{1}}, পাসপোর্ট {{2}}। আপনার পুলিশ ক্লিয়ারেন্সের {{3}} টাকা পেমেন্ট নিশ্চিত হয়েছে। পেমেন্ট রসিদ সংযুক্ত আছে।'},footer]},
 passenger_documents:{name:'alislah_police_documents_request_v1',category:'UTILITY',language:'bn',components:[
  {type:'BODY',text:'সম্মানিত {{1}}, পাসপোর্ট {{2}}। পুলিশ ক্লিয়ারেন্সের জন্য নিচের বাটনে এই তিনটি কাগজ জমা দিন: ১. জাতীয় পরিচয়পত্র / ভোটার আইডির ছবি, ২. নাগরিকত্ব সনদ, ৩. বিদ্যুৎ বিলের কপি।'},footer,{type:'BUTTONS',buttons:[{type:'URL',text:'কাগজ জমা দিন',url:'https://probashlink.com/police-clearance/documents#token={{1}}'}]}]},
 staff_documents:{name:'alislah_police_staff_documents_request_v1',category:'UTILITY',language:'bn',components:[
  {type:'BODY',text:'আপনার দায়িত্বে থাকা যাত্রী {{1}}, পাসপোর্ট {{2}}-এর পুলিশ ক্লিয়ারেন্সের জন্য তিনটি কাগজ সংগ্রহ করে জমা দিন: ১. জাতীয় পরিচয়পত্র / ভোটার আইডির ছবি, ২. নাগরিকত্ব সনদ, ৩. বিদ্যুৎ বিলের কপি।'},footer,{type:'BUTTONS',buttons:[{type:'URL',text:'কাগজ জমা দিন',url:'https://probashlink.com/police-clearance/documents?case={{1}}'}]}]},
 passenger_complete:{name:'alislah_police_clearance_complete_v1',category:'UTILITY',language:'bn',components:[{type:'HEADER',format:'DOCUMENT'},{type:'BODY',text:'সম্মানিত {{1}}, পাসপোর্ট {{2}}। আপনার পুলিশ ক্লিয়ারেন্স সম্পন্ন হয়েছে। পুলিশ ক্লিয়ারেন্সের কপি সংযুক্ত আছে।'},footer]},
 staff_complete:{name:'alislah_police_staff_clearance_complete_v1',category:'UTILITY',language:'bn',components:[{type:'HEADER',format:'DOCUMENT'},{type:'BODY',text:'আপনার দায়িত্বে থাকা যাত্রী {{1}}, পাসপোর্ট {{2}}-এর পুলিশ ক্লিয়ারেন্স সম্পন্ন হয়েছে। সংযুক্ত কপিটি যাত্রীকে বুঝিয়ে দিন।'},footer]},
} as const;
export function policeTemplate(kind:PoliceNoticeKind,audience:PoliceAudience){
 if(kind==='payment_receipt'){if(audience!=='passenger')throw Error('POLICE_STAFF_RECEIPT_FORBIDDEN');return policeTemplates.passenger_receipt;}
 if(kind==='clearance_complete')return audience==='staff'?policeTemplates.staff_complete:policeTemplates.passenger_complete;
 return kind==='documents_request'?(audience==='staff'?policeTemplates.staff_documents:policeTemplates.passenger_documents):(audience==='staff'?policeTemplates.staff_payment:policeTemplates.passenger_payment);
}
export function policeTemplateHash(kind:PoliceNoticeKind,audience:PoliceAudience){return templateComponentsHash(policeTemplate(kind,audience).components);}
