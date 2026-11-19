import type {IsolatedCompanyId} from '@/lib/companies/catalog';
export type KsaWorkspace={company:IsolatedCompanyId;name:string;license:string;client:ReturnType<typeof createKsaClient>;parties:string[];advances:Record<string,number>;requiresDepartureCommand?:boolean;preview?:boolean};
type Row=Record<string,unknown>;
export function createKsaClient(company:IsolatedCompanyId,preview?:Record<string,Row[]>){
 const keys = new Map<string,string>();
 type Snapshot = {tables:Record<string,Row[]>; settings:Row[];requiresDepartureCommand?:boolean};
 let pending:Promise<Snapshot>|undefined;
 const resources = ['due_payment_ledger','ksa_assignee_rates','ksa_assignee_payments','passport_list'];
 const endpoint = `/api/master/company-finance?company=${company}&view=ksa`;

 function load():Promise<Snapshot> {
  if (preview) return Promise.resolve({tables:preview, settings:[]});
  if (pending) return pending;
  const request = fetch(endpoint,{cache:'no-store'}).then(async response => {
   const value = await response.json();
   if (!response.ok || value?.company !== company || !Array.isArray(value.settings) ||
       !resources.every(resource => Array.isArray(value.tables?.[resource])) ||
       !value.settings.every((row:Row|null) => row && typeof row.party==='string' && row.party.trim() &&
         ['number','string'].includes(typeof row.advance) && String(row.advance).trim() && Number.isFinite(Number(row.advance)) && Number(row.advance)>=0)) {
    throw Error('Company KSA records could not be verified.');
   }
   return {tables:value.tables, settings:value.settings,requiresDepartureCommand:value.requiresDepartureCommand===true} as Snapshot;
  });
  pending=request;
  void request.catch(()=>{if(pending===request)pending=undefined;});
  return request;
 }
 async function snapshot(){return (await load()).tables;}
 async function save(resource:string,action:string,input:Row,id?:number,expected?:Row){
  if(preview)throw Error('Preview only: saving is disabled.');
  const original=expected??(action==='update'?(await snapshot())[resource]?.find(row=>row.id===id):
   action==='upsert'?(await snapshot())[resource]?.find(row=>row.assignee_name===input.assignee_name):undefined);
  const body=JSON.stringify({resource,action,input,id,expected:original});
  const key=keys.get(body)??crypto.randomUUID();
  keys.set(body,key);
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body});
  const result=await response.json();
  if(!response.ok)throw Error(result?.error||'The change was not confirmed.');
  // The RPC returns a null ID for supplier settings and updates to an existing named rate.
  const namedRow=resource==='ksa_parties'||(resource==='ksa_assignee_rates'&&action==='upsert'&&original);
  if(result?.company!==company||result.status!=='saved'||!(Number.isSafeInteger(result.id)&&result.id>0||namedRow&&result.id===null)||
     (action==='update'&&result.id!==id))throw Error('The change was not confirmed.');
  keys.delete(body);pending=undefined;
  return {data:null,error:null};
 }
 function from(resource:string){let action='read',input:Row={},id:number|undefined,limit=Infinity;const filters:((r:Row)=>boolean)[]=[],orders:{field:string;ascending:boolean}[]=[];
  const query={select(columns='*'){void columns;return query;},eq(field:string,value:unknown){if(field==='id'&&action!=='read')id=Number(value);else filters.push(r=>r[field]===value);return query;},not(field:string,_op:string,value:unknown){filters.push(r=>r[field]!==value&&r[field]!==undefined);return query;},or(value:string){const term=value.match(/\.ilike\.%(.+)%/)?.[1]?.split('%,')[0]??'';filters.push(r=>[r.name,r.passport_no].some(v=>String(v??'').toLowerCase().includes(term.toLowerCase())));return query;},order(field:string,options?:{ascending?:boolean}){orders.push({field,ascending:options?.ascending!==false});return query;},limit(value:number){limit=value;return query;},insert(value:Row|Row[]){action='insert';input=Array.isArray(value)?value[0]:value;return query;},update(value:Row){action='update';input=value;return query;},upsert(value:Row,options?:unknown){void options;action='upsert';input=value;return query;},then(resolve:(r:{data:Row[]|null;error:Error|null})=>unknown,reject?:(e:unknown)=>unknown){return (async()=>{try{if(action!=='read')return await save(resource,action,input,id);const tables=await snapshot();if(!Array.isArray(tables[resource]))throw Error('Unknown KSA resource.');let rows=tables[resource].filter(r=>filters.every(f=>f(r)));rows=[...rows].sort((a,b)=>{for(const o of orders){const x=a[o.field],y=b[o.field];const c=typeof x==='number'&&typeof y==='number'?x-y:String(x??'').localeCompare(String(y??''));if(c)return o.ascending?c:-c;}return 0;});return {data:rows.slice(0,limit),error:null};}catch(e){return {data:null,error:e instanceof Error?e:Error('KSA operation failed')};}})().then(resolve,reject);}};return query;
 }
 return {from,requiresDepartureCommand:async()=>(await load()).requiresDepartureCommand===true,settings:async()=>(await load()).settings,refresh(){pending=undefined;},snapshot,save};
}
