export const chatStages = ['New','Active','Waiting','Follow-up','Closed'] as const;
export type ChatStage = typeof chatStages[number];
export type WorkState = {stage:ChatStage;followup_at:string|null;tags:string[];version:number};
export type Lead = {id:number;name:string;mobile:string;source:string;assigned_to:string;status:string;target_country?:string;trade?:string;city?:string;notes?:string;next_followup_date?:string;created_at?:string};
export type WorkEvent = {id:string;kind:string;body:string;actor:string;created_at:string};
export type CustomerContext = {work:WorkState;lead:Lead|null;previousLeads?:Lead[];relatedLeadsAvailable?:boolean;events:WorkEvent[];preview:boolean;enabled:boolean};
export const emptyWork:WorkState={stage:'New',followup_at:null,tags:[],version:0};
export function channelOf(phone:string){return phone.startsWith('web:')?'Website':phone.startsWith('fb:')?'Messenger':'WhatsApp';}
export function dueAt(work:WorkState,now=Date.now()){return work.stage!=='Closed'&&Boolean(work.followup_at)&&Date.parse(work.followup_at!)<=now;}
export function matchesInbox(view:string,c:{assigned_staff?:string|null;unread_count?:number},work:WorkState,username?:string){
 if(view==='mine')return Boolean(username)&&c.assigned_staff?.toLowerCase()===username?.toLowerCase();
 if(view==='unread')return (c.unread_count||0)>0;
 if(view==='unassigned')return !c.assigned_staff;
 if(view==='followup')return work.stage!=='Closed'&&Boolean(work.followup_at);
 if(view==='closed')return work.stage==='Closed';
 return true;
}
export const quickReplies=[
 {category:'Documents',text:'আপনার পাসপোর্ট আছে কি? থাকলে মেয়াদটি জানাবেন।'},
 {category:'Visa',text:'আপনি কোন দেশে এবং কোন কাজের জন্য আগ্রহী?'},
 {category:'Medical',text:'আপনার মেডিকেল পরীক্ষা সম্পন্ন হয়েছে কি?'},
 {category:'BMET',text:'আপনার BMET রেজিস্ট্রেশন সম্পন্ন হয়েছে কি?'},
 {category:'Ticket',text:'আপনার ভ্রমণের সম্ভাব্য তারিখ ও গন্তব্য জানাবেন।'},
 {category:'Payment',text:'আপনার আবেদনের তথ্য দেখে দায়িত্বপ্রাপ্ত প্রতিনিধি অনুমোদিত খরচ জানাবেন।'},
 {category:'Follow-up',text:'আমাদের প্রতিনিধি আপনার সঙ্গে যোগাযোগ করবেন। কথা বলার সুবিধাজনক সময়টি জানাবেন।'},
];
