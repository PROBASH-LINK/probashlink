import {createDashboardReader} from '@/lib/security/dashboard-reader';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {dhakaDay} from '@/lib/dashboard/overview';
import {appendLeadCountryFilter,isLeadCountryFilter} from '@/lib/leads/inbox';
export async function GET(request:Request){try{
 const read=await createDashboardReader(request),p=new URL(request.url).searchParams;
 const period=p.get('period')||'Today',page=Number(p.get('page')||0),search=(p.get('search')||'').trim(),country=p.get('country')||'All',today=dhakaDay(new Date());
 if(!['Today','Overdue','Upcoming','All'].includes(period)||!Number.isInteger(page)||page<0||page>10000||search.length>120||country.length>100||!isLeadCountryFilter(country))throw new AccessError(400,'INVALID_FILTER');
 const base=new URLSearchParams({next_followup_date:'not.is.null'});
 appendLeadCountryFilter(base,country);
 const filtered=(period:string)=>{const q=new URLSearchParams(base);if(period!=='All')q.set('next_followup_date',`${period==='Today'?'eq':period==='Overdue'?'lt':'gt'}.${today}`);return q;};
 const count=async(period:string)=>{const q=filtered(period);q.set('select','id');q.set('limit','0');const r=await read('leads',q,new Headers({Prefer:'count=exact'}),'HEAD');const n=r.headers.get('content-range')?.split('/')[1];if(!n||!/^\d+$/.test(n))throw Error('COUNT_UNAVAILABLE');return Number(n);};
 const q=filtered(period);q.set('select','id,created_at,name,mobile,city,assigned_to,status,next_followup_date,visit_date,target_country');q.set('order','next_followup_date.asc,id.asc');q.set('limit','50');q.set('offset',String(page*50));
 if(search) {const pattern=JSON.stringify(`%${search.replace(/[\\%_*]/g,'\\$&')}%`);q.append('or',`(name.ilike.${pattern},mobile.ilike.${pattern},city.ilike.${pattern})`);}
 const [r,todayCount,overdue,upcoming,all]=await Promise.all([read('leads',q,new Headers({Prefer:'count=exact'})),count('Today'),count('Overdue'),count('Upcoming'),count('All')]);
 const rows=await r.json() as Array<{id:number}>,total=r.headers.get('content-range')?.split('/')[1];if(!total||!/^\d+$/.test(total))throw Error('COUNT_UNAVAILABLE');
 let logs:Array<{lead_id:number}>=[];
 if(rows.length){const l=await read('lead_call_logs',new URLSearchParams({select:'id,lead_id,duration_seconds,call_status,note,created_at,staff_username',lead_id:`in.(${rows.map(row=>row.id).join(',')})`,order:'created_at.desc',limit:'1000'}));logs=await l.json();}
 return Response.json({rows:rows.map(row=>({...row,latestLog:logs.find(log=>log.lead_id===row.id)||null})),total:Number(total),counts:{today:todayCount,overdue,upcoming,all}},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
