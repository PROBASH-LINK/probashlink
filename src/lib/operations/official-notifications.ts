import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {normalizePhone} from '@/lib/phone';
import type {JoiningKind} from './joining-templates';

export type NotificationKind='lead_alert'|'followup'|'report'|'receipt'|'workflow'|JoiningKind;
/** Called only by authorized server operations after their record/cron checks.
 * Durable enqueue is not a delivery claim. The existing signed Meta callbacks
 * advance sending → sent → delivered/read or failed in the shared inbox. */
export async function queueOfficialNotification(kind:NotificationKind,phone:string,eventKey:string){
 if(process.env.MESSAGING_ENABLED!=='true')return {queued:false,error:'MESSAGING_DISABLED'} as const;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return {queued:false,error:'NOTIFICATION_SERVER_NOT_CONFIGURED'} as const;
 const normalized=normalizePhone(phone);
 if(!/^[1-9][0-9]{7,14}$/.test(normalized)||phone.includes('@'))return {queued:false,error:'INDIVIDUAL_RECIPIENT_REQUIRED'} as const;
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})}});
 const {data,error}=await client.rpc('app_queue_whatsapp_notification',{p_kind:kind,p_phone:normalized,p_event_key:eventKey});
 if(error||!data?.id)return {queued:false,error:'NOTIFICATION_QUEUE_UNAVAILABLE'} as const;
 return {queued:true,id:String(data.id),state:String(data.state),duplicate:!!data.duplicate} as const;
}
