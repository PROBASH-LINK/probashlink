/** Collapse overlapping refreshes, but always read once more after an in-flight invalidation. */
export function createRefreshQueue<T>(read:()=>Promise<T>){
  type Waiting={promise:Promise<T>;resolve:(value:T)=>void;reject:(reason:unknown)=>void};
  let inFlight=false;
  let trailing:Waiting|null=null;
  function advance(){
    inFlight=false;
    const next=trailing;trailing=null;
    if(next)void start().then(next.resolve,next.reject);
  }
  function start():Promise<T>{
    inFlight=true;
    // Resolve each caller after its relevant read, even when realtime traffic
    // keeps scheduling further reads. Never make loading wait for a quiet inbox.
    const result=Promise.resolve().then(read);
    void result.then(advance,advance);
    return result;
  }
  return function refresh():Promise<T>{
    if(!inFlight)return start();
    if(!trailing){
      let resolve!:(value:T)=>void,reject!:(reason:unknown)=>void;
      const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no;});
      trailing={promise,resolve,reject};
    }
    return trailing.promise;
  };
}
