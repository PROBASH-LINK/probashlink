import { privateHeaders } from '@/lib/security/http';
import { accessFailure } from '@/lib/security/access';
import { pageSize } from '@/lib/central-dashboard/data';
import { paging, queryKeys, staffRpcError, staffScope } from '@/lib/staff-dashboard/data';
import { receiptActor, receiptOptions } from '@/lib/staff-dashboard/data-finance';
import { staffRequest } from '@/lib/staff-dashboard/data-http';
export const dynamic='force-dynamic';
export async function GET(request:Request) {
  try {
    const p=staffRequest(request);queryKeys(p,['role','agency','page','q']);
    const {role,agency}=staffScope(p.get('role'),p.get('agency')),criteria=paging(p);
    const {actor,available}=await receiptActor(request,role,agency);
    let raw:unknown={role,agencyId:agency,available:false,hasMore:false,passports:[],accounts:[]};
    if(available) {
      const {data,error}=await actor.client.rpc('s15_staff_receipt_options',{p_role:role,p_agency:agency,p_query:criteria.query,p_offset:criteria.page*pageSize,p_limit:pageSize});
      if(error)return staffRpcError(error.code,error.message);raw=data;
    }
    return Response.json(receiptOptions(raw,agency,actor.authority.userId),{headers:privateHeaders});
  } catch(error){return accessFailure(error);}
}
