-- The existing Marketing lead trigger fires only for its signed, same-transaction intent.
with src as (select c.oid from pg_class c where c.oid=to_regclass('public.leads') and c.relkind in ('r','p')
 and c.relowner='postgres'::regrole and c.relrowsecurity
 and (select count(*) from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
   and a.attname in ('id','status','next_followup_date','assigned_to'))=4),
hook as (select t.* from pg_trigger t join src on src.oid=t.tgrelid where t.tgname='s16_marketing_lead_event')
select exists(select from src) as ready, not exists(select from hook) as absent,
 exists(select from hook t where not t.tgisinternal and t.tgenabled='O' and t.tgnargs=0 and t.tgqual is null and t.tgtype=17
   and t.tgfoid=to_regprocedure('app_private.s16_record_lead_event()')
   and array(select a.attname::text from unnest(t.tgattr) with ordinality k(num,ord)
     join pg_attribute a on a.attrelid=t.tgrelid and a.attnum=k.num order by k.ord)=array['status','next_followup_date']) as installed;
