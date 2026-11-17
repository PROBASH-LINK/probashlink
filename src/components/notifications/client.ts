import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
export type NotificationCounts={leads:number;messages:number;notices:number;total:number};
export type Notice={id:string;title:string;message:string;createdAt:string;unread:boolean};
export type NotificationSnapshot={userId:string;company:CompanyId|null;companies:CompanyId[];counts:NotificationCounts;generatedAt:string;revision:string;complete:true;messageConversations?:number;notices?:Notice[];hasMore?:boolean};
export type NotificationRequest={company?:CompanyId;view?:'notices';notice?:string;page?:number};
const timestamp=(value:unknown):value is string=>typeof value==='string'&&Number.isFinite(Date.parse(value));
export const validNotificationId=(value:unknown):value is string=>typeof value==='string'&&/^[1-9]\d{0,15}$/.test(value)&&Number.isSafeInteger(Number(value));
/** Reject incomplete or mismatched snapshots instead of displaying an apparent zero. */
export function verifyNotificationSnapshot(value:unknown,request:NotificationRequest):NotificationSnapshot{
 const v=value as NotificationSnapshot|null;
 if(!v||v.complete!==true||typeof v.userId!=='string'||!v.userId||v.company!==(request.company??null)||
  !Array.isArray(v.companies)||v.companies.some(company=>!isCompanyId(company))||new Set(v.companies).size!==v.companies.length||request.company&&!v.companies.includes(request.company)||
  !timestamp(v.generatedAt)||typeof v.revision!=='string'||!v.revision||!v.counts||
  ['leads','messages','notices','total'].some(key=>!Number.isSafeInteger(v.counts[key as keyof NotificationCounts])||v.counts[key as keyof NotificationCounts]<0)||
  v.counts.total!==v.counts.leads+v.counts.messages+v.counts.notices)throw Error('NOTIFICATIONS_UNAVAILABLE');
 if(request.view==='notices'&&(!Array.isArray(v.notices)||typeof v.hasMore!=='boolean'||v.notices.some(notice=>!validNotificationId(notice.id)||typeof notice.title!=='string'||typeof notice.message!=='string'||!timestamp(notice.createdAt)||typeof notice.unread!=='boolean'||request.notice&&notice.id!==request.notice)))throw Error('NOTIFICATIONS_UNAVAILABLE');
 return v;
}
export async function readNotifications(request:NotificationRequest,signal?:AbortSignal){
 const params=new URLSearchParams();
 if(request.company)params.set('company',request.company);
 if(request.view)params.set('view',request.view);
 if(request.notice)params.set('notice',request.notice);
 if(!request.notice&&request.page!==undefined)params.set('page',String(request.page));
 const response=await fetch(`/api/mobile/notifications?${params}`,{cache:'no-store',signal});
 if(!response.ok)throw Error(response.status===401?'SIGN_IN_REQUIRED':response.status===403?'NOTIFICATIONS_DENIED':'NOTIFICATIONS_UNAVAILABLE');
 const snapshot=verifyNotificationSnapshot(await response.json(),request);
 const conversations=snapshot.messageConversations;
 if(typeof conversations!=='number'||!Number.isSafeInteger(conversations)||conversations<0||conversations>snapshot.counts.messages)throw Error('NOTIFICATIONS_UNAVAILABLE');
 return {...snapshot,counts:{...snapshot.counts,messages:conversations,total:snapshot.counts.leads+conversations+snapshot.counts.notices}};
}
export async function markNotificationRead(company:CompanyId,kind:'lead'|'notice',id:string,through:string,expectedUserId:string){
 if(!validNotificationId(id)||!timestamp(through))throw Error('INVALID_NOTIFICATION');
 const response=await fetch('/api/mobile/notifications/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({company,kind,id,through,expectedUserId})});
 if(!response.ok||(await response.json()).read!==true)throw Error('READ_SYNC_FAILED');
}
