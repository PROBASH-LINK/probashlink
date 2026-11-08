import { POST as saveFollowup } from '@/app/api/follow-ups/route';
import { requireAiOwner } from '@/lib/ai-center/server';
import { enterPlayground } from '@/lib/ai-center/playground';
import { commandPhone, commandSendResult, CommandActionError, parseCommandAction } from '@/lib/ai-center/command-action';
import { createOwnerReader } from '@/lib/security/preview-reader';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders, readJson } from '@/lib/security/http';
import { isUuid } from '@/lib/security/policy';
import { credentials } from '@/lib/ai-center/credentials';
import { verifyCommandApproval } from '@/lib/ai-center/command-approval';
import { isUnsafePublicText } from '@/lib/ai-center/public-agent-policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  let release: (() => void) | undefined;
  try {
    const context = await requireAiOwner(request);
    const input = await readJson(request, 12_000);
    if (Object.keys(input).some(k => !['action','requestId','approvalToken'].includes(k)) || !isUuid(input.requestId) || typeof input.approvalToken !== 'string' || input.approvalToken.length > 1500) throw new AccessError(400, 'INVALID_COMMAND_ACTION');
    const action = parseCommandAction(input.action);
    release = enterPlayground(context.userId);
    const secrets = await credentials(context);
    verifyCommandApproval(input.approvalToken, input.requestId, action, context.userId, secrets.gemini_api_key);
    if (action.kind === 'whatsapp' && isUnsafePublicText(action.text)) throw new AccessError(400, 'INVALID_COMMAND_ACTION');
    const read = await createOwnerReader(request);
    if (action.kind === 'followup') {
      const response = await read('leads', new URLSearchParams({ select:'id,name,assigned_to,next_followup_date', id:`eq.${action.leadId}`, limit:'1' }));
      const rows = await response.json();
      const current = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
      if (!current || (current.name || '') !== action.leadName || (current.assigned_to || '') !== action.assignedTo) throw new AccessError(409, 'COMMAND_RECORD_CHANGED');
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
      const daysAhead = (Date.parse(`${action.nextDate}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000;
      if (daysAhead < 0 || daysAhead > 366) throw new AccessError(400, 'INVALID_FOLLOWUP_DATE');
      // Replaying the same desired state cannot write again, and never claims
      // that this request caused a change already made by someone else.
      if (current.next_followup_date === action.nextDate) return Response.json({ success:true, status:'unchanged', message:'এই follow-up তারিখ ইতোমধ্যে সংরক্ষিত আছে। নতুন পরিবর্তন করা হয়নি।', reference:String(action.leadId) }, { headers:privateHeaders });
      if (current.next_followup_date !== action.currentDate) throw new AccessError(409, 'COMMAND_RECORD_CHANGED');
      const headers = new Headers(request.headers);
      headers.set('Content-Type', 'application/json'); headers.delete('content-length');
      const saved = await saveFollowup(new Request(new URL('/api/follow-ups', request.url), { method:'POST', headers,
        body:JSON.stringify({ action:'edit', lead_id:action.leadId, expected_date:action.currentDate, next_followup_date:action.nextDate, call_status:'', note:'', log_id:null }) }));
      const result = await saved.json();
      if (!saved.ok || !result.success) throw new AccessError(saved.status >= 400 ? saved.status : 409, result.error === 'FOLLOWUP_CHANGED' ? 'COMMAND_RECORD_CHANGED' : 'COMMAND_NOT_SAVED');
      return Response.json({ success:true, status:'saved', message:`Lead #${action.leadId}-এর follow-up তারিখ ${action.nextDate} সংরক্ষিত হয়েছে।`, reference:String(action.leadId) }, { headers:privateHeaders });
    }
    if (action.kind === 'chat_fallback') {
      const response = await read('whatsapp_conversations', new URLSearchParams({ select:'id,contact_name,lead_id,assigned_staff,ai_fallback_paused', id:`eq.${action.conversationId}`, limit:'1' }));
      const rows = await response.json();
      const current = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
      if (!current || current.lead_id !== action.leadId || current.assigned_staff !== action.assignedTo || (current.contact_name || 'Customer') !== action.contactName || typeof current.ai_fallback_paused !== 'boolean') throw new AccessError(409, 'COMMAND_RECORD_CHANGED');
      const result = await context.fallbackPause(action.conversationId, action.currentPaused, action.nextPaused, input.requestId);
      if (!result || result.success !== true || !['updated','unchanged'].includes(result.status) || result.paused !== action.nextPaused || result.conversation_id !== action.conversationId) throw new AccessError(409, 'COMMAND_RECORD_CHANGED');
      return Response.json({ success:true, status:result.replayed === true ? 'unchanged' : result.status,
        message:result.replayed === true ? 'এই অনুমোদনের আগের ফল পাওয়া গেছে; আবার পরিবর্তন করা হয়নি। বর্তমান AI fallback অবস্থা নতুন রিপোর্টে যাচাই করুন।' : result.status === 'unchanged' ? 'এই কথোপকথনের AI fallback ইতোমধ্যে ওই অবস্থায় আছে। নতুন পরিবর্তন হয়নি।' : action.nextPaused ? 'এই কথোপকথনে ৩০ মিনিটের AI fallback বন্ধ হয়েছে। দায়িত্বপ্রাপ্ত স্টাফ অপরিবর্তিত।' : 'পরবর্তী নতুন customer message-এর জন্য ৩০ মিনিটের AI fallback চালু হয়েছে। দায়িত্বপ্রাপ্ত স্টাফ অপরিবর্তিত।',
        reference:action.conversationId }, { headers:privateHeaders });
    }
    const response = await read('whatsapp_conversations', new URLSearchParams({ select:'id,phone_number', id:`eq.${action.conversationId}`, limit:'1' }));
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length !== 1 || commandPhone(rows[0].phone_number) !== action.to) throw new AccessError(409, 'COMMAND_RECORD_CHANGED');
    // Reuse the existing official-only pipeline: window, account binding,
    // idempotency, audit, rate limit and Meta delivery checks remain there.
    const result = await context.channel('send-whatsapp-message', { request_id:input.requestId, input:{ to:action.to, conversation_id:action.conversationId, type:'text', text:action.text, reason:action.reason } });
    return Response.json(commandSendResult(result), { headers:privateHeaders });
  } catch (error) {
    return accessFailure(error instanceof CommandActionError ? new AccessError(400, error.message) : error);
  } finally { release?.(); }
}
