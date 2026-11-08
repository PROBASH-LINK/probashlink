export type MahmudaWorkCategory={id:number;trade:string;rate:string;type:'Normal'|'B2B';destination:'Saudi Arabia';revision:string};
export type MahmudaCategorySnapshot={company:'mahmuda';canEdit:true;saudiBaseAmount:number;categories:MahmudaWorkCategory[]};
export type MahmudaCategoryDraft={action:'create'|'update';category:{id?:number;revision?:string;trade:string;rate:string;type:'Normal'|'B2B';destination:'Saudi Arabia'}};
type Fetcher=typeof fetch;
const endpoint='/api/companies/mahmuda/work-categories';
const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
function category(value:unknown):value is MahmudaWorkCategory{
 return record(value)&&Number.isSafeInteger(value.id)&&Number(value.id)>0&&typeof value.trade==='string'&&value.trade.trim().length>0&&value.trade.length<=160&&typeof value.rate==='string'&&/^\d+(\.\d{1,2})?$/.test(value.rate)&&Number(value.rate)>0&&(value.type==='Normal'||value.type==='B2B')&&value.destination==='Saudi Arabia'&&typeof value.revision==='string'&&value.revision.length>0&&value.revision.length<=160;
}
export function parseMahmudaCategorySnapshot(value:unknown):MahmudaCategorySnapshot{
 if(!record(value)||value.company!=='mahmuda'||value.canEdit!==true||typeof value.saudiBaseAmount!=='number'||!Number.isFinite(value.saudiBaseAmount)||value.saudiBaseAmount<=0||!Array.isArray(value.categories)||!value.categories.every(category)||new Set(value.categories.map(row=>row.id)).size!==value.categories.length)throw new WorkCategoryRequestError('সঠিক কোম্পানির ক্যাটাগরি যাচাই করা যায়নি। আবার লোড করুন।');
 return value as MahmudaCategorySnapshot;
}
export class WorkCategoryRequestError extends Error{
 constructor(message:string,readonly uncertain=false,readonly refreshRequired=false){super(message);this.name='WorkCategoryRequestError';}
}
function failure(status:number,value:unknown):WorkCategoryRequestError{
 const code=record(value)?String(value.code??value.error??''):'';
 if(status===401)return new WorkCategoryRequestError('আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।');
 if(status===403)return new WorkCategoryRequestError('শুধু Master ও মাহমুদার Company Admin এই ক্যাটাগরি পরিবর্তন করতে পারবেন।');
 if(/DUPLICATE|CATEGORY_EXISTS/.test(code))return new WorkCategoryRequestError('এই নাম ও ধরনের ক্যাটাগরি ইতিমধ্যে আছে। অন্য নাম দিন।');
 if(status===409||/STALE|REVISION|POLICY_CHANGED|RATE_POLICY/.test(code))return new WorkCategoryRequestError('ক্যাটাগরি বা অনুমোদিত প্যাকেজ রেট পরিবর্তিত হয়েছে। সর্বশেষ তথ্য লোড করে আবার সম্পাদনা করুন।',false,true);
 if(status>=500)return new WorkCategoryRequestError('সংরক্ষণের ফল নিশ্চিত করা যায়নি। একই অনুরোধ আবার পাঠান; নতুন অনুরোধ তৈরি হবে না।',true);
 return new WorkCategoryRequestError('ক্যাটাগরি সংরক্ষণ করা যায়নি। নাম ও ধরন যাচাই করে আবার চেষ্টা করুন।');
}
/** Keeps an uncertain mutation identity until the same operation has a definite result. */
export function createMahmudaCategoryClient(fetcher:Fetcher=fetch,requestId:()=>string=()=>crypto.randomUUID()){
 const pending=new Map<string,string>();
 async function request(init?:RequestInit){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{return await fetcher(endpoint,{...init,signal:controller.signal,cache:'no-store',credentials:'same-origin'});}finally{clearTimeout(timer);}
 }
 return {
  async load():Promise<MahmudaCategorySnapshot>{
   let response:Response;
   try{response=await request();}catch{throw new WorkCategoryRequestError('ক্যাটাগরি লোড করা যায়নি। সংযোগ যাচাই করে আবার চেষ্টা করুন।');}
   const value:unknown=await response.json().catch(()=>null);
   if(!response.ok)throw failure(response.status,value);
   return parseMahmudaCategorySnapshot(value);
  },
  async save(draft:MahmudaCategoryDraft):Promise<MahmudaWorkCategory>{
   const key=JSON.stringify(draft),id=pending.get(key)??requestId();pending.set(key,id);
   let response:Response;
   try{response=await request({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:id,...draft})});}catch{throw new WorkCategoryRequestError('সংরক্ষণের ফল নিশ্চিত করা যায়নি। একই অনুরোধ আবার পাঠান; নতুন অনুরোধ তৈরি হবে না।',true);}
   const value:unknown=await response.json().catch(()=>null);
   if(!response.ok){const error=failure(response.status,value);if(!error.uncertain)pending.delete(key);throw error;}
   if(!record(value)||value.company!=='mahmuda'||value.saved!==true||!category(value.category))throw new WorkCategoryRequestError('সংরক্ষণের উত্তর যাচাই করা যায়নি। একই অনুরোধ আবার পাঠিয়ে ফল নিশ্চিত করুন।',true);
   pending.delete(key);return value.category;
  },
 };
}
