import {AccessError, accessFailure, requirePermission} from '@/lib/security/access';
import {privateHeaders, readJson} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {requireAiOwner} from '@/lib/ai-center/server';
import {queueRichNotification} from '@/lib/operations/rich-notifications';
import {payoutNotification, payoutRequest, type PayoutReceipt} from '@/lib/finance/commission-payout';

export async function POST(request: Request) {
  let saved: {operationId:string;total:number;count:number}|null = null;
  try {
    if (previewRuntime(process.env)) throw new AccessError(403,'PREVIEW_READ_ONLY');
    const actor = await requirePermission('finance.approve', request);
    let input;
    try { input = payoutRequest(await readJson(request, 65_536)); }
    catch (error) { if (error instanceof AccessError) throw error; throw new AccessError(400,'INVALID_PAYOUT_REQUEST'); }
    const {data, error} = await actor.supabase.rpc('app_record_commission_payout', {
      p_organization_id:actor.organizationId, p_request_id:input.requestId,
      p_mode:input.mode, p_country:input.country, p_items:input.items,
    });
    if (error) {
      // SQL failures roll back this entire command. Transport failures leave the outcome unknown.
      const sqlFailure = typeof error.code === 'string' && /^[0-9A-Z]{5}$/.test(error.code) && !error.code.startsWith('PGRST');
      const safeCode = typeof error.message === 'string' && /^PAYOUT_[A-Z_]+$/.test(error.message) ? error.message : 'PAYOUT_NOT_CONFIRMED';
      return Response.json({success:false, committed:sqlFailure ? false : null, error:safeCode},
        {status:error.code === '42501' ? 403 : sqlFailure ? 409 : 503, headers:privateHeaders});
    }
    const receipt = data as PayoutReceipt;
    if (receipt?.status !== 'saved' || receipt.operationId !== input.requestId || receipt.company !== 'alislah' || !Array.isArray(receipt.groups)) {
      return Response.json({success:false, committed:null, error:'PAYOUT_NOT_CONFIRMED'}, {status:503,headers:privateHeaders});
    }
    saved = {operationId:receipt.operationId,total:receipt.total,count:receipt.count};
    // Keep the existing owner-only global notification permission separate from payout authorization.
    let notificationAllowed = false;
    try { const owner = await requireAiOwner(request); notificationAllowed = !owner.preview; } catch { /* A saved payout remains saved. */ }
    const notifications = [];
    for (const group of receipt.groups) {
      if (!group || receipt.notificationVersion !== 1 || !Array.isArray(group.items)) { notifications.push({state:'not_queued',reason:'NOTIFICATION_SNAPSHOT_UNAVAILABLE'}); continue; }
      if (!notificationAllowed) { notifications.push({staffId:group.staffId,state:'not_queued',reason:'OWNER_NOTIFICATION_REQUIRED'}); continue; }
      if (!group.phone) { notifications.push({staffId:group.staffId,state:'not_queued',reason:'PHONE_NOT_CONFIGURED'}); continue; }
      try {
        const result = await queueRichNotification('workflow', group.phone, group.eventKey, payoutNotification(receipt,group));
        notifications.push({staffId:group.staffId,state:result.queued ? 'queued' : 'not_queued', ...(!result.queued ? {reason:result.error} : {})});
      } catch { notifications.push({staffId:group.staffId,state:'not_queued',reason:'NOTIFICATION_QUEUE_UNAVAILABLE'}); }
    }
    return Response.json({success:true,committed:true,operationId:receipt.operationId,total:receipt.total,count:receipt.count,notifications}, {headers:privateHeaders});
  } catch (error) {
    if (saved) return Response.json({success:true,committed:true,...saved,notifications:[{state:'not_queued',reason:'NOTIFICATION_QUEUE_UNAVAILABLE'}]}, {headers:privateHeaders});
    return accessFailure(error);
  }
}
