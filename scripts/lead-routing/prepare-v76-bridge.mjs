import {createHash} from 'node:crypto';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const digest=data=>createHash('sha256').update(data).digest('hex');
const baselineHash='436f420662422f6684d26955417ca6cad31d7382bc8ca4ad2a3cb854aea8d4d1';
const [source,destination]=process.argv.slice(2);
if(!source||!destination||resolve(source)===resolve(destination))throw Error('Usage: node prepare-v76-bridge.mjs <exported-v76-files> <new-bundle-directory>');
const files=new Map();
for(const file of (await readdir(source)).sort()){
 if(!/^[a-z][a-z0-9-]*\.(ts|json)$/.test(file))throw Error('Unexpected provider filename');
 files.set(file,await readFile(join(source,file),'utf8'));
}
const fingerprint=map=>digest([...map].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([name,content])=>name+' '+digest(content)).join('\n'));
if(files.size!==33||fingerprint(files)!==baselineHash)throw Error('Hosted v76 source differs; obtain the exact provider export');
let entry=files.get('index.ts');
function replaceExact(before,after){
 if(entry.split(before).length!==2)throw Error('Expected one provider anchor');
 entry=entry.replace(before,()=>after);
}
replaceExact("import {forwardMahmudaPage,", "import {partitionMarketplaceWhatsApp} from './marketplace-wa-bridge.ts';\nimport {forwardMahmudaPage,");
replaceExact("['rpc/alislah_ksa_arrival_reply'", "['rpc/app_marketplace_wa_dispatch','rpc/app_marketplace_identity_hold','rpc/app_marketplace_transport_receipt','rpc/app_routing_reply_receipt','rpc/app_routing_legacy_send_allowed','rpc/alislah_ksa_arrival_reply'");
replaceExact("async function deliver(job:Job,",`async function allowLegacyCustomerSend(account:string,recipient:unknown){
 if(account!=='1316430438228100')return;
 if(typeof recipient!=='string'||await db('rpc/app_routing_legacy_send_allowed','POST',{p_recipient:recipient.replace(/^\\+/,'')})!==true)throw new Failure('ROUTING_OWNER_REQUIRED',403);
}
async function deliver(job:Job,`);
replaceExact('    sent=await request(`${graph}/${job.account_id}/messages`', '    await allowLegacyCustomerSend(job.account_id,job.peer);\n    sent=await request(`${graph}/${job.account_id}/messages`');
replaceExact('send:async(account,payload)=>{const settings=await config();',"send:async(account,payload)=>{await allowLegacyCustomerSend(account,(payload as {to?:string}).to);const settings=await config();");
replaceExact('send:async(account,payload,channel)=>request(`${graph}/${account}/messages`,{method:\'POST\',headers:{Authorization:`Bearer ${await tokenForSend(account,channel)}`,\'Content-Type\':\'application/json\'},body:JSON.stringify(payload)}),', "send:async(account,payload,channel)=>{if(!channel||channel==='whatsapp')await allowLegacyCustomerSend(account,(payload as {to?:string}).to);return request(`${graph}/${account}/messages`,{method:'POST',headers:{Authorization:`Bearer ${await tokenForSend(account,channel)}`,'Content-Type':'application/json'},body:JSON.stringify(payload)});},");
replaceExact('send:(account,payload)=>request(`${graph}/${account}/messages`,{method:\'POST\',headers:{Authorization:`Bearer ${c.wa_token}`,\'Content-Type\':\'application/json\'},body:JSON.stringify(payload)}),', "send:async(account,payload)=>{await allowLegacyCustomerSend(account,(payload as {to?:string}).to);return request(`${graph}/${account}/messages`,{method:'POST',headers:{Authorization:`Bearer ${c.wa_token}`,'Content-Type':'application/json'},body:JSON.stringify(payload)});},");
replaceExact("    const status=await dispatch('status');\n    const legacy=legacyWhatsAppEnvelope(body,c);",`    const status=await dispatch('status');
    const partition=await partitionMarketplaceWhatsApp(body,status.channels,(name,args)=>db('rpc/'+name,'POST',args));
    body=partition.body;
    const legacy=legacyWhatsAppEnvelope(body,c);`);
replaceExact("    for(const receipt of receipts){const reaction=",`    for(const receipt of receipts){
      if(receipt.account_id==='1316430438228100'){
        if(await db('rpc/app_marketplace_transport_receipt','POST',{p_channel:'whatsapp',p_account:receipt.account_id,p_peer:receipt.peer,p_key:receipt.job_id||null,p_provider:receipt.provider_id,p_status:receipt.status,p_at:receipt.event_time})===true)continue;
        if(await db('rpc/app_routing_reply_receipt','POST',{p_account:receipt.account_id,p_recipient:receipt.peer,p_key:receipt.job_id||null,p_provider:receipt.provider_id,p_status:receipt.status,p_at:receipt.event_time})===true)continue;
      }
      const reaction=`);
replaceExact('    EdgeRuntime.waitUntil(drain().catch(()=>{}));\n    const mahmudaOutcome=',`    EdgeRuntime.waitUntil(drain().catch(()=>{}));
    if(partition.central)EdgeRuntime.waitUntil(request(base+'/functions/v1/marketplace-channel/drain',{method:'POST',headers:{Authorization:'Bearer '+service}}).catch(()=>{}));
    const mahmudaOutcome=`);
files.set('index.ts',entry);
for(const [local,output] of [['marketplace-wa-bridge.ts','marketplace-wa-bridge.ts'],['inbound-dispatch.ts','marketplace-inbound-dispatch.ts'],['protocol.ts','marketplace-protocol.ts']]){
 const src=await readFile(join(root,'supabase/functions/ai-channel',local),'utf8');
 files.set(output,src.replaceAll('./protocol.ts','./marketplace-protocol.ts').replaceAll('./inbound-dispatch.ts','./marketplace-inbound-dispatch.ts'));
}
await mkdir(destination,{recursive:false,mode:0o700});
for(const [name,value] of files)await writeFile(join(destination,name),value,{mode:0o600});
console.log(JSON.stringify({previousVersion:76,baseSha256:baselineHash,patchSha256:fingerprint(files),files:files.size,originalFilesChanged:['index.ts'],newFiles:[...files.keys()].filter(k=>k.startsWith('marketplace-')),verifyJwt:false}));
