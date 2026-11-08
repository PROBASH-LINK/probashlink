import {medicalInboxDocument} from '@/lib/medical-payments/inbox-document';
import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {readBody} from '@/lib/security/http';
import {mediaRange} from '@/lib/live-chat/media-range';

export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  try{
    const {id}=await params;if(!/^[a-f0-9-]{36}$/i.test(id))throw new AccessError(400,'INVALID_MEDIA');
    const context=await requirePermission('portal.management',request),config=await authConfiguration();
    const {data:{session}}=await context.supabase.auth.getSession();
    if(!session||session.user.id!==context.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
    const medical=await medicalInboxDocument(request,id,context.supabase);if(medical)return medical;
    // Edge performs a caller-JWT RLS read before resolving server-only Meta media.
    const upstream=await fetch(`${config.url}/functions/v1/ai-channel/chat-media?id=${id}`,{headers:{apikey:config.key,Authorization:`Bearer ${session.access_token}`},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000)});
    if(!upstream.ok)throw new AccessError(upstream.status===403||upstream.status===404?404:502,'MEDIA_UNAVAILABLE');
    const mime=upstream.headers.get('content-type')||'';
    if(!/^(image\/(jpeg|png|webp)|audio\/(ogg|mpeg|mp4|aac|amr)|video\/(mp4|3gpp)|application\/(pdf|msword|vnd\.[a-zA-Z0-9.-]+))$/.test(mime))throw new AccessError(502,'MEDIA_UNAVAILABLE');
    const bytes=await readBody(new Request(request.url,{method:'POST',body:upstream.body,duplex:'half'} as RequestInit),25_000_000);
    const headers=new Headers({'Content-Type':mime,'Content-Disposition':upstream.headers.get('content-disposition')||'attachment','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Accept-Ranges':'bytes',Vary:'Cookie'});
    const range=mediaRange(request.headers.get('range'),bytes.byteLength);
    if(range===false){headers.set('Content-Range',`bytes */${bytes.byteLength}`);return new Response(null,{status:416,headers});}
    if(range){headers.set('Content-Range',`bytes ${range.start}-${range.end}/${bytes.byteLength}`);headers.set('Content-Length',String(range.end-range.start+1));return new Response(new Uint8Array(bytes).slice(range.start,range.end+1),{status:206,headers});}
    headers.set('Content-Length',String(bytes.byteLength));
    return new Response(new Uint8Array(bytes),{headers});
  }catch(error){return accessFailure(error);}
}
