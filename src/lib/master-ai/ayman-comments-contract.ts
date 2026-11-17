export const aymanCommentStates=['queued','processing','sending','sent','review','paused'] as const;
export type AymanCommentsState={company:'ayman';configuredEnabled:boolean;ready:boolean;queue:Partial<Record<typeof aymanCommentStates[number],number>>};
export function aymanCommentsState(value:unknown):AymanCommentsState{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('COMPANY_DATA_UNAVAILABLE');
 const state=value as Record<string,unknown>,queue=state.queue;
 if(state.company!=='ayman'||typeof state.configuredEnabled!=='boolean'||typeof state.ready!=='boolean'||!queue||typeof queue!=='object'||Array.isArray(queue)||Object.entries(queue).some(([key,count])=>!aymanCommentStates.includes(key as typeof aymanCommentStates[number])||!Number.isSafeInteger(count)||(count as number)<0))throw Error('COMPANY_DATA_UNAVAILABLE');
 return {company:'ayman',configuredEnabled:state.configuredEnabled,ready:state.ready,queue:queue as AymanCommentsState['queue']};
}
export function aymanCommentsCommand(body:Record<string,unknown>){
 if(Object.keys(body).some(key=>!['enabled','expected'].includes(key))||typeof body.enabled!=='boolean'||typeof body.expected!=='boolean'||body.enabled===body.expected)throw Error('INVALID_INPUT');
 return {p_enabled:body.enabled,p_expected:body.expected};
}
