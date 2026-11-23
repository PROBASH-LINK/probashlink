import { staffContext, staffRpcError, invalid } from '@/lib/staff-dashboard/data';
import { staffRequest } from '@/lib/staff-dashboard/data-http';
import { requireStaffAccess } from '@/lib/staff-dashboard/server';
import { privateHeaders } from '@/lib/security/http';
import { accessFailure } from '@/lib/security/access';
export const dynamic='force-dynamic';
export async function GET(request:Request) {
  try {
    if(staffRequest(request).size)return invalid();
    const {client,choices}=await requireStaffAccess();
    const {data,error}=await client.rpc('s15_staff_context');
    if(error)return staffRpcError(error.code,error.message);
    return Response.json(staffContext(data,choices),{headers:privateHeaders});
  } catch(error){return accessFailure(error);}
}
