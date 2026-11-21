// The caller supplies a trusted postgres transaction, search_path=pg_catalog, and
// local PL/pgSQL variables target oid, shadow oid and ns name. Only create
// absent objects or compare their complete definition and effective grants.
const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
export function checkedReadObject(o,mode){
  if(!['repair','rollback'].includes(mode)||!['function','view'].includes(o.kind)
    ||! /^(lead_routing|public)\.[a-z_][a-z_0-9]*$/.test(o.name))throw Error('Invalid review object');
  const role=o.role??(o.exposed?'authenticated':null);
  if(role&&(!['authenticated','service_role'].includes(role)||o.kind!=='function'))throw Error('Invalid review role');
  const fn=o.kind==='function',id=o.name+(fn?'('+o.sig+')':''),lookup=fn?'to_regprocedure':'to_regclass';
  const command='create '+o.kind+' '+o.name;
  if(!o.ddl.startsWith(command))throw Error('Bad object prefix '+id);
  const local='pg_temp.recorded_report_expected';
  const shadow=o.ddl.replace(command,'create '+o.kind+' '+local),shadowId=local+(fn?'('+o.sig+')':'');
  // PostgreSQL deparses this session's temporary namespace using its pg_temp
  // alias. Compare the two function definitions after the first qualified name;
  // leave parameter names, all settings and every byte of the body intact.
  const equal=fn?`regexp_replace(pg_get_functiondef(shadow),'^CREATE OR REPLACE FUNCTION pg_temp(_[0-9]+)?[.]recorded_report_expected[(]',${quote('CREATE OR REPLACE FUNCTION '+o.name+'(')})=pg_get_functiondef(target)`:
    "pg_get_viewdef(target)=pg_get_viewdef(shadow) and exists(select from pg_class c where c.oid=target and c.relkind='v' and c.reloptions=array['security_invoker=true'])";
  const acl=fn?"coalesce(proacl,acldefault('f',proowner))":"coalesce(relacl,acldefault('r',relowner))";
  const owner=fn?'proowner':'relowner',cat=fn?'pg_proc':'pg_class',sqlType=fn?'function':'table';
  const rights=`(select ${owner}='postgres'::regrole and not exists(select from aclexplode(${acl}) a where a.grantee<>${owner}
      ${role?`and (a.grantee<>${quote(role)}::regrole or a.privilege_type<>'EXECUTE' or a.is_grantable)`:''})
      ${fn?['authenticated','service_role','anon'].map(r=>`and has_function_privilege(${quote(r)},target,'EXECUTE')=${r===role}`).join(' '):''}
      from ${cat} where oid=target)`;
  const create=`execute ${quote(o.ddl)};
    revoke all on ${sqlType} ${id} from public,anon,authenticated,service_role;
    ${role?'grant execute on function '+id+' to '+role+';':''}`;
  return `target:=${lookup}(${quote(id)});
  ${fn?`if exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname||'.'||p.proname=${quote(o.name)}
    and p.oid is distinct from target) then raise exception 'Unreviewed overload: ${o.name}'; end if;`:''}
  if target is null then
    ${mode==='repair'?create+" target:="+lookup+"("+quote(id)+");":mode==='rollback'?"null;":"raise notice 'Missing report object: %',"+quote(id)+";"}
  end if;
  if target is not null then
    execute ${quote(shadow)};
    shadow:=${lookup}(${quote(shadowId)});
    select nspname into strict ns from pg_namespace where oid=pg_my_temp_schema();
    if ((${equal}) and ${rights}) is not true then raise exception 'Reviewed object differs: ${id}' using errcode='55000';end if;
    drop ${o.kind} ${shadowId};
    ${mode==='rollback'?'drop '+o.kind+' '+id+';':''}
  end if;`;
}
