/** The application signs a company-bound operation, exact request bytes and caller session. */
const encoder = new TextEncoder();
const asHex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('');
async function signatureInput(company:string, project:string, timestamp:string, token:string, body:string) {
  const tokenDigest = asHex(await crypto.subtle.digest('SHA-256', encoder.encode(token)));
  return encoder.encode(['probashlink-company-business-v1',company,project,timestamp,tokenDigest,body].join('\n'));
}
async function signingKey(key:string, operation:KeyUsage) {
  if (!/^[0-9a-f]{64}$/.test(key)) throw Error('PROJECT_DELEGATION_NOT_CONFIGURED');
  return crypto.subtle.importKey('raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,[operation]);
}
export async function signPrincipalRequest(key:string,company:string,project:string,timestamp:string,token:string,body:string) {
  return asHex(await crypto.subtle.sign('HMAC',await signingKey(key,'sign'),await signatureInput(company,project,timestamp,token,body)));
}
export async function verifyPrincipalRequest(key:string,company:string,project:string,timestamp:string,token:string,body:string,signature:string,now=Date.now()) {
  if (!/^\d{13}$/.test(timestamp) || Math.abs(now-Number(timestamp))>30_000 || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g)!,byte=>parseInt(byte,16));
  return crypto.subtle.verify('HMAC',await signingKey(key,'verify'),bytes,await signatureInput(company,project,timestamp,token,body));
}
