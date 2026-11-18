import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const read = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const migration = read("supabase/destination-migrations/202611180001_lead_inbox.sql");
const bootSql = read("supabase/destination-migrations/project-identity/thawabet.sql");
const marker = bootSql.match(/create table lead_inbox\.installation \([\s\S]*?\n\);/)[0];
const setup = `
  create role catalog_reader;
  create schema lead_inbox;
  ${marker}
  alter table lead_inbox.installation enable row level security;
  insert into lead_inbox.installation(agency,project_ref) values('thawabet','yuiwevtkskpnadgxshoz');
  grant usage on schema lead_inbox to catalog_reader;
  grant select on lead_inbox.installation to catalog_reader;
  create function lead_inbox.existing_helper() returns int language sql as $$select 1$$;
`;

const snapshot = async (db) => (await db.query(`
  select r.oid::text as oid,r.relacl::text as table_acl,n.nspacl::text as schema_acl,
    i.singleton,i.agency,i.project_ref,
    has_function_privilege('catalog_reader','lead_inbox.existing_helper()', 'execute') as existing_helper_access
  from lead_inbox.installation i,pg_class r join pg_namespace n on r.relnamespace=n.oid
  where r.oid='lead_inbox.installation'::regclass
`)).rows;

test("fresh lead inbox retains the separate first binding step", async () => {
  const db = new PGlite();
  try {
    await db.exec(migration);
    const { rows } = await db.query("select (select count(*)::int from lead_inbox.installation) as bindings,relrowsecurity as secured from pg_class where oid='lead_inbox.installation'::regclass");
    assert.deepEqual(rows, [{ bindings: 0, secured: true }]);
    await db.exec("insert into lead_inbox.installation(agency,project_ref) values('thawabet','yuiwevtkskpnadgxshoz')");
    await assert.rejects(db.exec("insert into lead_inbox.installation(agency,project_ref) values('srp','unrelated')"));
  } finally {
    await db.close();
  }
});

test("existing project binding, relation identity, read ACL and unrelated function grants survive", async () => {
  const db = new PGlite();
  try {
    await db.exec(setup);
    const before = await snapshot(db);
    await db.exec(migration);
    assert.deepEqual(await snapshot(db), before);
    const { rows } = await db.query("select has_function_privilege('catalog_reader','lead_inbox.read_owned(uuid,text,bigint,bigint)','execute') as direct_read,(select count(*)::int from lead_inbox.staff) as staff_count");
    assert.deepEqual(rows, [{ direct_read: false, staff_count: 0 }]);
  } finally {
    await db.close();
  }
});

test("unexpected structure, access, and absent mapping abort before creating inbox tables", async () => {
  const cases = [
    ["alter table lead_inbox.installation add column extra text", "structure"],
    ["alter table lead_inbox.installation alter column singleton set default false", "structure"],
    ["alter table lead_inbox.installation drop constraint installation_check", "structure"],
    ["alter table lead_inbox.installation drop constraint installation_agency_key", "structure"],
    ["alter table lead_inbox.installation disable row level security", "structure"],
    ["create policy unreviewed on lead_inbox.installation for all using(true)", "structure"],
    ["grant update(project_ref) on lead_inbox.installation to catalog_reader", "privilege"],
    ["grant create on schema lead_inbox to catalog_reader", "privilege"],
    ["delete from lead_inbox.installation", "binding missing"],
  ];
  const db = new PGlite();
  try {
    await db.exec(setup);
    for (const [change, reason] of cases) {
      await db.exec("begin; " + change + "; savepoint changed");
      // Exercise exactly the released migration body inside the reversible fixture.
      const body = migration.replace(/\bbegin;/i, "").replace(/commit;\s*$/i, "");
      await assert.rejects(db.exec(body), new RegExp(reason, "i"));
      await db.exec("rollback to changed");
      const { rows } = await db.query("select to_regclass('lead_inbox.staff') is null as held");
      assert.deepEqual(rows, [{ held: true }]);
      await db.exec("rollback");
    }
  } finally {
    await db.close();
  }
});
