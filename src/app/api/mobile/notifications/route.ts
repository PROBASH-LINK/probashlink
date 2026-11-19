import {AccessError} from '@/lib/security/access';
import {mobileActor,mobileFailure,mobileHeaders} from '@/lib/mobile/server';
import {notificationQuery,validNotificationSnapshot} from '@/lib/mobile/notifications';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 let args;try{args=notificationQuery(new URL(request.url));}catch{throw new AccessError(400,'INVALID_NOTIFICATION_REQUEST');}
 const {client,user,context}=await mobileActor();
 const {data,error}=await client.rpc('app_mobile_notification_snapshot',args);
 if(error)throw new AccessError(error.code==='42501'?403:503,'NOTIFICATIONS_UNAVAILABLE');
 if(!validNotificationSnapshot(data,user.id,args.p_company,context.companies)||data.targets.length!==args.p_targets.length||data.targets.some((t:Record<string,unknown>,i:number)=>['company','kind','id'].some(k=>t[k]!==args.p_targets[i][k as 'company'|'kind'|'id'])))throw new AccessError(503,'NOTIFICATIONS_UNAVAILABLE');
 return Response.json(data,{headers:mobileHeaders});
}catch(error){return mobileFailure(error);}}
