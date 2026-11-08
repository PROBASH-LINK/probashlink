/** Native WhatsApp voice notes require mono Ogg/Opus. Conversion stays on device,
 * and the small, self-hosted encoder worker loads only after an explicit send. */
export function isMonoOpus(bytes:Uint8Array) {
 const ascii=(a:number,b:number)=>new TextDecoder().decode(bytes.subarray(a,b));
 if(bytes.length<47||ascii(0,4)!=='OggS'||bytes[4]!==0||(bytes[5]&2)===0||(bytes[5]&1)!==0)return false;
 const segments=bytes[26],start=27+segments;
 let length=0,complete=false;
 for(let i=0;i<segments;i++){length+=bytes[27+i];if(bytes[27+i]<255){complete=true;break;}}
 return complete&&length>=19&&start+length<=bytes.length&&ascii(start,start+8)==='OpusHead'&&bytes[start+8]===1&&bytes[start+9]===1&&bytes[start+18]===0;
}

export async function prepareVoiceFile(file:File):Promise<File> {
 if(file.size<=0||file.size>4_000_000)throw Error('Record a voice message up to 4 MB.');
 const controller=new AbortController();
 let timeout:ReturnType<typeof setTimeout>|undefined;
 try{
  return await Promise.race([
   prepareVoiceAttempt(file,controller.signal),
   new Promise<never>((_,reject)=>{timeout=setTimeout(()=>{
    controller.abort();reject(Error('Voice preparation timed out. Your recording is kept here.'));
   },45_000);}),
  ]);
 }finally{clearTimeout(timeout);controller.abort();}
}

async function prepareVoiceAttempt(file:File,signal:AbortSignal):Promise<File> {
 const raw=await file.arrayBuffer();
 signal.throwIfAborted();
 if(isMonoOpus(new Uint8Array(raw)))return new File([raw],file.name.replace(/\.[^.]+$/,'.ogg'),{type:'audio/ogg'});
 if(!['audio/mp4','audio/webm','audio/ogg'].includes(file.type))throw Error('This recording format is not supported.');
 const decoder=new AudioContext();
 let decoderClosed=false;
 const closeDecoder=()=>{if(decoderClosed)return;decoderClosed=true;void decoder.close().catch(()=>{});};
 signal.addEventListener('abort',closeDecoder,{once:true});
 let decoded:AudioBuffer;
 try{decoded=await decoder.decodeAudioData(raw);signal.throwIfAborted();}
 finally{signal.removeEventListener('abort',closeDecoder);closeDecoder();}
 if(!Number.isFinite(decoded.duration)||decoded.duration<=0||decoded.duration>125||decoded.numberOfChannels>2)throw Error('Record a voice message up to 2 minutes.');
 const mono=new Float32Array(decoded.length);
 for(let channel=0;channel<decoded.numberOfChannels;channel++){
  const samples=decoded.getChannelData(channel);
  for(let i=0;i<mono.length;i++)mono[i]+=samples[i]/decoded.numberOfChannels;
 }
 signal.throwIfAborted();
 const blob=await encodeMonoOpus(mono,decoded.sampleRate,signal);
 signal.throwIfAborted();
 return new File([blob],file.name.replace(/\.[^.]+$/,'.ogg'),{type:'audio/ogg'});
}

function oggChecksum(bytes:Uint8Array) {
 let crc=0;
 for(const value of bytes) {
  crc^=value<<24;
  for(let bit=0;bit<8;bit++)crc=crc&0x80000000?(crc<<1)^0x04c11db7:crc<<1;
 }
 return crc>>>0;
}

/** RFC 7845 §4.4: trim padding on the last audio page, retaining a 20ms codec margin.
 * The vendor's fixed 80ms pre-skip is matched by leading silence below. That
 * prevents its container header from deleting the beginning of recorded speech.
 * https://www.rfc-editor.org/rfc/rfc7845.html#section-4.4 */
function finishVoicePages(pages:Uint8Array<ArrayBuffer>[],originalFrames:number,sampleRate:number):Uint8Array<ArrayBuffer> {
 const header=pages[0];
 if(!header||!isMonoOpus(header))throw Error('Could not create a compatible voice message.');
 const headerView=new DataView(header.buffer,header.byteOffset,header.byteLength);
 const preSkip=headerView.getUint16(27+header[26]+10,true);
 if(preSkip!==3840)throw Error('The voice encoder configuration has changed.');
 const end=BigInt(preSkip+Math.round(originalFrames*48000/sampleRate)+960);
 const selected:Uint8Array<ArrayBuffer>[]=[];
 let ended=false;
 for(const page of pages) {
  const view=new DataView(page.buffer,page.byteOffset,page.byteLength);
  selected.push(page);
  if(view.getBigInt64(6,true)>=end) {
   page[5]|=4;view.setBigInt64(6,end,true);view.setUint32(22,0,true);
   view.setUint32(22,oggChecksum(page),true);
   ended=true;break;
  }
 }
 if(!ended)throw Error('The voice encoder did not finish the recording.');
 const size=selected.reduce((total,page)=>total+page.byteLength,0);
 const combined=new Uint8Array(size);let offset=0;
 for(const page of selected){combined.set(page,offset);offset+=page.byteLength;}
 return combined;
}

export function encodeMonoOpus(samples:Float32Array,sampleRate:number,signal?:AbortSignal):Promise<Blob> {
 if(signal?.aborted)return Promise.reject(Error('Voice preparation timed out. Your recording is kept here.'));
 if(!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000||!samples.length||samples.length/sampleRate>125||samples.some(value=>!Number.isFinite(value)))return Promise.reject(Error('Record a voice message up to 2 minutes.'));
 return new Promise((resolve,reject)=>{
  const worker=new Worker('/vendor/opus-recorder-8.0.5/encoderWorker.min.js');
  const pages:Uint8Array<ArrayBuffer>[]=[];let size=0,started=false,settled=false;
  const finish=(error?:Error,blob?:Blob)=>{
   if(settled)return;settled=true;clearTimeout(timeout);signal?.removeEventListener('abort',aborted);worker.terminate();
   if(error)reject(error);else if(blob)resolve(blob);
  };
  const aborted=()=>finish(Error('Voice preparation timed out. Your recording is kept here.'));
  const timeout=setTimeout(()=>finish(Error('Voice preparation timed out. Your recording is kept here.')),30000);
  signal?.addEventListener('abort',aborted,{once:true});
  worker.onerror=()=>finish(Error('Could not prepare this voice message. Your recording is kept here.'));
  worker.onmessageerror=()=>finish(Error('Could not read the prepared voice message. Your recording is kept here.'));
  worker.onmessage=({data})=>{
   if(settled)return;
   try {
    if(data.message==='ready'&&!started){
     started=true;worker.postMessage({command:'getHeaderPages'});
     // The unchanged vendored muxer declares 80ms pre-skip. Include matching
     // priming silence and enough tail for resampler/codec lookahead to flush.
     const padding=Math.ceil(sampleRate*.08),total=samples.length+padding*2;
     for(let offset=0;offset<total;offset+=4096){
      const chunk=new Float32Array(Math.min(4096,total-offset));
      const from=Math.max(0,offset-padding),to=Math.min(samples.length,offset+chunk.length-padding);
      if(to>from)chunk.set(samples.subarray(from,to),Math.max(0,padding-offset));
      worker.postMessage({command:'encode',buffers:[chunk]},[chunk.buffer]);
     }
     worker.postMessage({command:'done'});
    }else if(data.message==='page'){
     const page=new Uint8Array(data.page);size+=page.byteLength;
     if(size>4_000_000){finish(Error('The voice message is too large.'));return;}
     pages.push(page);
    }else if(data.message==='done'){
     const combined=finishVoicePages(pages,samples.length,sampleRate);
     finish(undefined,new Blob([combined],{type:'audio/ogg'}));
    }
   }catch(error){finish(error instanceof Error?error:Error('Could not prepare the voice message.'));}
  };
  worker.postMessage({command:'init',encoderSampleRate:48000,originalSampleRate:sampleRate,bufferLength:4096,encoderApplication:2048,encoderBitRate:24000,encoderComplexity:5,resampleQuality:3,numberOfChannels:1});
 });
}
