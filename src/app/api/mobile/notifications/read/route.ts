import {AccessError} from '@/lib/security/access';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {mobileActor,mobileFailure,mobileHeaders} from '@/lib/mobile/server';
import {notificationRead} from '@/lib/mobile/notifications';
export async function POST(request:Request){try{
 if(previewRuntime(process.env))throw new AccessError(403,'PREVIEW_READ_ONLY');
 if(!workspaceSameOrigin(request,process.env.APP_ORIGIN))throw new AccessError(403,'INVALID_ORIGIN');
 let args;try{const text=await request.text();if(text.length>1000)throw Error();args=notificationRead(JSON.parse(text));}catch{throw new AccessError(400,'INVALID_NOTIFICATION_READ');}
 const {client,user}=await mobileActor();if(args.expectedUserId!==user.id)throw new AccessError(409,'NOTIFICATION_ACCOUNT_CHANGED');
 const rpcArgs={p_company:args.p_company,p_kind:args.p_kind,p_id:args.p_id,p_through:args.p_through};
 const {data,error}=await client.rpc('app_mobile_notification_read',rpcArgs);
 if(error||data?.read!==true)throw new AccessError(error?.code==='42501'?403:error?.code==='22023'?400:503,'NOTIFICATION_READ_UNAVAILABLE');
 return Response.json({read:true},{headers:mobileHeaders});
}catch(error){return mobileFailure(error);}}
