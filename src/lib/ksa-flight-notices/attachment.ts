import 'server-only';
import {createHash} from 'node:crypto';
import {PDFDocument} from 'pdf-lib';
import {validateVisaPdfBytes,VISA_PDF_MAX_BYTES} from '@/lib/okala-visa/notice-pdf';
import {displayTime,type NoticeJob} from './model';

type Storage={from:(bucket:string)=>{download:(path:string)=>PromiseLike<{data:Blob|null;error:unknown}>}};
let fontInstalled=false;
export async function tripCover(job:Pick<NoticeJob,'passengerName'|'departureAirport'|'arrivalAirport'|'flightAt'|'arrivalAt'>){
  const {createCanvas,GlobalFonts}=await import('@napi-rs/canvas');
  if(!fontInstalled){
    const {OKALA_LIST_FONT_BASE64}=await import('@/lib/okala-visa/group-list-image-font');
    GlobalFonts.register(Buffer.from(OKALA_LIST_FONT_BASE64,'base64'),'AL Flight');fontInstalled=true;
  }
  const canvas=createCanvas(1120,1180),ctx=canvas.getContext('2d');
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1120,1180);
  ctx.fillStyle='#214856';ctx.fillRect(0,0,1120,175);
  ctx.fillStyle='#ffffff';ctx.font='bold 35px "AL Flight"';ctx.fillText('AL ISLAH INTERNATIONAL',65,75);
  ctx.font='31px "AL Flight"';ctx.fillText('ফ্লাইটের সময়সূচি  ·  Flight itinerary',65,132);
  let y=245;
  const row=(label:string,value:string)=>{
    ctx.fillStyle='#546776';ctx.font='24px "AL Flight"';ctx.fillText(label,65,y);
    ctx.fillStyle='#172c39';ctx.font='34px "AL Flight"';ctx.fillText(value,65,y+47,990);
    y+=147;ctx.fillStyle='#e1e8eb';ctx.fillRect(65,y-38,990,1);
  };
  row('যাত্রী',job.passengerName);row('যাত্রার বিমানবন্দর',job.departureAirport);
  row('বাংলাদেশ সময় ছাড়বে',displayTime(job.flightAt,'Asia/Dhaka'));
  row('আগমন বিমানবন্দর',job.arrivalAirport);row('সৌদি সময় পৌঁছাবে',displayTime(job.arrivalAt,'Asia/Riyadh'));
  ctx.font='24px "AL Flight"';ctx.fillStyle='#405263';ctx.fillText('এটি ভ্রমণসূচি। মূল টিকিট দেখতে WhatsApp বার্তার বাটন ব্যবহার করুন।',65,1050,990);
  const pdf=await PDFDocument.create();pdf.setTitle('AL ISLAH · Flight itinerary');pdf.setAuthor('AL ISLAH INTERNATIONAL');
  const img=await pdf.embedPng(await canvas.encode('png'));const page=pdf.addPage([560,590]);page.drawImage(img,{x:0,y:0,width:560,height:590});
  return pdf.save();
}
export async function attachment(job:NoticeJob,storage:Storage){
  // An original document is eligible only when an explicit completed disclosure review
  // is bound to these exact bytes and this assignment version. Otherwise generate a cover.
  if(job.reviewedTicketAssignmentVersion===job.assignmentVersion && /^[0-9a-f]{64}$/.test(job.reviewedTicketSha256??'')){
    const prefix='alislah/'+job.key.replace(':','/')+'/';
    if(!job.ticketPath.startsWith(prefix))throw Error('FLIGHT_DOCUMENT_CHANGED');
    const result=await storage.from('alislah-flight-tickets').download(job.ticketPath);
    if(result.error||!result.data||result.data.size<1||result.data.size>VISA_PDF_MAX_BYTES)throw Error('FLIGHT_DOCUMENT_UNAVAILABLE');
    const bytes=new Uint8Array(await result.data.arrayBuffer());
    if(createHash('sha256').update(bytes).digest('hex')!==job.reviewedTicketSha256)throw Error('FLIGHT_DOCUMENT_CHANGED');
    await validateVisaPdfBytes(bytes,bytes.length);return {bytes,name:'Flight-ticket.pdf'};
  }
  return {bytes:await tripCover(job),name:'AL-ISLAH-Flight-Itinerary.pdf'};
}
