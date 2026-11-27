import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {marketingWritesEnabled} from '@/lib/marketing-dashboard/data-writes';
import {marketingRequest} from '@/lib/marketing-dashboard/data-http';
import {queryKeys,recordScope,requireSection,marketingDetail,rpcFailure} from '@/lib/marketing-dashboard/data';
import {requireMarketingAuthority} from '@/lib/marketing-dashboard/server';
export const dynamic='force-dynamic';
export async function GET(request:Request) {
  try{
    const p=marketingRequest(request);queryKeys(p,['agency','section','id']);
    const q=recordScope(p.get('agency'),p.get('section'),p.get('id'));
    const {client,authority}=await requireMarketingAuthority(q.agency);
    requireSection(q.agency,q.section,authority);
    const {data,error}=await client.rpc('s16_marketing_detail',{p_agency:q.agency,p_section:q.section,p_id:q.id});
    if(error)return rpcFailure(error);
    return Response.json(marketingDetail(data,q,authority,marketingWritesEnabled(q.section)),{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
