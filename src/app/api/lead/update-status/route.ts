import { requireRecord, accessFailure, AccessError } from '@/lib/security/access';
import { privateHeaders, readJson, recordId, textField } from '@/lib/security/http';
const statuses = new Set(['New','Interested','Follow Up','In Discussion','Talked Successfully','Will Visit Office','Qualified','Converted','Lost','Not Interested','Cancelled','No Answer']);
export async function POST(request: Request) {
  try {
    const input = await readJson(request);
    const id = recordId(input.id);
    const actor = await requireRecord('leads.update','leads',id,request);
    const status = textField(input.status,50);
    if (!statuses.has(status)) throw new AccessError(400,'INVALID_LEAD_STATUS');
    const {error} = await actor.supabase.rpc('app_update_lead_status',{
      p_organization_id:actor.organizationId,p_lead_id:id,p_status:status,
    });
    if(error) throw new AccessError(error.code === '42501' ? 403 : 409,'LEAD_UPDATE_NOT_APPLIED');
    return Response.json({success:true},{headers:privateHeaders});
  } catch(error){ return accessFailure(error); }
}
