"""Generate a read-only project-specific check of the versioned Supabase Storage catalog."""
import argparse
import json
from pathlib import Path

MANIFEST = Path(__file__).resolve().parents[2] / 'supabase/destination-migrations/storage-buckets.json'


def literal(value):
    return "'" + str(value).replace("'", "''") + "'"


def gate(company):
    catalog = json.loads(MANIFEST.read_text())
    if catalog['version'] != 1:
        raise ValueError('Unrecognized Storage manifest version')
    project = catalog['projects'][company]
    ref = literal(project['projectRef'])
    if company == 'alislah':
        # The Central database has no split-project installation registry. Its independently
        # captured cluster ID differs from the four destinations; also check the Master contract.
        identity = ('(select system_identifier::text from pg_control_system())='
                    + literal(project['sourceClusterSystemId'])
                    + " and to_regprocedure('public.app_master_access(uuid)') is not null")
    else:
        identity = ('exists(select 1 from lead_inbox.installation where singleton and agency='
                    + literal(company) + ' and project_ref=' + ref + ')')
    buckets = [{
        'id': row['id'], 'name': row['name'], 'pub': row['public'], 'bytes': row['byteLimit'],
        'mimes': row['allowedMimes'], 'capture': row['objectsAtCapture'],
    } for row in project['buckets']]
    policy = project['storageObjectsPolicies']
    return f"""-- Aggregate Storage audit for {company} / {project['projectRef']}. SQL Editor. SELECT only.
begin transaction read only;
with expected as (
 select * from jsonb_to_recordset({literal(json.dumps(buckets))}::jsonb)
 as b(id text,name text,pub boolean,bytes bigint,mimes text[],capture bigint)
), observed as (
 select b.id,b.name,b.public pub,b.file_size_limit bytes,
 case when b.allowed_mime_types is not null then array(select m from unnest(b.allowed_mime_types) m order by m collate "C") end mimes,
 coalesce(counts.n,0) n
 from storage.buckets b left join (select bucket_id,count(*) n from storage.objects group by bucket_id) counts on counts.bucket_id=b.id
), drift as (
 select coalesce(e.id,o.id) bucket,case when e.id is null then 'unexpected' when o.id is null then 'missing' else 'config_changed' end issue
 from expected e full join observed o using(id)
 where e.id is null or o.id is null or (e.name,e.pub,e.bytes,e.mimes) is distinct from (o.name,o.pub,o.bytes,o.mimes)
), expected_policies as (
 select * from jsonb_to_recordset({literal(json.dumps(policy))}::jsonb) as p(name text,sha256 text,mode text)
), observed_policies as (
 select p.policyname as name,p.permissive as mode,encode(sha256(convert_to(concat_ws(chr(31),
 p.policyname::text,p.cmd::text,array_to_string(array(select r::text from unnest(p.roles) r order by r::text collate "C"),','),
 coalesce(p.qual,chr(30)),coalesce(p.with_check,chr(30))),'UTF8')),'hex') as sha256
 from pg_policies p where p.schemaname='storage' and p.tablename='objects'
), policy_drift as (
 select coalesce(e.name,o.name) name from expected_policies e full join observed_policies o using(name)
 where e.sha256 is distinct from o.sha256 or (e.mode is not null and e.mode is distinct from o.mode)
), checks as (
 select ({identity}) as correct_project,
 coalesce((select relrowsecurity from pg_class where oid=to_regclass('storage.objects')),false) as objects_rls
) select {literal(company)} as company,{ref} as expected_project,correct_project,objects_rls,
 (correct_project and objects_rls and not exists(select 1 from drift) and not exists(select 1 from policy_drift)) as catalog_matches,
 coalesce((select jsonb_agg(to_jsonb(d) order by d.bucket) from drift d),'[]'::jsonb) as bucket_differences,
 coalesce((select jsonb_agg(name order by name) from policy_drift),'[]'::jsonb) as changed_policy_names,
 coalesce((select jsonb_agg(jsonb_build_object('bucket',e.id,'captured',e.capture,'observed',o.n) order by e.id)
  from expected e join observed o using(id) where o.n<>e.capture),'[]'::jsonb) as object_count_changes,
 (select count(*) from observed) as observed_buckets,(select coalesce(sum(n),0) from observed) as observed_objects
 from checks;
commit;
"""


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('company', choices=['alislah','thawabet','srp','mahmuda','ayman'])
    args = parser.parse_args()
    print(gate(args.company), end='')
