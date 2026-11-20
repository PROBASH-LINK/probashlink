/** Only an explicit rejection before sending permits a different request body.
 * Transport errors, generic server failures and malformed responses can follow
 * provider acceptance, so they must retain the original request identity. */
const definiteRejections=new Set([
 'PREVIEW_READ_ONLY','WRITES_NOT_ENABLED','RESPONSE_WINDOW_CLOSED',
 'TEMPLATE_REQUIRED','NOT_AUTHORIZED','SIGN_IN_REQUIRED','SESSION_EXPIRED',
 'RATE_LIMITED','INVALID_MESSAGE','INVALID_REQUEST','PERMISSION_DENIED','CHANNEL_NOT_READY','NATIVE_REPLY_UNAVAILABLE',
]);
export function isDefiniteSendRejection(code:unknown){return typeof code==='string'&&definiteRejections.has(code);}
export function textSendOutcome(ok:boolean,value:unknown,previousUncertain=false):'success'|'failed'|'needs_review'{
 const data=value as {success?:unknown;error?:unknown}|null;
 if(ok&&data?.success===true)return 'success';
 // A status check can be rejected before the old ledger entry is read. That
 // denial says nothing about whether the earlier request reached the provider.
 if(previousUncertain)return 'needs_review';
 return data?.error==='MESSAGE_DELIVERY_FAILED'||isDefiniteSendRejection(data?.error)?'failed':'needs_review';
}
