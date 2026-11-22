// Session helper: fills the package templates in this folder and writes the SQL files of the package.
// Run: node handoff/central-default-agency-20261121/wip/build.mjs   (pins.json is used when present)
import {readFile,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';

const here=new URL('./',import.meta.url),root=new URL('../../../',import.meta.url);
const read=(base,path)=>readFile(new URL(path,base),'utf8');
const pins=existsSync(new URL('pins.json',here))?JSON.parse(await read(here,'pins.json')):{patched:{},src:{}};

const aliases=[
  ['alislah','al islah'],['alislah','alislah'],['alislah','আল ইসলাহ'],
  ['thawabet','thawabet'],['thawabet','থাওয়াবেত'],['thawabet','থাওয়াবেট'],
  ['srp','srp'],['srp','s r p'],['srp','এসআরপি'],['srp','এস আর পি'],
  ['ayman','ayman'],['ayman','আয়মান'],['ayman','আইমান'],
  ['mahmuda','mahmuda'],['mahmuda','মাহমুদা'],
].map(([id,term])=>`    ('${id}','${term.normalize('NFC')}')`).join(',\n');

// The negation cue is the hosted one, taken byte for byte from the reviewed migration.
const handover=await read(root,'supabase/migrations/20261120113058_marketplace_requested_human_assignment.sql');
const cues=[...handover.matchAll(/raw ~\* '(\(\\m\(not\|except[^']+)'/g)].map(match=>match[1]);
if(cues.length!==1)throw new Error('hosted negation cue not found exactly once');

// The site's own labels, as SupportContact writes them into the WhatsApp message.
const contact=await read(root,'src/components/market/SupportContact.tsx');
const agencyLine='পছন্দের এজেন্সি',noPreference='পছন্দ নির্দিষ্ট করিনি';
if(!contact.includes(`t('${agencyLine}', 'Preferred agency')`)||!contact.includes(`t('${noPreference}','No preference')`))
  throw new Error('site labels changed');

const privateFunctions=['agency(text)','named(text)','names_other(text,text)','plain(jsonb,boolean,text)','campaign(jsonb)',
  'own_reference(bigint,text,text)','references_other(bigint,text)','names_hold_other(bigint,text)','supersede(bigint,text)','hold(bigint)','adoptable(bigint,boolean,boolean)','adopt(bigint,text,text,text)',
  'merge(bigint,bigint,text)','absorb(bigint,text,text,text)','allocate(bigint,text,text)','open(text,text,text,text,text,text)',
  'target(text,text,text,jsonb,text[])','saved(bigint,text)','claim(bigint,text)','inbox_ready(bigint)','trace(text)',
  'recover(integer)'].map(name=>'lead_routing.central_default_'+name);
const publicFunctions=['public.app_central_default_monitor(uuid)','public.app_central_default_override(uuid,uuid,text,bigint,bigint,text,text)'];
const rows=list=>list.map(signature=>`    ('${signature}','${pins.src[signature]||'PIN'}')`).join(',\n');

const ledgerChecks=`  -- The four ledgers have exactly the reviewed columns, whether created now or kept by an earlier removal.
  for h in select * from (values
    ('central_default_route','account,agency,enabled,unmapped_ads,adopt_holds_since,changed_at'),
    ('central_default_inquiry','conversation,agency,source,claimed_at'),
    ('central_default_recovery','conversation,attempts,errors,state,first_at,last_at,next_at,last_error'),
    ('central_default_log','id,at,request_id,conversation,action,outcome,detail,actor')
  ) v(signature,digest) loop
    if (select string_agg(a.attname::text,',' order by a.attnum) from pg_attribute a
        where a.attrelid=('lead_routing.'||h.signature)::regclass and a.attnum>0 and not a.attisdropped) is distinct from h.digest then
      raise exception 'Unexpected ledger columns: %',h.signature;
    end if;
  end loop;
  foreach t in array array['central_default_route','central_default_inquiry','central_default_recovery','central_default_log'] loop
    if not exists(select from pg_class where oid=('lead_routing.'||t)::regclass and relrowsecurity) then raise exception 'Missing RLS: %',t; end if;
    foreach who in array array['anon','authenticated','service_role'] loop
      if has_table_privilege(who,'lead_routing.'||t,'SELECT,INSERT,UPDATE,DELETE') then
        raise exception 'Unexpected private routing table grant: %, %',who,t; end if;
    end loop;
  end loop;
  foreach who in array array['anon','authenticated','service_role'] loop
    for x in select p.oid::regprocedure from pg_proc p where p.pronamespace='lead_routing'::regnamespace and p.proname like 'central_default_%' loop
      if has_function_privilege(who,x,'EXECUTE') then raise exception 'Unexpected private function grant: %, %',who,x; end if;
    end loop;
  end loop;`;

// Every Bengali literal is written as a Unicode-escape literal, so the installer is pure ASCII and can be pasted
// or transmitted without any normalisation changing its code points. '!' is the escape character; no literal uses it.
const asciiLiterals=text=>text.split('\n').map(line=>{
  if(!/[^\x00-\x7f]/.test(line))return line;
  if(line.includes('!'))throw new Error('literal contains the escape character: '+line);
  return line.replace(/'((?:[^']|'')*)'/g,(whole,body)=>{
    if(!/[^\x00-\x7f]/.test(body))return whole;
    const escaped=[...body].map(ch=>{const cp=ch.codePointAt(0);return cp<128?ch:(cp>0xffff?'!+'+cp.toString(16).padStart(6,'0'):'!'+cp.toString(16).padStart(4,'0'));}).join('');
    return "U&'"+escaped+"' UESCAPE '!'";
  });
}).join('\n');
const fill=text=>{
  let out=text.replaceAll('@@ALIASES@@',()=>aliases).replaceAll('@@NEGATION@@',()=>cues[0])
    .replaceAll('@@AGENCY_LINE_BN@@',agencyLine).replaceAll('@@NOPREF_BN@@',noPreference)
    .replaceAll('@@PRIVATE_PINS@@',()=>rows(privateFunctions)).replaceAll('@@PUBLIC_PINS@@',()=>rows(publicFunctions))
    .replaceAll('@@LEDGER_CHECKS@@',()=>ledgerChecks);
  for(const [token,digest] of Object.entries(pins.patched))out=out.replaceAll(token,digest);
  return out;
};
const targets={'install.template.sql':'02-install.sql','03-postcheck.template.sql':'03-postcheck.sql','05-rollback.template.sql':'05-rollback.sql'};
for(const [template,name] of Object.entries(targets)){
  if(!existsSync(new URL(template,here)))continue;
  const text=asciiLiterals(fill(await read(here,template)));
  if(/[^\x00-\x7f]/.test(text))throw new Error(name+': non-ASCII remains');
  const left=text.match(/@@[A-Z_]+@@/g);
  if(left)throw new Error(name+': unfilled '+[...new Set(left)].join(' '));
  await writeFile(new URL('scripts/lead-routing/central-default-agency/'+name,root),text);
  console.log('wrote',name,/'PIN'|PIN_[A-Z_]+/.test(text)?'(pins pending)':'(pinned)');
}
