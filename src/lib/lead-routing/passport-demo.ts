import 'server-only';
import {officialMetaMockToken} from './official-meta-mock';

/**
 * Local-preview only: demo passport rows for a Staff viewer when the isolated
 * official-Meta mock is active (development build, localhost host, mock token set).
 * Production and preview builds never reach this file's data; the real gateway stays untouched.
 */
type DemoRow={id:number;unique_id:string;name:string;passport_no:string;mobile:string;category:string;staff:string;
 due:number;status:string;amount:number;paid:number;date:string;age:number|null;referred_by:string|null;is_free_medical:boolean;takamol_status:string|null};

const statuses=['Active','Pending','Visa Requested','Processing','Visa Issued','Issued','Delivered'];
const categories=['Driver','Mason','Electrician','Cleaner','Plumber','Cook'];

function day(offset:number){const d=new Date();d.setDate(d.getDate()-offset);return d.toISOString().slice(0,10);}

export function passportDemoEnabled(request:Request,company:string,role:string){
 const host=request.headers.get('host');
 return company==='mahmuda'&&role==='Staff'&&Boolean(officialMetaMockToken())&&(host==='localhost:3000'||host==='127.0.0.1:3000');
}

export function passportDemoPage(staffUsername:string,staffName:string,page:number,search:string,status:string){
 const rows:DemoRow[]=Array.from({length:23},(_,i)=>{
  const n=i+1;const st=statuses[i%statuses.length];
  return {id:9000+n,unique_id:'DEMO-'+String(n).padStart(4,'0'),name:'Demo Passenger '+n,passport_no:'A0'+String(1234500+n),
   mobile:'01700000'+String(100+n),category:categories[i%categories.length],staff:staffUsername,due:n%3===0?15000:0,status:st,
   amount:85000+(n%5)*5000,paid:n%3===0?70000:85000+(n%5)*5000,date:day(n*3),age:null,referred_by:null,is_free_medical:n%4===0,takamol_status:n%2===0?'Pending':null};
 });
 const pattern=search.trim().toLowerCase();
 const filtered=rows.filter(r=>(!pattern||r.name.toLowerCase().includes(pattern)||r.passport_no.toLowerCase().includes(pattern)||r.unique_id.toLowerCase().includes(pattern))
  &&(status==='All'||status==='Active'&&['Active','Pending'].includes(r.status)||status==='Processing'&&['Visa Requested','Processing'].includes(r.status)
   ||status==='Issued'&&['Visa Issued','Issued'].includes(r.status)||status==='Delivered'&&r.status==='Delivered'));
 const month=new Date().toISOString().slice(0,7);
 const prev=new Date();prev.setMonth(prev.getMonth()-1);const prevMonth=prev.toISOString().slice(0,7);
 return {company:'mahmuda',page,pageSize:10,total:filtered.length,rows:filtered.slice(page*10,page*10+10),
  stats:{total:rows.length,currentMonth:rows.filter(r=>r.date.startsWith(month)).length,previousMonth:rows.filter(r=>r.date.startsWith(prevMonth)).length},
  staff:[{name:staffName,username:staffUsername}],editableSimpleStages:[] as string[],demo:true};
}

const stageOrder=['medical_status','takamol_status','tasheer_status','police_status','fit_card_status','visa_status','bmet_training_status','bmet_status','ticket_status'] as const;
/** Workflow view: same demo passengers, each a different number of completed stages. */
export function workflowDemoPage(staffUsername:string,page:number,search:string,filter:string){
 const base=passportDemoPage(staffUsername,staffUsername,0,'','All');
 const all=Array.from({length:23},(_,i)=>{
  const n=i+1;const done=n%10; // 0..9 stages done
  const row:Record<string,unknown>={id:9000+n,name:'Demo Passenger '+n,passport_no:'A0'+String(1234500+n),staff:staffUsername,
   category:categories[i%categories.length],amount:85000+(n%5)*5000,paid:n%3===0?40000:85000+(n%5)*5000,due:n%3===0?45000:0,
   status:done>=9?'Delivered':done>=6?'Visa Issued':done>=3?'Processing':'Active',
   visa_issued_date:done>=6?day(n*9):null,medical_status:'',takamol_ticket_status:done>=2?'DONE':'',takamol_status:'',tasheer_status:'',police_status:'',
   fit_card_status:'',visa_status:'',bmet_training_status:'',bmet_status:'',ticket_status:'',ksa_status_note:null,iqama_no:done>=9?'2'+String(400000000+n):null,
   ksa_status:done>=9?'IN WORK':null,in_room_date:done>=9?day(n):null,in_work_date:done>=9?day(Math.max(0,n-2)):null};
  stageOrder.forEach((key,index)=>{row[key]=index<done?'DONE':index===done?'PENDING':'';});
  return row;
 });
 const pattern=search.trim().toLowerCase();
 const filtered=all.filter(r=>(!pattern||String(r.name).toLowerCase().includes(pattern)||String(r.passport_no).toLowerCase().includes(pattern))
  &&(filter==='ALL_PASSPORT'||filter==='COMPLETE'&&r.status==='Delivered'
   ||r.visa_status==='DONE'&&r.status!=='Delivered'&&(filter==='ALL_VISAS'||filter==='DUE'&&Number(r.paid)<50000||filter==='EXPIRE'&&Boolean(r.visa_issued_date))));
 return {company:'mahmuda',page,pageSize:21,total:filtered.length,rows:filtered.slice(page*21,page*21+21),editableSimpleStages:[] as string[],demo:true,staff:base.staff};
}
