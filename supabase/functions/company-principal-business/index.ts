import {primaryBusiness,targets,type Agency} from './handler.ts';
import {destinationRuntimeKey} from '../_shared/agency-gateway.ts';

Deno.serve((request:Request)=>{
  const read=(name:string)=>Deno.env.get(name);
  const url=read('SUPABASE_URL')||'';
  const company=(Object.keys(targets) as Agency[]).find(id=>url==='https://'+targets[id]+'.supabase.co');
  if(!company)return Response.json({error:'UNVERIFIED_DESTINATION'},{status:503});
  return primaryBusiness(request,{url,company,serviceKey:destinationRuntimeKey(read,'secret'),
    centralPublic:read(company.toUpperCase()+'_CENTRAL_PUBLIC_KEY')||'',secret:read('COMPANY_PRINCIPAL_HMAC_KEY')||''});
});
