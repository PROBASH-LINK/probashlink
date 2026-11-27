import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {marketingContext,rpcFailure,queryKeys} from '@/lib/marketing-dashboard/data';
import {marketingRequest} from '@/lib/marketing-dashboard/data-http';
import {requireMarketingAccess} from '@/lib/marketing-dashboard/server';
export const dynamic='force-dynamic';
export async function GET(request:Request) {
  try{
    queryKeys(marketingRequest(request),[]);
    const {choices,client}=await requireMarketingAccess();
    const {data,error}=await client.rpc('s16_marketing_context');
    if(error)return rpcFailure(error);
    return Response.json(marketingContext(data,choices),{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
