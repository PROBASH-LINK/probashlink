import {officialMetaMockToken} from '@/lib/lead-routing/official-meta-mock';
import {isCompanyId} from '@/lib/companies/catalog';
import {createServerSupabase} from '@/utils/supabase/server';
import {getSupabaseAdmin} from '@/lib/supabase/admin';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=60;

// Staff-originated image / PDF / voice note for the official Meta inbox.
// Authorization and the 24-hour window are decided by official_meta_reserve_media (caller's own session);
// only after that does the service role write the object, and official_meta_queue_media re-checks before queueing.
const limits:Record<string,number>={image:4_000_000,document:4_000_000,audio:2_000_000};
const mimes:Record<string,string[]>={image:['image/jpeg','image/png','image/webp'],document:['application/pdf'],audio:['audio/ogg','audio/webm','audio/mp4']};
const noStore={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=(status:number,error:string)=>Response.json({error},{status,headers:noStore});

function signatureMatches(bytes:Uint8Array,mime:string){
  const ascii=(start:number,text:string)=>bytes.length>=start+text.length&&[...text].every((ch,i)=>bytes[start+i]===ch.charCodeAt(0));
  switch(mime){
    case 'image/jpeg': return bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
    case 'image/png': return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
    case 'image/webp': return ascii(0,'RIFF')&&ascii(8,'WEBP');
    case 'application/pdf': return ascii(0,'%PDF-');
    case 'audio/ogg': return ascii(0,'OggS');
    case 'audio/webm': return [26,69,223,163].every((v,i)=>bytes[i]===v);
    case 'audio/mp4': return ascii(4,'ftyp');
    default: return false;
  }
}

export async function POST(request:Request,{params}:{params:Promise<{company:string}>}){
  const {company}=await params;
  if(process.env.VERCEL_ENV==='preview'||officialMetaMockToken()||process.env.OFFICIAL_META_INBOX_ENABLED!=='true'||!isCompanyId(company))return fail(404,'NOT_FOUND');
  if(process.env.OFFICIAL_META_MEDIA_SEND_ENABLED!=='true')return fail(403,'MEDIA_SEND_NOT_ENABLED');
  if(!request.headers.get('content-type')?.startsWith('multipart/form-data'))return fail(400,'INVALID_INPUT');
  if(Number(request.headers.get('content-length'))>4_400_000)return fail(413,'FILE_TOO_LARGE');
  try{
    const form=await request.formData();
    const thread=String(form.get('thread')??''),key=String(form.get('key')??''),kind=String(form.get('kind')??'');
    const caption=String(form.get('caption')??'').trim().slice(0,1024);
    const duration=form.get('duration')?Number(form.get('duration')):null;
    const file=form.get('file');
    if(!uuid.test(thread)||!uuid.test(key)||!(kind in limits)||!(file instanceof File))return fail(400,'INVALID_INPUT');
    const mime=file.type.split(';')[0].toLowerCase();
    if(!mimes[kind].includes(mime)||file.size<1||file.size>limits[kind])return fail(400,'INVALID_MEDIA');
    if(duration!==null&&(!Number.isFinite(duration)||duration<0||duration>120))return fail(400,'INVALID_MEDIA');
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(bytes.length!==file.size||!signatureMatches(bytes,mime))return fail(400,'INVALID_MEDIA');

    const session=await createServerSupabase();
    const reserve=await session.rpc('official_meta_reserve_media',{p_agency:company,p_thread:thread,p_key:key,p_kind:kind,p_mime:mime,p_size:bytes.length});
    if(reserve.error)return fail(reserve.error.code==='42501'?403:reserve.error.code==='22023'?400:503,reserve.error.message||'RESERVE_FAILED');
    const target=reserve.data as {bucket:string;path:string};
    if(target?.bucket!=='official-meta-outbound'||typeof target.path!=='string'||!target.path.startsWith(company+'/'+thread+'/'+key+'.'))return fail(503,'RESERVE_FAILED');

    const admin=getSupabaseAdmin();
    const upload=await admin.storage.from(target.bucket).upload(target.path,bytes,{contentType:mime,upsert:false,cacheControl:'0'});
    if(upload.error&&!/already exists|duplicate/i.test(upload.error.message))return fail(503,'UPLOAD_FAILED');

    const queued=await session.rpc('official_meta_queue_media',{p_agency:company,p_thread:thread,p_key:key,p_kind:kind,p_path:target.path,p_mime:mime,p_size:bytes.length,
      p_name:file.name.slice(0,200)||null,p_duration:duration===null?null:Math.round(duration),p_caption:caption||null});
    if(queued.error){
      await admin.storage.from(target.bucket).remove([target.path]).catch(()=>{});
      return fail(queued.error.code==='42501'?403:queued.error.code==='22023'?400:503,queued.error.message||'QUEUE_FAILED');
    }
    return Response.json({ok:true,id:key,kind,mime,size:bytes.length},{headers:noStore});
  }catch{
    return fail(503,'MEDIA_UNAVAILABLE');
  }
}
