export type ResponseCapability={schema_version:1;status:'available'|'unavailable';reason:'verified_metrics'|'metrics_not_returned'|'invalid_metrics';report_href:'/management/dashboard/reports'};
/** A missing optional field does not establish a missing migration or a failed rollout. */
export function responseCapability(value:unknown):ResponseCapability {
 const engine=value as Record<string,unknown>|null;
 const count=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>=0;
 const valid=Boolean(engine&&count(engine.period_days)&&Number(engine.period_days)>0&&count(engine.cohort_leads)&&count(engine.contacted)&&(engine.median_response_minutes===null||typeof engine.median_response_minutes==='number'&&Number.isFinite(engine.median_response_minutes)&&engine.median_response_minutes>=0)&&Array.isArray(engine.sources)&&engine.sources.every((row:unknown)=>{const r=row as Record<string,unknown>|null;return r&&['source','campaign','adset'].every(k=>typeof r[k]==='string')&&['leads','contacted','office_visits','passport_submits','sales'].every(k=>count(r[k]));}));
 return {schema_version:1,status:valid?'available':'unavailable',reason:valid?'verified_metrics':value==null?'metrics_not_returned':'invalid_metrics',report_href:'/management/dashboard/reports'};
}
export function withResponseCapability<T extends Record<string,unknown>>(data:T){const capability=responseCapability(data.response_engine);return {...data,response_engine:capability.status==='available'?data.response_engine:undefined,response_engine_capability:capability};}
