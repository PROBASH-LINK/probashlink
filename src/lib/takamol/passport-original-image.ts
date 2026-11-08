import 'server-only';

const MAX_SOURCE_BYTES=10*1024*1024;
const MAX_META_IMAGE_BYTES=5*1024*1024;

/** The caller validates the saved file and its binding before this step.
 * JPEG/PNG bytes pass through unchanged when supported by the image template.
 * WebP/oversize images only change encoding/size; the entire frame is retained.
 * No OCR, model call, page selection, crop, or crop-cache lookup is performed.
 */
export async function prepareTakamolPassportImage(bytes:Uint8Array,mimeType:string):Promise<{bytes:Uint8Array;mimeType:'image/jpeg'|'image/png'}>{
 if(!bytes.length||bytes.length>MAX_SOURCE_BYTES||!['image/jpeg','image/png','image/webp'].includes(mimeType))throw Error('NOTICE_MEDIA_FORMAT');
 if(bytes.length<=MAX_META_IMAGE_BYTES&&(mimeType==='image/jpeg'||mimeType==='image/png'))return {bytes,mimeType};
 const sharp=(await import('sharp')).default;
 for(const [quality,width]of [[90,8192],[85,4096],[80,3072]] as const){
  const output=new Uint8Array(await sharp(bytes,{limitInputPixels:16000000,failOn:'error'}).rotate().resize({width,height:width,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality,mozjpeg:true}).toBuffer());
  if(output.length&&output.length<=MAX_META_IMAGE_BYTES)return {bytes:output,mimeType:'image/jpeg'};
 }
 throw Error('NOTICE_MEDIA_TOO_LARGE');
}
