import { cronFailure } from '@/lib/security/cron';
import { notificationServiceClient } from '@/lib/operations/meta-login';
export const dynamic = 'force-dynamic';
export async function GET(request:Request){
 const denied=cronFailure(request);if(denied)return denied;
 try {
  const {data,error}=await notificationServiceClient().rpc('app_operations_tick');
  if(error)throw error;
  return Response.json(data,{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'AUTOMATION_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
