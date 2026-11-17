const maxBytes=4_000_000,maxSamples=125*48_000,maxPacketSamples=5_760;
const crcTable=Uint32Array.from({length:256},(_,value)=>{
 let crc=value<<24;
 for(let bit=0;bit<8;bit++)crc=crc&0x80000000?(crc<<1)^0x04c11db7:crc<<1;
 return crc>>>0;
});
function signature(bytes:Uint8Array,start:number,text:string){
 if(start+text.length>bytes.length)return false;
 for(let i=0;i<text.length;i++)if(bytes[start+i]!==text.charCodeAt(i))return false;
 return true;
}
function pageChecksum(bytes:Uint8Array,start:number,end:number){
 let crc=0;
 for(let i=start;i<end;i++){
  const value=i>=start+22&&i<start+26?0:bytes[i];
  crc=((crc<<8)^crcTable[((crc>>>24)^value)&255])>>>0;
 }
 return crc;
}
function commentsValid(packet:Uint8Array){
 if(packet.length<16||!signature(packet,0,'OpusTags'))return false;
 const view=new DataView(packet.buffer,packet.byteOffset,packet.byteLength);
 let offset=12+view.getUint32(8,true);
 if(offset+4>packet.length)return false;
 const count=view.getUint32(offset,true);offset+=4;
 if(count>Math.floor((packet.length-offset)/4))return false;
 for(let i=0;i<count;i++){
  if(offset+4>packet.length)return false;
  const length=view.getUint32(offset,true);offset+=4;
  if(length>packet.length-offset)return false;
  offset+=length;
 }
 // RFC 7845 permits comment-header padding after the declared comments.
 return true;
}
/** Validate RFC 6716 section 3 framing, without decoding the compressed speech. */
function opusSamples(packet:Uint8Array):number|null{
 if(!packet.length||(packet[0]&4)!==0)return null;
 const toc=packet[0],configuration=toc>>>3,code=toc&3;
 const frameSamples=configuration>=16?120*(1<<(configuration&3)):
  configuration>=12?480*(1<<(configuration&1)):[480,960,1920,2880][configuration&3];
 let offset=1,end=packet.length,count=code===0?1:2;
 const readLength=()=>{
  if(offset>=end)return null;
  const first=packet[offset++];
  if(first<252)return first;
  if(offset>=end)return null;
  return first+4*packet[offset++];
 };
 if(code===0){if(end-1>1275)return null;}
 else if(code===1){if((end-1)%2!==0||(end-1)/2>1275)return null;}
 else if(code===2){
  const first=readLength();
  if(first===null||first>end-offset||end-offset-first>1275)return null;
 }else{
  if(end<2)return null;
  const control=packet[offset++];count=control&63;
  if(!count||count>48)return null;
  if(control&64){
   let padding=0,value;
   do{
    if(offset>=end)return null;
    value=packet[offset++];padding+=value===255?254:value;
    if(padding>end-offset)return null;
   }while(value===255);
   end-=padding;
  }
  if(control&128){
   let declared=0;
   for(let i=0;i<count-1;i++){
    const length=readLength();if(length===null)return null;
    declared+=length;if(declared>end-offset)return null;
   }
   if(end-offset-declared>1275)return null;
  }else if((end-offset)%count!==0||(end-offset)/count>1275)return null;
 }
 const samples=frameSamples*count;
 return samples<=maxPacketSamples?samples:null;
}

/** Inspect a complete, single-stream mono Ogg/Opus upload.
 * RFC 3533 pages/CRC, RFC 7845 headers/granules, RFC 6716 packet framing.
 * This is a bounded structural check; it does not decode or judge speech. */
export function inspectWebsiteVoice(bytes:Uint8Array):{durationMs:number}|null{
 if(bytes.length<47||bytes.length>maxBytes)return null;
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let offset=0,sequence=0,serial:number|undefined,packetIndex=0,packetLength=0,preSkip=0;
 let parts:Uint8Array[]=[],decodedSamples=0,lastGranule:number|null=null,initialGranule:number|null=null,ended=false;
 while(offset<bytes.length){
  if(ended||offset+27>bytes.length||!signature(bytes,offset,'OggS')||bytes[offset+4]!==0)return null;
  const flags=bytes[offset+5],segments=bytes[offset+26],bodyStart=offset+27+segments;
  if((flags&~7)!==0||bodyStart>bytes.length||Boolean(flags&1)!==Boolean(packetLength))return null;
  if(sequence===0?flags!==2:Boolean(flags&2))return null;
  const pageSerial=view.getUint32(offset+14,true);
  if(serial!==undefined&&pageSerial!==serial)return null;
  serial=pageSerial;
  if(view.getUint32(offset+18,true)!==sequence++)return null;
  let bodyLength=0;
  for(let i=0;i<segments;i++)bodyLength+=bytes[offset+27+i];
  const end=bodyStart+bodyLength;
  if(end>bytes.length||pageChecksum(bytes,offset,end)!==view.getUint32(offset+22,true))return null;
  const granuleBig=view.getBigInt64(offset+6,true);
  if(granuleBig< -1n||granuleBig>BigInt(Number.MAX_SAFE_INTEGER))return null;
  const granule=Number(granuleBig),headerPage=packetIndex<2;
  let cursor=bodyStart,pageSamples=0,completed=0;
  for(let i=0;i<segments;i++){
   const length=bytes[offset+27+i];parts.push(bytes.subarray(cursor,cursor+length));packetLength+=length;cursor+=length;
   if(length===255)continue;
   const packet=parts.length===1?parts[0]:new Uint8Array(packetLength);
   if(parts.length>1){let position=0;for(const part of parts){packet.set(part,position);position+=part.length;}}
   parts=[];packetLength=0;completed++;
   if(packetIndex===0){
    if(packet.length!==19||!signature(packet,0,'OpusHead')||packet[8]!==1||packet[9]!==1||packet[18]!==0)return null;
    preSkip=packet[10]|packet[11]<<8;
    if(sequence!==1||i!==segments-1)return null;
   }else if(packetIndex===1){
    if(!commentsValid(packet)||i!==segments-1)return null;
   }else{
    const samples=opusSamples(packet);if(samples===null)return null;
    pageSamples+=samples;decodedSamples+=samples;
    // Bound even forged streams that hide excessive packets behind end trimming.
    if(decodedSamples>maxSamples+preSkip+maxPacketSamples)return null;
   }
   packetIndex++;
  }
  if(headerPage){
   if(flags&4)return null;
   if(sequence===1){if(packetIndex!==1||packetLength||granule!==0)return null;}
   else if(packetIndex===2){if(packetLength||granule!==0)return null;}
   else if(!packetLength||granule!==-1)return null;
  }else if(!completed){
   if(granule!==-1||(flags&4))return null;
  }else{
   if(granule<0)return null;
   if(lastGranule===null){
    if(!(flags&4)&&granule<pageSamples)return null;
    initialGranule=Math.max(0,granule-pageSamples);
   }else{
    const expected=lastGranule+pageSamples;
    if(flags&4?granule<lastGranule||granule>expected:granule!==expected)return null;
   }
   lastGranule=granule;
   if(flags&4){if(packetLength)return null;ended=true;}
  }
  offset=end;
 }
 if(!ended||packetIndex<3||packetLength||lastGranule===null||initialGranule===null)return null;
 const samples=lastGranule-initialGranule-preSkip;
 return samples>0&&samples<=maxSamples?{durationMs:Math.ceil(samples/48)}:null;
}
