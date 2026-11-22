-- Emergency rollback of reader capability only. Disable the THAWABET snapshot
-- web selector first. Keep the archive, historical versions, review evidence and all writes.
begin;
set local lock_timeout='3s';
select thawabet_inbox_copy.assert_private();
update thawabet_snapshot.release set enabled_until=null where enabled_until is not null;
revoke execute on function public.thawabet_snapshot_readonly(uuid,text,text,text,jsonb) from service_role;
notify pgrst,'reload schema';
commit;
