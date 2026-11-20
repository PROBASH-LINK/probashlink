/** PostgREST could not resolve this public RPC signature. An error from inside it must stay visible. */
export function missingMasterRpc(error:{code:string;message?:string},name:string) {
  return error.code==='PGRST202' && typeof error.message==='string' &&
    error.message.startsWith('Could not find the function public.'+name+'(');
}
