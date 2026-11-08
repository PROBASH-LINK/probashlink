import {attachmentType} from './composer-tools';

export type AttachmentAttempt = {
  requestId: string; to: string; conversationId: string; file: File;
  caption: string; mediaId?: string;
  outcome?: 'unknown'|'retryable'|'confirmed';
  submittedBody?: string;
};
export class AttachmentDeliveryError extends Error {
  constructor(public code: string) { super(code); }
}
type Ports = {fetcher: typeof fetch; progress?: (stage: 'uploading'|'sending') => void};

/** Keep this attempt and its exact submitted payload after an uncertain result.
 * Checking again uses the same ledger entry. Only an explicit pre-send rate-limit
 * rejection permits a fresh request on the caller's next deliberate retry. */
export async function deliverAttachment(attempt: AttachmentAttempt, {fetcher, progress}: Ports) {
  const type = attachmentType(attempt.file);
  if(attempt.to.startsWith('fb:')&&attempt.caption.trim())throw new AttachmentDeliveryError('MESSENGER_CAPTION_UNSUPPORTED');
  const capability = await fetcher(`/api/live-chat/capabilities?conversation=${encodeURIComponent(attempt.conversationId)}`, {cache: 'no-store', signal: AbortSignal.timeout(15000)});
  if (!capability.ok) throw new AttachmentDeliveryError(capability.status===401?'SIGN_IN_REQUIRED':'NOT_AUTHORIZED');
  if ((await capability.json()).composerMediaEnabled!==true) throw new AttachmentDeliveryError('MEDIA_RELEASE_REQUIRED');
  if (!attempt.mediaId) {
    progress?.('uploading');
    const upload = await fetcher(`/api/whatsapp-official/media?conversation_id=${encodeURIComponent(attempt.conversationId)}`, {
      method: 'POST', headers: {'Content-Type': attempt.file.type}, body: attempt.file, signal: AbortSignal.timeout(30000),
    });
    const data = await upload.json();
    if (!upload.ok || !data.ok || typeof data.media_id!=='string' || !/^\d{5,40}$/.test(data.media_id)) {
      throw new AttachmentDeliveryError(data.code||data.error||'MEDIA_UPLOAD_FAILED');
    }
    attempt.mediaId=data.media_id;
  }
  if(attempt.outcome==='retryable'){
    attempt.requestId=crypto.randomUUID();
    attempt.submittedBody=undefined;
  }
  attempt.submittedBody??=JSON.stringify({source:'manual',request_id:attempt.requestId,input:{
    to:attempt.to,conversation_id:attempt.conversationId,type,media_id:attempt.mediaId,
    ...(type==='document'?{filename:attempt.file.name}:{}),
    ...(type==='audio'&&attempt.file.type==='audio/ogg'?{voice:true}:{}),
    ...(type!=='audio'&&attempt.caption.trim()?{caption:attempt.caption.trim()}:{}),
    reason:'Authorized operator selected an attachment in Live Chat',
  }});
  attempt.outcome='unknown';
  progress?.('sending');
  let response: Response;
  try {
    response=await fetcher('/api/whatsapp-official/agent', {
      method:'POST', headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(55000),
      body:attempt.submittedBody,
    });
  } catch { throw new AttachmentDeliveryError('SEND_OUTCOME_UNKNOWN'); }
  let data;
  try { data=await response.json(); } catch { throw new AttachmentDeliveryError('SEND_OUTCOME_UNKNOWN'); }
  if (!data || typeof data!=='object') throw new AttachmentDeliveryError('SEND_OUTCOME_UNKNOWN');
  if (!response.ok || data.ok!==true) {
    // This code is emitted by ledger preparation, before the Meta send stage.
    // Template failures and generic provider/transport errors stay on the same ID.
    if(data.ok===false&&data.code==='RATE_LIMITED'&&data.status==='failed')attempt.outcome='retryable';
    throw new AttachmentDeliveryError(typeof data.code==='string'?data.code:typeof data.error==='string'?data.error:'SEND_OUTCOME_UNKNOWN');
  }
  if(!['accepted','sent','delivered','read'].includes(data.status))throw new AttachmentDeliveryError('SEND_OUTCOME_UNKNOWN');
  attempt.outcome='confirmed';
  // Only actual provider-backed receipts justify delivered/read labels.
  return {status: data.status==='read'?'read':data.status==='delivered'?'delivered':'accepted'} as const;
}
