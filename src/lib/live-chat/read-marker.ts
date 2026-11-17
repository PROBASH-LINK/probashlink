export type ReadMarkerStatus = 'syncing' | 'failed' | 'acknowledged';
/** No optimistic unread clearing. A failed idempotent marker retries even when history is unchanged. */
export function startReadMarkerSync(options: {
 canSend: () => boolean; send: () => Promise<unknown>; acknowledged: () => void;
 status: (state: ReadMarkerStatus) => void;
 schedule?: (callback: () => void, delay: number) => ReturnType<typeof setTimeout>;
 cancel?: (timer: ReturnType<typeof setTimeout>) => void;
}) {
 const schedule=options.schedule||setTimeout,cancel=options.cancel||clearTimeout;
 const delays=[1000,3000,10000,30000];
 let disposed=false,done=false,inflight=false,failures=0,timer:ReturnType<typeof setTimeout>|undefined;
 function later(delay:number){if(timer!==undefined)cancel(timer);timer=schedule(()=>{timer=undefined;void attempt();},delay);}
 async function attempt(){
  if(disposed||done||inflight||!options.canSend())return;
  inflight=true;options.status('syncing');
  try{await options.send();if(disposed)return;done=true;options.acknowledged();options.status('acknowledged');}
  catch{if(disposed)return;options.status('failed');if(failures<delays.length)later(delays[failures++]);}
  finally{inflight=false;}
 }
 later(500);
 return {retry(){if(disposed||done||inflight)return;failures=0;later(500);},dispose(){disposed=true;if(timer!==undefined)cancel(timer);}};
}
