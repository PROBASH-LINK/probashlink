import {workspace} from '@/lib/live-chat/server';
import {authConfiguration} from '@/lib/security/auth-config';
import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {createDashboardReader} from '@/lib/security/dashboard-reader';
import {emptyWork} from '@/lib/live-chat/workspace';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export async function GET(request:Request){
 try{
  const id=new URL(request.url).searchParams.get('id')||'';if(!uuid.test(id))throw new AccessError(400,'INVALID_CONVERSATION');
  const config=await authConfiguration();
  if(process.env.CHAT_CRM_ENABLED==='true'&&!config.preview)return Response.json(await workspace(request,'customer',{id}),{headers:privateHeaders});
  const list=await workspace(request,'list',{paged:true,id,limit:1});
  const conv=list.selected?.id===id?list.selected:list.rows.find((c:{id:string})=>c.id===id);if(!conv)throw new AccessError(403,'RESOURCE_ACCESS_DENIED');
  let lead=null;
  const read=await createDashboardReader(request);
  if(conv.lead_id){
   const res=await read('leads',new URLSearchParams({id:`eq.${conv.lead_id}`,select:'id,name,mobile,source,assigned_to,status,target_country,trade,city,notes,next_followup_date,created_at',limit:'1'}));
   lead=(await res.json())[0]||null;
  }
  let previousLeads=[];
  const phone=String(lead?.mobile||conv.phone_number).replace(/\D/g,'');
  if(!/^(fb|web):/.test(conv.phone_number)&&/^[1-9][0-9]{7,14}$/.test(phone)){
   const variants=[phone,...(phone.startsWith('8801')?[phone.slice(2),phone.slice(3)]:[])];
   const result=await read('leads',new URLSearchParams({mobile:`in.(${variants.join(',')})`,select:'id,name,mobile,assigned_to,status,source,created_at',order:'created_at.desc',limit:'5'}));
   previousLeads=await result.json();
  }
  return Response.json({work:emptyWork,lead,previousLeads,events:[],preview:config.preview,enabled:false},{headers:privateHeaders});
 }catch(e){return accessFailure(e);}
}
export async function POST(request:Request){
 try{
  await requirePermission('portal.management',request);
  const config=await authConfiguration();
  // Local UI drafts never mutate the live database or send notifications.
  if(config.preview||process.env.CHAT_CRM_ENABLED!=='true')throw new AccessError(409,'CRM_PREVIEW_ONLY');
  const body=await readJson(request,12000);
  if(!['customer_save','customer_note','customer_lead'].includes(String(body.action))||!body.data||typeof body.data!=='object'||Array.isArray(body.data))throw new AccessError(400,'INVALID_ACTION');
  const data=body.data as Record<string,unknown>;
  if(!uuid.test(String(data.id))||!uuid.test(String(data.request_id)))throw new AccessError(400,'INVALID_ACTION');
  return Response.json(await workspace(request,String(body.action),data),{headers:privateHeaders});
 }catch(e){return accessFailure(e);}
}
