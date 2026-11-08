// Default is local validation only. Production writes require explicit --apply
// and --confirm-project=<exact project ref>, after the combined release gate.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
const args=process.argv.slice(2),manifestArg=args.find(x=>x.startsWith('--manifest='));
if(!manifestArg)throw Error('MANIFEST_REQUIRED');
const data=JSON.parse(await readFile(manifestArg.slice(11),'utf8'));
if(!Array.isArray(data.records)||data.records.length<1||data.records.length>100||!Array.isArray(data.sources))throw Error('INVALID_MANIFEST');
const uuid=hex=>`${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
const batch=uuid(createHash('sha256').update('alislah:representative-legacy:2026-10-31').digest('hex'));
const seen=new Set(),items=[];
for(const row of data.records){
 if(!/^[A-Z0-9]{6,15}$/.test(row.passport_no)||seen.has(row.passport_no)||typeof row.name!=='string'||!row.name.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(row.estimated_medical_date)||row.medical_date_is_estimated!==true)throw Error('INVALID_INTAKE_ROW');seen.add(row.passport_no);
 const source=data.sources.find(s=>s.image===row.source_image);if(!source)throw Error('SOURCE_MISSING');
 const bytes=await readFile(source.source),sha=createHash('sha256').update(bytes).digest('hex');
 if(bytes.length>5242880||bytes[0]!==255||bytes[1]!==216||sha!==source.sha256)throw Error('SOURCE_FILE_CHANGED');
 items.push({bytes,row:{name:row.name,passportNo:row.passport_no,estimatedMedicalDate:row.estimated_medical_date,filePath:`alislah/${batch}/${uuid(sha)}`,fileSize:bytes.length,fileSha256:sha}});
}
if(!args.includes('--apply')){console.log(JSON.stringify({mode:'validation_only',records:items.length,uniquePassports:seen.size,productionWrites:0}));process.exit(0);}
const url=process.env.SUPABASE_URL??process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!url||!key)throw Error('SERVER_CREDENTIALS_REQUIRED');
const host=new URL(url);if(host.protocol!=='https:'||!host.hostname.endsWith('.supabase.co')||args.find(x=>x.startsWith('--confirm-project='))?.slice(18)!==host.hostname.split('.')[0])throw Error('PROJECT_CONFIRMATION_MISMATCH');
const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}),bucket=client.storage.from('medical-representative-private');
for(const {row,bytes}of items){
 const result=await bucket.upload(row.filePath,bytes,{contentType:'image/jpeg',upsert:false});
 // Existing immutable objects are safe only when their downloaded bytes match.
 if(result.error&&!['409','400'].includes(String(result.error.statusCode)))throw Error('PRIVATE_UPLOAD_FAILED');
 const saved=await bucket.download(row.filePath);if(saved.error||!saved.data||createHash('sha256').update(new Uint8Array(await saved.data.arrayBuffer())).digest('hex')!==row.fileSha256)throw Error('PRIVATE_FILE_VERIFICATION_FAILED');
}
const result=await client.rpc('app_medical_representative_legacy_import',{p_rows:items.map(x=>x.row)});
if(result.error)throw Error('ISOLATED_IMPORT_NOT_CONFIRMED');
console.log(JSON.stringify({mode:'isolated_import',inserted:result.data,records:items.length,paymentWrites:0,passportWrites:0,messageSends:0}));
