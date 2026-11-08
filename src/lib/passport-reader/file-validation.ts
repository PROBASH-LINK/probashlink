import 'server-only';
import {AccessError} from '@/lib/security/access';
import {teachingUploadPdfPages} from '@/lib/ai-center/teaching-upload-pdf';
import {PASSPORT_READER_MAX_BYTES} from './registration-model';

export async function validatePassportReaderBytes(bytes:Uint8Array,file:{byte_size:number;mime_type:string}){
 if(bytes.length!==file.byte_size||bytes.length>PASSPORT_READER_MAX_BYTES)throw new AccessError(422,'PASSPORT_FILE_INVALID');
 try{
  if(file.mime_type!=='application/pdf'){
   // Native decoder validates actual image data as well as bounded dimensions.
   const sharp=(await import('sharp')).default;const image=sharp(bytes,{limitInputPixels:16000000,failOn:'error'});const meta=await image.metadata();
   const expected=file.mime_type==='image/jpeg'?'jpeg':file.mime_type==='image/png'?'png':'webp';
   if(meta.format!==expected||!meta.width||!meta.height||meta.width>8192||meta.height>8192||meta.pages&&meta.pages!==1)throw Error();
   await image.raw().toBuffer();
  }else {const header=new TextDecoder('ascii').decode(bytes.subarray(0,9));const tail=new TextDecoder('ascii').decode(bytes.subarray(Math.max(0,bytes.length-1024)));if(!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(header)||!/%%EOF[\x00\t\n\f\r ]*$/.test(tail))throw Error();const count=await teachingUploadPdfPages(bytes);if(count<1||count>20)throw Error();}
 }catch{throw new AccessError(422,'PASSPORT_FILE_INVALID');}
}
