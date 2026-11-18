import {handleCompanyOverview} from './handler.ts';
import {companyModules,isCompanyModule} from './modules.ts';
type Config=Parameters<typeof handleCompanyOverview>[1];
const headers={'Content-Type':'application/json','Cache-Control':'private, no-store'};
export async function handleCompanyResources(request:Request,config:Config,transport:typeof fetch=fetch):Promise<Response>{
 const url=new URL(request.url);
 if(!url.searchParams.has('module'))return handleCompanyOverview(request,config,transport);
 const reply=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
 if(request.method!=='GET')return reply({error:'METHOD_NOT_ALLOWED'},405);
 const module=url.searchParams.get('module'),pageText=url.searchParams.get('page')||'1',search=(url.searchParams.get('search')||'').trim();
 if(!isCompanyModule(module)||!/^\d{1,6}$/.test(pageText)||Number(pageText)<1||search.length>80)return reply({error:'INVALID_FILTER'},400);
 // Validate the session and independent Thawabet membership on EVERY request.
 const access=await handleCompanyOverview(request,config,transport);
 if(!access.ok)return access;
 const summary=await access.json();

 const spec=companyModules[module],page=Number(pageText),pageSize=30;
 const query=new URLSearchParams({select:spec.select,order:'id.desc',limit:String(pageSize),offset:String((page-1)*pageSize)});
 if(module==='followups')query.set('next_followup_date','not.is.null');
 if(!['owner','admin'].includes(summary.role)){
  if(!['leads','followups','passports','workflow','staff'].includes(module)||!summary.profile?.username)return reply({error:'COMPANY_ACCESS_DENIED'},403);
  if(module==='workflow'&&summary.role!=='hr')return reply({error:'COMPANY_ACCESS_DENIED'},403);
  // URLSearchParams encodes the complete literal; no caller-supplied staff filter is accepted.
  if(module==='staff')query.set('id',`eq.${summary.profile.id}`);
  else if(module==='leads'||module==='followups')query.set('assigned_to',`eq.${summary.profile.username}`);
  else {
   const quoted=(value:string)=>`"${value.replace(/\\/g,'\\\\').replace(/"/g,'\\"')}"`;
   query.set('staff',`in.(${[summary.profile.username,summary.profile.name].filter(Boolean).map(quoted).join(',')})`);
  }
 }

 if(search){
  if(!spec.search.length)return reply({error:'INVALID_FILTER'},400);
  // Quote literals and escape pattern characters; input cannot become PostgREST syntax.
  const literal=search.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/[%_*]/g,'\\$&');
  query.set('or','('+spec.search.map(column=>`${column}.ilike."%${literal}%"`).join(',')+')');
 }
 try{
  // In a split project the direct table read must also satisfy destination RLS.
  // The legacy schema name stays pinned in either mode.
  const split=config.databaseUrl!==config.centralUrl;
  if(split&&!config.destinationPublicKey)return reply({error:'DATA_UNAVAILABLE'},503);
  const key=split?config.destinationPublicKey!:config.serviceKey;
  const authorization=split?request.headers.get('Authorization')!:`Bearer ${config.serviceKey}`;
  const data=await transport(`${config.databaseUrl}/rest/v1/${spec.table}?${query}`,{headers:{apikey:key,Authorization:authorization,Prefer:'count=exact','Accept-Profile':'thawabet'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!data.ok)return reply({error:'DATA_UNAVAILABLE'},503);
  const values=await data.json(),range=data.headers.get('content-range'),total=range?.match(/\/(\d+)$/)?.[1];
  if(!Array.isArray(values)||values.length>pageSize||total===undefined||!Number.isSafeInteger(Number(total)))return reply({error:'DATA_UNAVAILABLE'},503);
  const fields=spec.select.split(',');
  const rows=values.map(row=>Object.fromEntries(fields.map(field=>[field,['string','number','boolean'].includes(typeof row[field])?row[field]:null])));
  return reply({company:'thawabet',module,total:Number(total),page,pageSize,rows});
 }catch{return reply({error:'SERVICE_UNAVAILABLE'},503);}
}

