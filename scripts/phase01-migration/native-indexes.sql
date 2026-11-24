-- External indexes introduced by stage 10. Private Sprint relation indexes are in authority.sql.
with expected(parent,index_name,keys,predicate) as (values
 ('lead_routing.audit','s17_routing_agency_time',array['agency','created_at','id'],null::text),
 ('lead_routing.audit','s17_routing_time',array['created_at','id'],null),
 ('lead_routing.audit','s17_routing_version',array['conversation','version','agency'],null),
 ('app_private.operations_work_audit','s17_operations_agency_time',array['company','created_at','id'],null),
 ('app_private.operations_work_audit','s17_operations_time',array['created_at','id'],null),
 ('lead_routing.official_meta_reply','s17_meta_request_time',array['created_at','thread'],null),
 ('lead_routing.official_meta_reply','s17_meta_accepted_time',array['accepted_at','thread'],'(accepted_at IS NOT NULL)'),
 ('lead_routing.official_meta_reply','s17_meta_provider_message',array['provider_id','thread'],'(provider_id IS NOT NULL)'),
 ('lead_routing.official_meta_event','s17_meta_receipt_time',array['received_at','account','peer'],'(kind = ''receipt''::text)'),
 ('lead_routing.marketplace_sla_notice','s17_notice_agency_time',array['agency','opened_at','id'],null)
), found as (
 select e.*,c.oid as parent_oid,c.relkind,c.relowner,c.relrowsecurity,
 to_regclass(split_part(parent,'.',1)||'.'||index_name) as index_oid
 from expected e left join pg_class c on c.oid=to_regclass(parent)
)
select bool_and(coalesce(relkind in ('r','p') and relowner='postgres'::regrole and relrowsecurity and
  not exists(select from unnest(keys||case when parent='lead_routing.official_meta_event' then array['kind'] else array[]::text[] end) k where not exists(select from pg_attribute a
      where a.attrelid=f.parent_oid and a.attnum>0 and not a.attisdropped and a.attname=k)) and
  not exists(select from unnest(array['anon','authenticated']) r where has_table_privilege(r,parent_oid,'INSERT,UPDATE,DELETE,TRUNCATE')
      or has_any_column_privilege(r,parent_oid,'INSERT,UPDATE')),false)) as ready,
 bool_and(index_oid is null) as absent,
 bool_and(exists(select from pg_index i join pg_class idx on idx.oid=i.indexrelid join pg_am am on am.oid=idx.relam
    where i.indexrelid=f.index_oid and i.indrelid=f.parent_oid and i.indisready and i.indisvalid and not i.indisunique
      and am.amname='btree' and i.indexprs is null and i.indnkeyatts=cardinality(f.keys) and i.indnatts=i.indnkeyatts
      and array(select a.attname::text from unnest(i.indkey) with ordinality k(num,ord)
          join pg_attribute a on a.attrelid=i.indrelid and a.attnum=k.num order by k.ord)=f.keys
      and not exists(select from unnest(i.indoption) o where o<>0)
      and not exists(select from unnest(i.indclass) o join pg_opclass oc on oc.oid=o where not oc.opcdefault)
      and pg_get_expr(i.indpred,i.indrelid) is not distinct from f.predicate)) as installed
from found f;
