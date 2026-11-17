import 'server-only';
import {isUuid} from '@/lib/security/policy';

const errors=new Set([
 'INVALID_NOTICE','NOTICE_CONTEXT_FAILED','INVALID_NOTICE_CONTEXT',
 'NOTICE_MEDIA_MISSING','NOTICE_MEDIA_SCOPE','NOTICE_FILE_UNAVAILABLE',
 'NOTICE_FILE_CHANGED','NOTICE_CONTEXT_CHANGED','NOTICE_MEDIA_UPLOAD_FAILED',
 'NOTICE_MEDIA_UNCONFIRMED','NOTICE_MEDIA_FORMAT','NOTICE_MEDIA_TOO_LARGE',
 'ACCOUNT_KEY_NOT_CONFIGURED','ACCOUNT_CAPABILITY_INVALID','ACCOUNT_LINK_NOT_ENABLED',
 'ACCOUNT_LINK_ISSUE_FAILED','ACCOUNT_LINK_BINDING_INVALID',
]);
const states=new Set(['calling_setup_required','template_unverified','setup_required','media_format_required','deferred','pending_reconciliation','uncertain']);
type Result={state:string;results?:readonly {state:string}[]};

/** Server logs contain only a queue locator and allowlisted reasons, never payloads or errors. */
export function takamolNoticeDiagnostic(noticeId:unknown,result?:Result,error?:unknown){
 const reasons=error!==undefined
  ? [error instanceof Error&&errors.has(error.message)?error.message:'NOTICE_PROCESSING_FAILED']
  : [result?.state,...(result?.results??[]).map(item=>item.state)].filter((state):state is string=>typeof state==='string'&&states.has(state));
 if(!reasons.length)return null;
 return {event:'takamol_notice_blocked',noticeId:isUuid(noticeId)?noticeId:null,reasons:[...new Set(reasons)]};
}
