import {officialMetaMockToken} from '@/lib/lead-routing/official-meta-mock';
import {isCompanyId} from '@/lib/companies/catalog';
import {createServerSupabase} from '@/utils/supabase/server';

export const dynamic='force-dynamic';

const limit=10_000_000;
const mimeExtensions:Record<string,string>={
  'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif',
  'video/mp4':'mp4','audio/mpeg':'mp3','audio/mp4':'m4a','audio/ogg':'ogg','application/pdf':'pdf',
};
const noStore={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reject=(status:number)=>new Response(null,{status,headers:noStore});

export async function GET(_request:Request,{params}:{params:Promise<{company:string;id:string}>}){
  const {company,id}=await params;
  if(process.env.VERCEL_ENV==='preview'||officialMetaMockToken()||process.env.OFFICIAL_META_INBOX_ENABLED!=='true'||!isCompanyId(company)||!/^[1-9]\d{0,18}$/.test(id))
    return reject(404);

  try{
    const client=await createServerSupabase();
    const {data,error}=await client.rpc('official_meta_staff_attachment',{p_agency:company,p_id:id});
    if(error||typeof data?.key!=='string'||!process.env.OFFICIAL_META_ENABLED_CHANNELS?.split(',').includes(data.channel))return reject(404);

    const options={redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)} as const;
    let target:URL;
    let headers:HeadersInit|undefined;
    if(data.channel==='whatsapp'){
      const token=process.env.OFFICIAL_META_WHATSAPP_TOKEN;
      const version=process.env.OFFICIAL_META_GRAPH_VERSION??'';
      if(!token||!/^v\d+\.\d+$/.test(version)||!/^\d{5,30}$/.test(data.key))return reject(503);
      headers={Authorization:'Bearer '+token};
      const metadata=await fetch('https://graph.facebook.com/'+version+'/'+data.key+'?phone_number_id=1495328603655136',
        {...options,headers});
      if(!metadata.ok)return reject(502);
      const media=await metadata.json();
      if(media.id!==data.key||typeof media.url!=='string'||Number(media.file_size)>limit)return reject(404);
      target=new URL(media.url);
      if(target.hostname!=='lookaside.fbsbx.com')return reject(404);
    }else if(data.channel==='messenger'){
      target=new URL(data.key);
      if(!(target.hostname==='lookaside.fbsbx.com'||target.hostname==='cdn.fbsbx.com'||target.hostname.endsWith('.fbcdn.net')))
        return reject(404);
    }else return reject(404);

    if(target.protocol!=='https:'||target.port||target.username||target.password)return reject(404);
    const upstream=await fetch(target,{...options,headers});
    const mime=upstream.headers.get('content-type')?.split(';')[0].toLowerCase()??'';
    const extension=Object.hasOwn(mimeExtensions,mime)?mimeExtensions[mime]:undefined;
    const reader=upstream.body?.getReader();
    if(!upstream.ok||!extension||!reader||Number(upstream.headers.get('content-length'))>limit){
      await reader?.cancel().catch(()=>{});
      return reject(404);
    }
    let received=0;
    const body=new ReadableStream<Uint8Array>({
      async pull(controller){
        try{
          const part=await reader.read();
          if(part.done){controller.close();return;}
          received+=part.value.byteLength;
          if(received>limit)throw Error('MEDIA_LIMIT');
          controller.enqueue(part.value);
        }catch(error){
          controller.error(error);
          await reader.cancel().catch(()=>{});
        }
      },
      cancel:()=>reader.cancel(),
    });
    return new Response(body,{headers:{
      ...noStore,
      'Content-Type':'application/octet-stream',
      'Content-Disposition':'attachment; filename="attachment.'+extension+'"',
    }});
  }catch{
    return reject(502);
  }
}
