import 'server-only';
import {PDFDocument,PDFName,PDFArray} from 'pdf-lib';
import {AccessError} from '@/lib/security/access';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
export async function combineCenterSlip(passport:{bytes:Uint8Array;mime:string},slip:{bytes:Uint8Array;mime:string}){
 const pdf=await PDFDocument.create();pdf.setCreationDate(new Date(0));pdf.setModificationDate(new Date(0));
 // Image documents share a single portrait sheet: center slip above passport.
 if(passport.mime!=='application/pdf'&&slip.mime!=='application/pdf'){
  const images=[];
  for(const file of [slip,passport]){
   await validatePassportReaderBytes(file.bytes,{byte_size:file.bytes.length,mime_type:file.mime});
   const sharp=(await import('sharp')).default;
   const source=sharp(file.bytes,{limitInputPixels:16000000}).rotate().flatten({background:'#ffffff'});
   images.push(file.mime==='image/jpeg'?await pdf.embedJpg(await source.jpeg({quality:95}).toBuffer()):await pdf.embedPng(await source.png().toBuffer()));
  }
  const page=pdf.addPage([841.89,1190.55]),margin=18,gap=12;
  const width=Math.min(page.getWidth()-margin*2,(page.getHeight()-margin*2-gap)/images.reduce((sum,image)=>sum+image.height/image.width,0));
  let y=page.getHeight()-margin;
  for(const image of images){const height=image.height*width/image.width;y-=height;page.drawImage(image,{x:(page.getWidth()-width)/2,y,width,height});y-=gap;}
 }else for(const file of [slip,passport]){
  await validatePassportReaderBytes(file.bytes,{byte_size:file.bytes.length,mime_type:file.mime});
  if(file.mime==='application/pdf'){
   let source:PDFDocument;try{source=await PDFDocument.load(file.bytes,{updateMetadata:false});}catch{throw new AccessError(422,'INVALID_CENTER_SLIP_PDF');}
   if(source.getPages().some(page=>{const annotations=page.node.lookupMaybe(PDFName.of('Annots'),PDFArray);return annotations&&annotations.size()>0;}))throw new AccessError(422,'FLATTENED_PDF_REQUIRED');
   if(source.getPageCount()<1||source.getPageCount()>20)throw new AccessError(422,'INVALID_CENTER_SLIP_PDF');
   for(const page of await pdf.copyPages(source,source.getPageIndices())){page.node.delete(PDFName.of('Annots'));page.node.delete(PDFName.of('AA'));pdf.addPage(page);}
  }else{
   const sharp=(await import('sharp')).default;
   const jpeg=await sharp(file.bytes,{limitInputPixels:16000000}).rotate().flatten({background:'#ffffff'}).resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true}).jpeg({quality:90}).toBuffer();
   const image=await pdf.embedJpg(jpeg),landscape=image.width>image.height;
   const page=pdf.addPage(landscape?[841.89,595.28]:[595.28,841.89]);
   const scale=Math.min((page.getWidth()-36)/image.width,(page.getHeight()-36)/image.height),width=image.width*scale,height=image.height*scale;
   page.drawImage(image,{x:(page.getWidth()-width)/2,y:(page.getHeight()-height)/2,width,height});
  }
 }
 if(pdf.getPageCount()>20)throw new AccessError(422,'COMBINED_SLIP_TOO_MANY_PAGES');
 const bytes=await pdf.save({useObjectStreams:true});if(bytes.length>5242880)throw new AccessError(422,'COMBINED_SLIP_TOO_LARGE');return bytes;
}
