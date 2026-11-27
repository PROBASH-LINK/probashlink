import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {marketingWritesEnabled} from '@/lib/marketing-dashboard/data-writes';
import {marketingBody} from '@/lib/marketing-dashboard/data-http';
import {updateInput,requireSection,rpcFailure,unavailable} from '@/lib/marketing-dashboard/data';
import {editPermission} from '@/lib/marketing-dashboard/contract';
import {requireMarketingAuthority} from '@/lib/marketing-dashboard/server';
export const dynamic='force-dynamic';
export async function POST(request:Request) {
  try{
    const b=updateInput(await marketingBody(request));
    const {client,authority}=await requireMarketingAuthority(b.agency,editPermission[b.section]);
    requireSection(b.agency,b.section,authority);
    if(!marketingWritesEnabled(b.section))throw new AccessError(403,'MARKETING_WRITES_PAUSED');
    const {data,error}=await client.rpc('s16_marketing_update',{p_agency:b.agency,p_section:b.section,p_id:b.id,p_action:b.action,
      p_value:b.value,p_expected:b.expected,p_confirmed:true});
    if(error)return rpcFailure(error,true);
    if(data?.ok!==true||data.role!=='marketing_staff'||data.agencyId!==b.agency||data.section!==b.section||data.id!==b.id)return unavailable();
    return Response.json({ok:true,role:'marketing_staff',agencyId:b.agency,section:b.section,id:b.id},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
