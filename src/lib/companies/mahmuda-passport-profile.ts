export type MahmudaPassportProfile={id:number;uniqueId:string;name:string;passportNo:string;mobile:string;category:string;rateType:'Normal'|'B2B';date:string;staffName:string;baseAmount:number;paid:number;due:number;status:string;revision:string};
export type MahmudaPassportProfileSnapshot={company:'mahmuda';canEdit:true;profile:MahmudaPassportProfile;categories:{trade:string;type:'Normal'|'B2B'}[]};
export type MahmudaPassportProfileDraft={name:string;passportNo:string;mobile:string;category:string;rateType:'Normal'|'B2B';date:string;reason:string};
export const profileKeys=['id','uniqueId','name','passportNo','mobile','category','rateType','date','staffName','baseAmount','paid','due','status','revision']as const;
export const draftKeys=['name','passportNo','mobile','category','rateType','date','reason']as const;
export const profileRecord=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export const hasOnlyKeys=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).every(k=>keys.includes(k));
export function isPassportProfile(v:unknown):v is MahmudaPassportProfile{
 return profileRecord(v)&&hasOnlyKeys(v,profileKeys)&&Number.isSafeInteger(v.id)&&Number(v.id)>0
  &&['uniqueId','name','passportNo','mobile','category','date','staffName','status'].every(k=>typeof v[k]==='string')
  &&(v.rateType==='Normal'||v.rateType==='B2B')&&['baseAmount','paid','due'].every(k=>typeof v[k]==='number'&&Number.isFinite(v[k])&&Number(v[k])>=0)
  &&typeof v.revision==='string'&&/^[0-9a-f]{32}$/.test(v.revision);
}
export function isPassportProfileSnapshot(v:unknown):v is MahmudaPassportProfileSnapshot{
 return profileRecord(v)&&hasOnlyKeys(v,['company','canEdit','profile','categories'])&&v.company==='mahmuda'&&v.canEdit===true&&isPassportProfile(v.profile)
  &&Array.isArray(v.categories)&&v.categories.every(c=>profileRecord(c)&&hasOnlyKeys(c,['trade','type'])&&typeof c.trade==='string'&&c.trade.length>0&&(c.type==='Normal'||c.type==='B2B'));
}
export class PassportProfileError extends Error{
 constructor(message:string,readonly uncertain=false,readonly refreshRequired=false){super(message);this.name='PassportProfileError';}
}
function errorFor(status:number,value:unknown){
 const code=profileRecord(value)?String(value.error??''):'';
 if(status===401)return new PassportProfileError('আপনার সেশন শেষ হয়েছে। আবার সাইন ইন করুন।');
 if(status===403)return new PassportProfileError('শুধু Master ও মাহমুদার Admin পাসপোর্টের তথ্য সম্পাদনা করতে পারবেন।');
 if(code==='DUPLICATE_PASSPORT')return new PassportProfileError('এই পাসপোর্ট নম্বর মাহমুদার অন্য একটি রেকর্ডে আছে।');
 if(status===404)return new PassportProfileError('এই পাসপোর্টের তথ্য পাওয়া যায়নি। তালিকা রিফ্রেশ করুন।',false,true);
 if(status===409)return new PassportProfileError('পাসপোর্টের তথ্য বা হিসাব পরিবর্তিত হয়েছে। সর্বশেষ তথ্য লোড করে আবার সম্পাদনা করুন।',false,true);
 if(status>=500)return new PassportProfileError('সংরক্ষণের ফল নিশ্চিত করা যায়নি। একই অনুরোধ আবার পাঠান।',true);
 return new PassportProfileError('তথ্য সংরক্ষণ করা যায়নি। পাসপোর্ট নম্বর, যোগাযোগ, ক্যাটাগরি, তারিখ ও সংশোধনের কারণ যাচাই করুন।');
}
export function createPassportProfileClient(fetcher:typeof fetch=fetch,uuid:()=>string=()=>crypto.randomUUID()){
 const pending=new Map<string,string>();
 const endpoint=(id:number)=>`/api/companies/mahmuda/passport-profile?id=${id}`;
 return{
  async read(id:number){
   let response:Response;try{response=await fetcher(endpoint(id),{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(20000)});}catch{throw new PassportProfileError('পাসপোর্টের তথ্য লোড করা যায়নি। আবার চেষ্টা করুন।');}
   const v:unknown=await response.json().catch(()=>null);if(!response.ok)throw errorFor(response.status,v);
   if(!isPassportProfileSnapshot(v)||v.profile.id!==id)throw new PassportProfileError('সঠিক পাসপোর্টের তথ্য যাচাই করা যায়নি।');
   return v;
  },
  async save(id:number,revision:string,profile:MahmudaPassportProfileDraft){
   const body={revision,profile},key=JSON.stringify({id,...body}),requestId=pending.get(key)??uuid();pending.set(key,requestId);
   let response:Response;try{response=await fetcher(endpoint(id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId,...body}),cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(30000)});}catch{throw new PassportProfileError('সংরক্ষণের ফল নিশ্চিত করা যায়নি। একই অনুরোধ আবার পাঠান।',true);}
   const v:unknown=await response.json().catch(()=>null);
   if(!response.ok){const e=errorFor(response.status,v);if(!e.uncertain)pending.delete(key);throw e;}
   if(!profileRecord(v)||!hasOnlyKeys(v,['company','saved','profile'])||v.company!=='mahmuda'||v.saved!==true||!isPassportProfile(v.profile)||v.profile.id!==id)throw new PassportProfileError('সংরক্ষণের উত্তর যাচাই করা যায়নি। একই অনুরোধ আবার পাঠান।',true);
   pending.delete(key);return v.profile;
  },
 };
}
