/** Read-only refresh coordinator. Never wrap sends, uploads or other mutations. */
export function createRefreshScheduler(read:()=>Promise<boolean|void>, options:{visible:()=>boolean;fallbackMs?:number;realtimeMs?:number;maxRetryMs?:number}) {
 const base=options.fallbackMs??15000, healthy=options.realtimeMs??60000, max=options.maxRetryMs??120000;
 let timer:ReturnType<typeof setTimeout>|undefined, stopped=false,running=false,pending=false,realtime=false,failures=0,queued=false;
 const interval=()=>failures?Math.min(max,base*2**Math.min(failures,6)):realtime?healthy:base;
 function schedule(ms=interval()) {clearTimeout(timer);if(!stopped)timer=setTimeout(()=>void run(),ms);}
 async function run(){
  if(stopped)return;queued=false;
  if(!options.visible()){schedule();return;}
  if(running){pending=true;return;}
  running=true;pending=false;
  try{const ok=await read();failures=ok===false?failures+1:0;}catch{failures++;}
  finally{running=false;if(!stopped){const again=pending;pending=false;schedule(again&&!failures?120:interval());}}
 }
 return {
  start:()=>{void run();},
  request:()=>{if(stopped||!options.visible()||failures)return;if(running){pending=true;return;}if(queued)return;queued=true;schedule(120);},
  wake:()=>{if(!stopped&&options.visible()){clearTimeout(timer);void run();}},
  setRealtime:(value:boolean)=>{realtime=value;if(!running&&!queued)schedule();},
  dispose:()=>{stopped=true;clearTimeout(timer);},
 };
}
export function bindRefreshVisibility(scheduler:ReturnType<typeof createRefreshScheduler>){
 const wake=()=>scheduler.wake();
 window.addEventListener('online',wake);document.addEventListener('visibilitychange',wake);
 return()=>{window.removeEventListener('online',wake);document.removeEventListener('visibilitychange',wake);scheduler.dispose();};
}
