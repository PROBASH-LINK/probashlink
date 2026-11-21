// Emits standalone SQL for review in Central. No network or project credentials.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {recordedStaffInboxSql,routine} from './build-recorded-staff-inbox.mjs';

const source=name=>readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8');
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const md5=s=>createHash('md5').update(s).digest('hex');
const pin=(id,role,hash)=>`if not exists(select from pg_proc p where p.oid=to_regprocedure(${quote(id)})
  and p.proowner='postgres'::regrole and p.prosecdef and md5(pg_get_functiondef(p.oid))=${quote(hash)}
  and not exists(select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee<>p.proowner
    and (a.grantee<>'${role}'::regrole or a.privilege_type<>'EXECUTE' or a.is_grantable))
  and has_function_privilege('${role}',p.oid,'EXECUTE') and not has_function_privilege('anon',p.oid,'EXECUTE')
  and not has_function_privilege('${role==='authenticated'?'service_role':'authenticated'}',p.oid,'EXECUTE'))
  then raise exception 'Existing reply authority differs: ${id}' using errcode='55000';end if;`;
// Exact November 21 Central observations with search_path=pg_catalog. Never replace these functions.
const authorities=[
  ['public.app_marketplace_channel_settings()','service_role','fe7853b4ebc5f03b57d188e4df404d11'],
  ['public.app_marketplace_contact_reply_finish(uuid,text)','service_role','034223695086b31be0d7900f520df0a7'],
  ['public.app_marketplace_page_reply_finish(uuid,text)','service_role','4a6a73eb4286893cbc475a8178cec896'],
  ['public.app_routing_finish_reply(uuid,text)','service_role','c7d97e430c685310d5ce09bbf257110b'],
  ['public.app_marketplace_contact_reply(text,bigint,uuid,text)','authenticated','8b627336981ee76251107874661d1c7c'],
  ['public.app_marketplace_reply_identity(bigint)','authenticated','586e359cca6811306fdd689673957f9b'],
  ['public.app_marketplace_staff_reply(text,bigint,uuid,text)','authenticated','367ea9561e8332d457dbde157678a770'],
  ['public.app_marketplace_staff_scope(text,bigint,bigint)','authenticated','d43512a06b49d41454b9ff2796b17d79'],
];
// Full signatures, argument names/defaults, volatility, security settings and body from the tested native PG17 catalog.
const reviewedDefinitions={
  app_marketplace_work_inbox:'ae9e71d37fcb9bbb16b8cc7f93b82bd4',
  app_marketplace_inbox_detail:'d5a292dd1ee95be07f7453ffadfc0f1f',
  app_marketplace_prepare_inbox_reply:'a1f78cca49f99dfab9d0ae3855597de6',
  app_marketplace_staff_can_dispatch:'09ffedee532f05ea60dd3792282815f3',
  app_phase4_finish_staff_reply:'cbae8151f6a0d36851a37d7aae87e492',
  recorded_consent_write_lock:'eacf01b4610d7787f02a02d7c9c7889f',
  recorded_staff_reply_stop:'374f27fd0fc29346aa70d6d939e6f810',
  reply_inbox_staff:'230b5e306d80167a2715c09ec736ca6d',
  reply_inbox_routes:'33fb2c0f773082118b7b9d9beee5f23c',
  reply_inbox_request_key:'fe75555de5855c47a8a01aef61561efb',
};
export async function marketplaceReplyInboxSql(mode){
  const own=await readFile(new URL('marketplace-reply-inbox.sql',import.meta.url),'utf8');
  const gates=await source('20261121005100_phase3_staff_dispatch.sql');
  const finalName='public.app_marketplace_staff_can_dispatch';
  const ddl=routine(gates,finalName).ddl;
  const needle='  source_channel := owner.channel;';
  if(ddl.split(needle).length!==2)throw Error('Review canonical Staff dispatch gate');
  // Older Central proves native official WhatsApp consent. Keep the canonical
  // reservation/digest checks and require today's verified directory subject.
  const final=ddl.replace(needle,`  if (p_route=any(lead_routing.reply_inbox_routes(p_id))) is not true
    or lead_routing.reply_inbox_staff(owner.agency) is distinct from owner.staff then return false; end if;
${needle}`);
  const objects=[
    ['lead_routing.reply_inbox_staff','text'],
    ['lead_routing.reply_inbox_routes','bigint'],
    ['lead_routing.reply_inbox_request_key',''],
    ['public.app_marketplace_work_inbox','text,text,text,text,text,bigint,bigint,boolean','authenticated'],
    ['public.app_marketplace_inbox_detail','text,text,bigint,timestamptz,text,bigint','authenticated'],
    ['public.app_marketplace_prepare_inbox_reply','text,bigint,bigint,uuid,text,boolean','authenticated'],
    [finalName,'bigint,uuid,text,text','authenticated'],
  ].map(([name,sig,role])=>({name,sig,role,kind:'function',ddl:name===finalName?final:routine(own,name).ddl}));
  const deps=[
    ['20261120235900_marketplace_communication_monitoring.sql','public.app_marketplace_inquiry_activity','text,bigint','authenticated'],
    ['20261120030000_marketplace_customer_identity.sql','public.app_marketplace_customer_profile','text,bigint,bigint','authenticated'],
    ['20261119232000_central_marketplace_catalog.sql','lead_routing.marketplace_member_role','text,text,uuid',null],
  ];
  const checks=authorities.map(args=>pin(...args));
  for(const [file,name,sig,role] of deps){
    const r=routine(await source(file),name),id=name+'('+sig+')';
    checks.push(`if not exists(select from pg_proc p where p.oid=to_regprocedure(${quote(id)}) and p.proowner='postgres'::regrole
      and p.prosecdef=${/security definer/i.test(r.ddl)} and md5(p.prosrc)=${quote(md5(r.body))}
      and not has_function_privilege('anon',p.oid,'EXECUTE') and not has_function_privilege('service_role',p.oid,'EXECUTE')
      and has_function_privilege('authenticated',p.oid,'EXECUTE')=${role==='authenticated'})
      then raise exception 'Scoped inbox prerequisite differs: ${id}' using errcode='55000';end if;`);
  }
  checks.push(`if not exists(select from pg_class c where c.oid=to_regclass('lead_routing.recorded_report_facts') and
    c.relowner='postgres'::regrole and c.relkind='v' and c.reloptions=array['security_invoker=true'] and
    md5(pg_get_viewdef(c.oid))='535650a4addc8e7743a29e00eea9d1f1' and not exists(select from
    aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee<>c.relowner))
    then raise exception 'Installed recorded report facts differ' using errcode='55000';end if;`);
  checks.push(`if not exists(select from pg_proc p where p.oid=to_regprocedure('lead_routing.recorded_report_followup_flags(boolean,text,timestamptz,timestamptz)')
    and p.proowner='postgres'::regrole and md5(pg_get_functiondef(p.oid))='5bfacf14202db77288211a389548b7e2'
    and not exists(select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee<>p.proowner))
    then raise exception 'Installed report follow-up flags differ' using errcode='55000';end if;`);
  const protectedNames=['conversation','agency','staff','marketplace_inquiry','marketplace_staff_reply','marketplace_contact_staff_reply',
    'marketplace_contact_link','marketplace_consent','marketplace_customer_identity','marketplace_transport_attempt','send_attempt'];
  for(const n of protectedNames)checks.push(`if not exists(select from pg_class c where c.oid=to_regclass('lead_routing.${n}')
    and c.relkind='r' and c.relowner='postgres'::regrole and c.relrowsecurity and not exists(select from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee<>c.relowner))
    then raise exception 'Untrusted reply storage: ${n}' using errcode='55000';end if;`);
  const retained=await readFile(new URL('recorded-staff-inbox.sql',import.meta.url),'utf8');
  const finish=await source('20261121006000_phase4_inquiry_facts.sql');
  const verify=[...objects,
    ...['recorded_consent_write_lock','recorded_staff_reply_stop'].map(n=>({name:'lead_routing.'+n,sig:'',ddl:routine(retained,'lead_routing.'+n).ddl})),
    {name:'public.app_phase4_finish_staff_reply',sig:'text,uuid,text,timestamptz',role:'service_role',ddl:routine(finish,'public.app_phase4_finish_staff_reply').ddl}];
  for(const o of verify){
    const id=o.name+'('+o.sig+')';
    checks.push(`if exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname||'.'||p.proname=${quote(o.name)}
      and (p.oid is distinct from to_regprocedure(${quote(id)}) or p.proowner<>'postgres'::regrole or md5(pg_get_functiondef(p.oid))<>${quote(reviewedDefinitions[o.name.split('.')[1]])}
      or p.prosecdef<>${/security definer/i.test(o.ddl)} or has_function_privilege('anon',p.oid,'EXECUTE')
      or has_function_privilege('authenticated',p.oid,'EXECUTE')<>${o.role==='authenticated'}
      or has_function_privilege('service_role',p.oid,'EXECUTE')<>${o.role==='service_role'}
      or exists(select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee<>p.proowner
        ${o.role?`and (a.grantee<>'${o.role}'::regrole or a.privilege_type<>'EXECUTE' or a.is_grantable)`:''})))
      then raise exception 'Existing scoped function differs: ${id}' using errcode='55000';end if;`);
  }
  return recordedStaffInboxSql(mode,{marker:'probashlink:assigned-whatsapp-inbox:v1',omit:['public.app_marketplace_recorded_inbox',finalName],
    objects,checks:checks.join('\n'),triggers:['marketplace_staff_reply','marketplace_contact_staff_reply']
      .map(t=>[t,'reply_inbox_request_key','reply_inbox_request_key',7])});
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  process.stdout.write(await marketplaceReplyInboxSql(process.argv[2]));
