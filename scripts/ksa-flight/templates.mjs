import fs from 'node:fs/promises';
import {PDFDocument,StandardFonts} from 'pdf-lib';

const manifest=JSON.parse(await fs.readFile(new URL('../../src/lib/ksa-flight-notices/templates.json',import.meta.url),'utf8'));
const waba='1388377416316756';
const graph='https://graph.facebook.com/v25.0';
const sampleUrl='https://probashlink.com/trip/alislah/sample';
const args=process.argv.slice(2);
const submit=args.includes('--submit');
const handleOnly=args.includes('--sample-handle');
let handle=process.env.ALISLAH_FLIGHT_SAMPLE_HEADER_HANDLE?.trim();
const token=process.env.META_ACCESS_TOKEN;
async function json(url,init){
  const res=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(20000)});
  const body=await res.json();
  if(!res.ok)throw Error('Meta rejected the request (HTTP '+res.status+', code '+String(body?.error?.code??'unknown')+').');
  return body;
}
async function createHandle(){
  const app=process.env.META_APP_ID;
  if(!token||!app||!/^\d+$/.test(app))throw Error('Set META_ACCESS_TOKEN and META_APP_ID.');
  const pdf=await PDFDocument.create(),page=pdf.addPage([560,400]),font=await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText('AL ISLAH INTERNATIONAL',{x:45,y:330,size:22,font});
  page.drawText('SAMPLE FLIGHT ITINERARY',{x:45,y:260,size:17,font});
  page.drawText('Template review sample - no passenger records',{x:45,y:205,size:13,font});
  const bytes=Buffer.from(await pdf.save());
  const params=new URLSearchParams({file_length:String(bytes.length),file_type:'application/pdf',file_name:'flight-itinerary-sample.pdf'});
  const session=await json(graph+'/'+app+'/uploads?'+params,{method:'POST',headers:{Authorization:'Bearer '+token}});
  if(typeof session.id!=='string'||!/^upload:[A-Za-z0-9_+=:/?.%&-]{5,3000}$/.test(session.id))throw Error('Unexpected upload session.');
  const uploadUrl=new URL(graph+'/'+session.id);
  if(uploadUrl.origin!=='https://graph.facebook.com')throw Error('Invalid upload endpoint.');
  const result=await json(uploadUrl,{method:'POST',headers:{Authorization:'OAuth '+token,file_offset:'0','Content-Type':'application/octet-stream'},body:bytes});
  if(typeof result.h!=='string'||result.h.length<5)throw Error('Meta did not return a header handle.');
  return result.h;
}
if((submit||handleOnly)&&!handle)handle=await createHandle();
if(handleOnly){console.log(handle);process.exit(0);}
function payload(s){
  const button=s.document?{type:'URL',text:s.button,url:'https://probashlink.com/trip/alislah/{{1}}',example:[sampleUrl]}:{type:'QUICK_REPLY',text:s.button};
  return {name:s.name,language:'bn',category:'UTILITY',components:[
    ...(s.document?[{type:'HEADER',format:'DOCUMENT',example:{header_handle:[handle||'<META_RESUMABLE_UPLOAD_HANDLE>']}}]:[]),
    {type:'BODY',text:s.body,example:{body_text:[s.samples]}},{type:'BUTTONS',buttons:[button]},
  ]};
}
const payloads=Object.values(manifest).map(payload);
if(!submit){console.log(JSON.stringify(payloads,null,2));process.exit(0);}
if(!token||!handle)throw Error('A management token and document header handle are required.');
for(const item of payloads){
  const found=await json(graph+'/'+waba+'/message_templates?'+new URLSearchParams({name:item.name,fields:'id,name,language,status,category',limit:'100'}),{headers:{Authorization:'Bearer '+token}});
  if(!Array.isArray(found.data))throw Error('Could not read template inventory.');
  const prior=found.data.find(r=>r.name===item.name&&r.language==='bn');
  if(prior){console.log(item.name,prior.status,prior.category,'existing');continue;}
  const result=await json(graph+'/'+waba+'/message_templates',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(item)});
  console.log(item.name,result.id||'',result.status||'submitted',result.category||item.category);
}
