import {createDashboardReader} from '@/lib/security/dashboard-reader';
import {accessFailure,AccessError} from '@/lib/security/access';
import {dhakaDay} from '@/lib/dashboard/overview';
import {leadInboxQuery,leadInboxStatuses,isLeadCountryFilter} from '@/lib/leads/inbox';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  const read=await createDashboardReader(request),url=new URL(request.url);
  const mode=url.searchParams.get('view')||'new',page=Number(url.searchParams.get('page')||0);
  if(!['new','today','overdue','visits','unassigned','report','history','inbox'].includes(mode)||!Number.isInteger(page)||page<0||page>10000)throw new AccessError(400,'INVALID_FILTER');
  const today=dhakaDay(new Date());
  if(mode==='inbox'){
   const status=url.searchParams.get('status')||'new',id=url.searchParams.get('id')||undefined;
   const requestedLeadStatus=url.searchParams.get('lead_status')||undefined;
   const leadStatus=leadInboxStatuses.find(value=>value===requestedLeadStatus);
   const search=(url.searchParams.get('search')||'').trim(),country=(url.searchParams.get('country')||'').trim();
   if(status!=='new'&&status!=='all'&&status!=='today'&&status!=='overdue')throw new AccessError(400,'INVALID_FILTER');
   if(requestedLeadStatus&&!leadStatus)throw new AccessError(400,'INVALID_FILTER');
   if((url.searchParams.has('id')&&!id)||(id&&!/^[1-9]\d{0,17}$/.test(id)))throw new AccessError(400,'INVALID_LEAD');
   if(search.length>120||country.length>100||!isLeadCountryFilter(country)||/[\u0000-\u001f\u007f]/.test(search+country))throw new AccessError(400,'INVALID_FILTER');
   const result=await read('leads',leadInboxQuery({page,status,leadStatus,id,search,country,today}),new Headers({Prefer:'count=exact'}));
   const raw=result.headers.get('content-range')?.split('/')[1];if(!raw||!/^\d+$/.test(raw))throw Error('COUNT_UNAVAILABLE');
   const rows=await result.json();
   if(id&&!rows.length)throw new AccessError(403,'RESOURCE_ACCESS_DENIED');
   return Response.json({rows,total:Number(raw),today,view:mode,page:id?0:page},{headers:{'Cache-Control':'private, no-store','Vary':'Cookie, x-organization-id'}});
  }
  if(mode==='history'){
   const id=url.searchParams.get('id');if(!id||!/^\d+$/.test(id))throw new AccessError(400,'INVALID_LEAD');
   const leadResponse=await read('leads',new URLSearchParams({select:'id,name,mobile,assigned_to,status,source,created_at,trade,target_country,country,city,notes,next_followup_date,visit_date',id:`eq.${id}`}));
   const leads=await leadResponse.json();if(!leads.length)throw new AccessError(403,'RESOURCE_ACCESS_DENIED');
   const logs=await read('lead_call_logs',new URLSearchParams({select:'id,lead_id,staff_username,call_status,note,next_followup_date,created_at,duration_seconds',lead_id:`eq.${id}`,order:'created_at.desc',limit:'100'}));
   return Response.json({lead:leads[0],logs:await logs.json()},{headers:{'Cache-Control':'private, no-store'}});
  }
  const filters:Record<string,string>={};
  if(mode==='new')filters.status='eq.New';
  if(mode==='today')Object.assign(filters,{next_followup_date:`eq.${today}`,status:'not.in.(Not Interested,Recycled)'});
  if(mode==='overdue')Object.assign(filters,{next_followup_date:`lt.${today}`,status:'in.(New,Contacted,Interested,Will Visit Office)'});
  if(mode==='visits')filters.visit_date=`eq.${today}`;
  if(mode==='unassigned')filters.or='(assigned_to.is.null,assigned_to.eq."")';
  if(mode==='report')filters.created_at=`gte.${new Date(Date.now()-30*86400000).toISOString()}`;
  const result=await read('leads',new URLSearchParams({...filters,select:'id,name,mobile,assigned_to,status,source,created_at,trade,target_country,country,city,next_followup_date,visit_date',order:mode==='overdue'?'next_followup_date.asc,id.asc':'created_at.desc,id.desc',limit:mode==='report'?'1000':'30',offset:String(page*30)}),new Headers({Prefer:'count=exact'}));
  const raw=result.headers.get('content-range')?.split('/')[1];if(!raw||!/^\d+$/.test(raw))throw Error('COUNT_UNAVAILABLE');
  let calls:unknown[]=[];let callsTotal=0;
  if(mode==='report'){
   const logs=await read('lead_call_logs',new URLSearchParams({select:'id,lead_id,staff_username,call_status,created_at',created_at:`gte.${today}T00:00:00+06:00`,order:'created_at.desc',limit:'1000'}),new Headers({Prefer:'count=exact'}));
   const total=logs.headers.get('content-range')?.split('/')[1];if(!total||!/^\d+$/.test(total))throw Error('COUNT_UNAVAILABLE');
   calls=await logs.json();callsTotal=Number(total);
  }
  return Response.json({rows:await result.json(),total:Number(raw),calls,callsTotal,today,view:mode,page},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return accessFailure(e);}
}
