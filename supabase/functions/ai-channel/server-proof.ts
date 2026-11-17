/** Verify an existing server credential against this project's service-only RPC.
 * Supabase secret API keys and the Edge runtime's legacy service JWT may differ.
 * No credential is returned, logged, sent to another host, or accepted by decoding claims.
 */
export async function serverAuthorized(request:Request,projectUrl:string,legacyService:string,company:'alislah'|'thawabet'|'srp',transport:typeof fetch=fetch):Promise<boolean>{
 const header=request.headers.get('authorization')||'';const apiKey=request.headers.get('apikey')||'';if(!header.startsWith('Bearer ')&&!apiKey)return false;const token=apiKey||header.slice(7);if(token.length<30||token.length>4096){console.warn('CUSTOMER_CHAT_SERVER_AUTH',{company,category:'INVALID_LENGTH'});return false;}
 const bytes=async(value:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
 const [a,b]=await Promise.all([bytes(token),bytes(legacyService)]);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];if(legacyService.length>=30&&diff===0)return true;
 if(!/^(?:sb_secret_|eyJ)/.test(token)){console.warn('CUSTOMER_CHAT_SERVER_AUTH',{company,category:'INVALID_FORMAT'});return false;}
 try{
  const response=await transport(`${projectUrl}/rest/v1/rpc/app_customer_chat_handover`,{method:'POST',headers:{apikey:apiKey||legacyService,...(!token.startsWith('sb_secret_')?{Authorization:`Bearer ${header.startsWith('Bearer ')?header.slice(7):token}`}:{ }),'Content-Type':'application/json'},body:JSON.stringify({p_company:company,p_job:'00000000-0000-0000-0000-000000000000',p_claim:'00000000-0000-0000-0000-000000000000'}),redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!response.ok){console.warn('CUSTOMER_CHAT_SERVER_AUTH',{company,category:'PROOF_REJECTED',http_status:response.status});return false;}const data=await response.json();return data?.active===false||data?.reply===null;
 }catch{return false;}
}

