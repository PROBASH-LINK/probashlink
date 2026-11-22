import {officialMetaMockToken} from '@/lib/lead-routing/official-meta-mock';
import {isCompanyId} from '@/lib/companies/catalog';
import {createServerSupabase} from '@/utils/supabase/server';
import {getSupabaseAdmin} from '@/lib/supabase/admin';

export const dynamic='force-dynamic';
export const runtime='nodejs';

// Streams a Staff-sent file back to an authorized Staff viewer. The scoped RPC decides visibility;
// the object itself is private and read only with the service role here.
const inline=new Set(['image/jpeg','image/png','image/webp','audio/ogg','audio/webm','audio/mp4']);
const noStore={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'none'; sandbox"};
const reject=(status:number)=>new Response(null,{status,headers:noStore});

export async function GET(_request:Request,{params}:{params:Promise<{company:string;id:string}>}){
  const {company,id}=await params;
  if(process.env.VERCEL_ENV==='preview'||officialMetaMockToken()||process.env.OFFICIAL_META_INBOX_ENABLED!=='true'||!isCompanyId(company)
    ||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return reject(404);
  try{
    const session=await createServerSupabase();
    const {data,error}=await session.rpc('official_meta_staff_outbound_media',{p_agency:company,p_id:id});
    const media=data as {bucket?:string;path?:string;mime?:string;size?:number;name?:string|null}|null;
    if(error||media?.bucket!=='official-meta-outbound'||typeof media.path!=='string'||typeof media.mime!=='string')return reject(404);
    const download=await getSupabaseAdmin().storage.from(media.bucket).download(media.path);
    if(download.error||!download.data)return reject(404);
    const bytes=new Uint8Array(await download.data.arrayBuffer());
    if(bytes.length===0||bytes.length>4_000_000)return reject(404);
    const safeName=(media.name||'attachment').replace(/[^\w.\-]+/g,'_').slice(0,120);
    return new Response(bytes,{headers:{...noStore,'Content-Type':media.mime,'Content-Length':String(bytes.length),
      'Content-Disposition':(inline.has(media.mime)?'inline':'attachment')+'; filename="'+safeName+'"'}});
  }catch{
    return reject(503);
  }
}
