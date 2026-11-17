export const assignmentTemplates={
 customer:{name:'alislah_assigned_representative_customer_v1',language:'bn',body:'আপনার পরবর্তী ধাপ সম্পর্কে সহায়তার জন্য প্রতিনিধি নির্ধারণ করা হয়েছে।\n\n👤 প্রতিনিধি: {{1}}\n📞 WhatsApp: {{2}}\n\nনিচের বাটনে ক্লিক করে আপনার প্রতিনিধিকে মেসেজ দিন। তিনি আপনার প্রশ্ন ও প্রয়োজনীয় কাগজপত্রের বিষয়ে সহায়তা করবেন।',button:'প্রতিনিধিকে মেসেজ'},
 staff:{name:'alislah_assigned_customer_staff_v2',language:'bn',body:'AL ISLAH INTERNATIONAL\nআপনার কাছে নতুন একটি কাস্টমার চ্যাট অ্যাসাইন হয়েছে।\n\n👤 কাস্টমার: {{1}}\n📞 WhatsApp: {{2}}\n🏷️ আপনার চ্যাট ID: {{3}}\n\nকাস্টমারের প্রশ্ন দেখে নিচের বাটন থেকে ব্যক্তিগত WhatsApp-এ যোগাযোগ করুন।',button:'কাস্টমারকে মেসেজ'},
} as const;
export function approvedAssignmentTemplate(value:unknown,audience:'customer'|'staff'){
 const v=value as {name?:string;status?:string;language?:string;category?:string;components?:{type:string;text?:string;buttons?:{type:string;text:string;url?:string}[]}[]};const t=assignmentTemplates[audience];
 if(v?.name!==t.name||v.status!=='APPROVED'||v.language!=='bn'||!['UTILITY','MARKETING'].includes(v.category??''))return false;
 // Marketing reclassification is surfaced and requires an explicit configuration change before sends.
 if(v.category!=='UTILITY')return false;
 const body=v.components?.find(c=>c.type==='BODY'),buttons=v.components?.find(c=>c.type==='BUTTONS')?.buttons;
 return body?.text===t.body&&buttons?.length===1&&buttons[0].type==='URL'&&buttons[0].text===t.button&&buttons[0].url==='https://probashlink.com/connect/{{1}}';
}
export type HandoffJob={id:string;lease:string;audience:'customer'|'staff';recipient:string;template:string;parameters:string[];text:string;url:string;sourceChannel:'whatsapp'|'facebook_1'|'facebook_2';sourceAccount:string;sourcePeer:string;windowOpen:boolean};
export function validHandoffJob(j:unknown):j is HandoffJob{
 const v=j as HandoffJob,t=assignmentTemplates[v?.audience];
 return !!t&&/^[a-f0-9-]{36}$/.test(v.id)&&/^[a-f0-9-]{36}$/.test(v.lease)&&/^[1-9][0-9]{7,14}$/.test(v.recipient)&&v.template===t.name&&Array.isArray(v.parameters)&&v.parameters.length===(v.audience==='customer'?2:3)&&v.parameters.every(x=>typeof x==='string'&&x.length>0&&x.length<=150)&&typeof v.text==='string'&&v.text===t.body.replace(/\{\{(\d+)\}\}/g,(_,n)=>v.parameters[Number(n)-1])&&/^https:\/\/probashlink\.com\/connect\/[a-f0-9]{64}$/.test(v.url)&&['whatsapp','facebook_1','facebook_2'].includes(v.sourceChannel)&&/^\d{5,30}$/.test(v.sourceAccount)&&/^\d{5,30}$/.test(v.sourcePeer)&&typeof v.windowOpen==='boolean';
}
export function assignmentPayload(j:HandoffJob,mode:'template'|'session'){
 const t=assignmentTemplates[j.audience];
 if(mode==='template')return {messaging_product:'whatsapp',recipient_type:'individual',to:j.recipient,type:'template',template:{name:t.name,language:{code:'bn'},components:[{type:'body',parameters:j.parameters.map(text=>({type:'text',text}))},{type:'button',sub_type:'url',index:'0',parameters:[{type:'text',text:j.url.split('/').pop()}]}]},biz_opaque_callback_data:j.id};
 if(j.audience!=='customer'||!j.windowOpen)throw Error('SESSION_NOT_ALLOWED');
 if(j.sourceChannel==='whatsapp')return {messaging_product:'whatsapp',recipient_type:'individual',to:j.sourcePeer,type:'interactive',interactive:{type:'cta_url',body:{text:j.text},action:{name:'cta_url',parameters:{display_text:t.button,url:j.url}}},biz_opaque_callback_data:j.id};
 return {recipient:{id:j.sourcePeer},messaging_type:'RESPONSE',message:{attachment:{type:'template',payload:{template_type:'button',text:j.text,buttons:[{type:'web_url',url:j.url,title:t.button}]}}}};
}
