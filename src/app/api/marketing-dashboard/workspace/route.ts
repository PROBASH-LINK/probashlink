import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {marketingRequest} from '@/lib/marketing-dashboard/data-http';
import {workspaceQuery,requireSection,marketingWorkspace,rpcFailure,sourceSection} from '@/lib/marketing-dashboard/data';
import {requireMarketingAuthority} from '@/lib/marketing-dashboard/server';
import {pageSize} from '@/lib/central-dashboard/data';
export const dynamic='force-dynamic';
export async function GET(request:Request) {
  try{
    const q=workspaceQuery(marketingRequest(request));
    const {client,authority}=await requireMarketingAuthority(q.agency);
    requireSection(q.agency,q.section,authority);
    const channel=q.section==='inbox'||q.section==='campaigns';
    const {data,error}=await client.rpc(channel?'s16_marketing_channel':'s16_marketing_workspace',{p_agency:q.agency,p_section:sourceSection(q.section),
      p_query:q.query,p_status:q.status,p_offset:q.page*pageSize,p_limit:pageSize});
    if(error)return rpcFailure(error);
    return Response.json(marketingWorkspace(data,q,authority),{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
