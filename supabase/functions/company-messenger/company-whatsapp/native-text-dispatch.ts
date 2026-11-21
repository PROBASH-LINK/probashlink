type DispatchCheck = {
  centralUrl:string; publicKey:string; authorization:string; company:string; conversation:string;
  requestId:string; account:string; peer:string; body:string;
};

// Use the caller's live session. The native claim supplies the account and peer and owns idempotency.
export async function nativeTextMayDispatch(input:DispatchCheck, transport:typeof fetch=fetch):Promise<boolean> {
  if (input.centralUrl!=='https://qxuxaymcsrjpzjserwzd.supabase.co' || !input.publicKey ||
      !/^Bearer [A-Za-z0-9._-]+$/.test(input.authorization) ||
      !['thawabet','srp','mahmuda','ayman'].includes(input.company)) return false;
  try {
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input.body));
    const response=await transport(input.centralUrl+'/rest/v1/rpc/app_my_native_whatsapp_dispatch',{
      method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{apikey:input.publicKey,Authorization:input.authorization,'Content-Type':'application/json'},
      body:JSON.stringify({p_company:input.company,p_conversation:input.conversation,p_request:input.requestId,
        p_account:input.account,p_peer:input.peer,p_body_sha256:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')}),
    });
    return response.ok && await response.json()===true;
  } catch { return false; }
}
