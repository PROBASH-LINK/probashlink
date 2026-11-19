import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import { authConfiguration } from '@/lib/security/auth-config';
import { requirePermission,AccessError,accessFailure } from '@/lib/security/access';
import { privateHeaders, readBody } from '@/lib/security/http';
import { isCompanyId } from '@/lib/companies/catalog';
import { requireCompanyAccess } from '@/lib/companies/access';
import { projectRefs } from '@/lib/lead-routing/project-refs.mjs';

export const dynamic='force-dynamic';

export async function GET(request: Request,{params}:{params:Promise<{company:string}>}) {
  if(process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED!=='true'||process.env.LEAD_ROUTING_STAFF_MEDIA_ENABLED!=='true')
    return new Response(null,{status:404,headers:privateHeaders});
  try {
    const {company} = await params;
    const central=centralCommunicationEnabled();
    const query = new URL(request.url).searchParams;
    const id = query.get('id'), event = query.get('event');
    if((central?!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(company):!isCompanyId(company))||!id||!/^[1-9]\d{0,17}$/.test(id)||!event||event.length>500||
       [...query.keys()].length!==2)throw new AccessError(400,'INVALID_MEDIA');
    const config = await authConfiguration();
    if(config.preview||config.url!=='https://'+projectRefs.alislah+'.supabase.co')throw new AccessError(503,'CENTRAL_AUTH_NOT_CONFIGURED');
    const actor = central?null:company==='alislah'?await requirePermission('portal.management',request):(isCompanyId(company) && company!=='alislah')?await requireCompanyAccess(company,request):null;
    if(actor && 'companyRole' in actor && actor.companyRole!=='staff')throw new AccessError(403,'ASSIGNED_STAFF_REQUIRED');
    const client=actor?.supabase??await (await import('@/utils/supabase/server')).createServerSupabase();
    const user=actor?.user??(await client.auth.getUser()).data.user;
    const {data:{session},error} = await client.auth.getSession();
    if(error||!user||!session||session.user.id!==user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
    const url = new URL('/functions/v1/ai-channel/routed-media',config.url);
    url.search = new URLSearchParams({id,event,company}).toString();
    const response = await fetch(url,{headers:{apikey:config.key,Authorization:'Bearer '+session.access_token},
      redirect:'error',cache:'no-store',signal:AbortSignal.timeout(45000)});
    if(!response.ok)throw new AccessError([403,404].includes(response.status)?404:503,'MEDIA_UNAVAILABLE');
    const mime = response.headers.get('content-type')||'';
    const disposition = response.headers.get('content-disposition')||'';
    // This endpoint never requests a byte range. Deliver only a complete, recognized attachment.
    if(response.status!==200 || !/^(image\/(jpeg|png|webp)|audio\/(ogg|mpeg|mp4|aac|amr)|video\/(mp4|3gpp)|application\/(pdf|msword|vnd\.ms-excel|vnd\.openxmlformats-officedocument\.(spreadsheetml\.sheet|wordprocessingml\.document)))$/.test(mime) ||
        (mime.startsWith('application/') && !disposition.startsWith('attachment;')) ||
        !/^(inline|attachment); filename="[A-Za-z0-9_. -]{1,120}"$/.test(disposition))throw new AccessError(502,'MEDIA_UNAVAILABLE');
    const bytes = await readBody(response,25_000_000);
    if(!bytes.byteLength)throw new AccessError(502,'MEDIA_UNAVAILABLE');
    return new Response(bytes,{headers:{...privateHeaders,'Content-Type':mime,'Content-Disposition':disposition,
      'Content-Length':String(bytes.byteLength),'Content-Security-Policy':"default-src 'none'; sandbox"}});
  } catch(error) { return accessFailure(error); }
}
