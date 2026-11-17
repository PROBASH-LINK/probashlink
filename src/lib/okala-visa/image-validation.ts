import 'server-only';
import {AccessError} from '@/lib/security/access';
import {VISA_PDF_MAX_BYTES} from './notice-pdf';
/** OKALA's own 10 MiB document limit; global passport and Finger limits stay unchanged. */
export async function validateOkalaImageBytes(bytes:Uint8Array,mime:string,size:number){
 if(bytes.length!==size||size<1||size>VISA_PDF_MAX_BYTES||!['image/jpeg','image/png','image/webp'].includes(mime))throw new AccessError(422,'INVALID_OKALA_DOCUMENT');
 try{
  const sharp=(await import('sharp')).default;
  const image=sharp(bytes,{limitInputPixels:16000000,failOn:'error'}),meta=await image.metadata();
  const expected=mime==='image/jpeg'?'jpeg':mime==='image/png'?'png':'webp';
  if(meta.format!==expected||!meta.width||!meta.height||meta.width>8192||meta.height>8192||meta.pages&&meta.pages!==1)throw Error();
  await image.raw().toBuffer();
 }catch{throw new AccessError(422,'INVALID_OKALA_DOCUMENT');}
}
