/** Read-only retry boundary. Never use this helper for send/save or other mutations. */
export class ReadFailure extends Error {
 constructor(public status:number, public code:string){super(code);}
}
export async function readJsonWithRetry(url:string, signal?:AbortSignal, options:{timeoutMs?:number;delayMs?:number;transport?:typeof fetch}={}) {
 const transport=options.transport??fetch;
 for(let attempt=0;attempt<2;attempt++){
  if(signal?.aborted)throw new DOMException('Aborted','AbortError');
  const controller=new AbortController();
  const abort=()=>controller.abort(signal?.reason);
  signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(()=>controller.abort(),options.timeoutMs??20000);
  try{
   const response=await transport(url,{method:'GET',cache:'no-store',credentials:'same-origin',signal:controller.signal});
   if(!response.ok)throw new ReadFailure(response.status,'READ_UNAVAILABLE');
   return await response.json();
  }catch(error){
   if(signal?.aborted)throw error;
   const retryable=!(error instanceof ReadFailure)||[408,429,502,503,504].includes(error.status);
   if(attempt===1||!retryable)throw error instanceof ReadFailure?error:new ReadFailure(503,'READ_TIMEOUT');
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  await new Promise<void>((resolve,reject)=>{
   const cancel=()=>{clearTimeout(wait);reject(new DOMException('Aborted','AbortError'));};
   const wait=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve();},options.delayMs??1000);
   signal?.addEventListener('abort',cancel,{once:true});
   if(signal?.aborted)cancel();
  });
 }
 throw new ReadFailure(503,'READ_UNAVAILABLE');
}
