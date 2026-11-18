"""Project catalog-derived agency business tables without moving data or granting access."""
import argparse
import hashlib
import json
from copy import deepcopy
from pathlib import Path

COMPANIES = {
    "thawabet": "yuiwevtkskpnadgxshoz",
    "srp": "ubeopzisaiymwguqchvm",
    "mahmuda": "pkvklrqjievifymscozs",
    "ayman": "xwrkcgiqbeksczvwqgux",
}
FILENAME = "20261118184959_company_business_tables.sql"
CATALOG = Path(__file__).with_name("table-catalog.sql")
EXCLUDE = {"user_triggers", "policies"}
SRP_PASSPORT_FIELDS = ["medical_center", "blood_group", "height", "weight", "bmi", "marital_status"]


def identifier(name):
    return '"' + name.replace('"', '""') + '"'


def literal(value):
    return "'" + value.replace("'", "''") + "'"


def qualified(schema, name):
    return f"{identifier(schema)}.{identifier(name)}"


def table_map(rows, company):
    objects = {}
    for row in rows:
        if row["schema_name"] not in (company, company + "_private") or row["kind"] == "v":
            continue
        if row["kind"] not in ("r", "S"):
            raise ValueError(f"Unsupported relation kind in {row['object_name']}")
        key = (row["schema_name"], row["object_name"])
        if key in objects:
            raise ValueError(f"Duplicate relation {key}")
        objects[key] = row
    return objects


def postgres_json(value):
    """Match PostgreSQL jsonb::text for these catalogs (booleans, strings, ints, no floats)."""
    if isinstance(value, dict):
        order = sorted(value, key=lambda key: (len(key.encode()), key.encode()))
        return "{" + ", ".join(postgres_json(k) + ": " + postgres_json(value[k]) for k in order) + "}"
    if isinstance(value, list):
        return "[" + ", ".join(postgres_json(item) for item in value) + "]"
    if isinstance(value, float):
        raise ValueError("Unexpected floating-point catalog attribute")
    return json.dumps(value, ensure_ascii=False)


def fingerprint(row):
    shape = {k: v for k, v in row["definition"].items() if k not in EXCLUDE}
    return hashlib.md5(postgres_json(shape).encode()).hexdigest()


def sequence_options(seq):
    cycle = "CYCLE" if seq["cycle"] else "NO CYCLE"
    return (f"INCREMENT BY {int(seq['increment'])} MINVALUE {int(seq['min'])} "
            f"MAXVALUE {int(seq['max'])} START WITH {int(seq['start'])} CACHE {int(seq['cache'])} {cycle}")


def column_sql(col, identity_seq=None):
    if (col["type_schema"] != "pg_catalog" or not col["local"] or col["inherited"]
            or col["generated"] or col["collation"]):
        raise ValueError(f"Column needs explicit review: {col['name']}")
    parts = [identifier(col["name"]), col["type"]]
    if col["identity"]:
        if not identity_seq or col["default"] or col["identity"] not in ("a", "d"):
            raise ValueError(f"Unresolved identity for {col['name']}")
        seqname, opts = identity_seq
        mode = "ALWAYS" if col["identity"] == "a" else "BY DEFAULT"
        parts += [f"GENERATED {mode} AS IDENTITY (SEQUENCE NAME {seqname} {sequence_options(opts)})"]
    elif col["default"] is not None:
        parts += ["DEFAULT", col["default"]]
    if col["not_null"]:
        parts.append("NOT NULL")
    return " ".join(parts)


def create_projection(src):
    sql, ownership, identity, checks, foreign_keys, indexes = [], [], {}, [], [], []
    for schema in sorted({key[0] for key in src}):
        sql.append(f"CREATE SCHEMA IF NOT EXISTS {identifier(schema)};")
    for (schema, name), row in sorted(src.items()):
        if row["kind"] != "S":
            continue
        seq = row["definition"]["sequence"]
        owner = seq["ownership"]
        relation = qualified(schema, name)
        if owner and owner["dependency"] == "i":
            identity[(owner["schema"], owner["table"], owner["column"])] = (relation, seq)
            continue
        sql.append(f"CREATE SEQUENCE {relation} AS {seq['type']} {sequence_options(seq)};")
        if owner:
            if owner["dependency"] != "a":
                raise ValueError("Unexpected serial ownership")
            parent = qualified(owner["schema"], owner["table"])
            ownership.append(f"ALTER SEQUENCE {relation} OWNED BY {parent}.{identifier(owner['column'])};")
    for (schema, name), row in sorted(src.items()):
        if row["kind"] != "r":
            continue
        d = row["definition"]
        if (d["access_method"] != "heap" or d["options"] or d["parents"] or d["partition"]
                or d["persistence"] != "p" or d["replica_identity"] != "d" or d["tablespace"]
                or d["schema_types"] or not d["rls"]):
            raise ValueError(f"Unsupported table attributes for {schema}.{name}")
        table = qualified(schema, name)
        cols = [column_sql(c, identity.pop((schema, name, c["name"]), None)) for c in d["columns"]]
        sql.append(f"CREATE TABLE {table} (\n  " + ",\n  ".join(cols) + "\n);")
        sql.append(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;")
        if d["force_rls"]:
            sql.append(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY;")
        for con in d["constraints"] or []:
            if con["kind"] not in ("u", "p", "f", "c") or con["parent"] or not con["validated"]:
                raise ValueError(f"Unsupported constraint {con['name']}")
            if con["index_name"] and con["index_name"] != con["name"]:
                raise ValueError(f"Backing index name differs for {con['name']}")
            stmt = f"ALTER TABLE {table} ADD CONSTRAINT {identifier(con['name'])} {con['definition']};"
            (foreign_keys if con["kind"] == "f" else checks).append(stmt)
        for idx in d["indexes"] or []:
            if not idx["valid"] or not idx["ready"] or idx["clustered"] or idx["replica"]:
                raise ValueError(f"Unsupported index state for {idx['name']}")
            if not idx["constraint"]:
                indexes.append(idx["definition"] + ";")
    if identity:
        raise ValueError("Unmatched source identity sequences")
    return sql + ownership + checks + foreign_keys + indexes


def srp_additions(src, original):
    if src.keys() != original.keys():
        raise ValueError("SRP relation drift requires a new review")
    post = deepcopy(original)
    pair = ("srp", "passport_list")
    cols = post[pair]["definition"]["columns"]
    source_cols = src[pair]["definition"]["columns"]
    new = source_cols[len(cols):]
    if cols != source_cols[:len(cols)] or [c["name"] for c in new] != SRP_PASSPORT_FIELDS:
        raise ValueError("SRP passport baseline or additive fields differ")
    clauses = []
    for c in new:
        if c["not_null"] or c["default"] or c["type"] != "text" or c["identity"]:
            raise ValueError(f"Unsafe additive change to {c['name']}")
        clauses.append("ADD COLUMN " + column_sql(c))
    cols.extend(new)
    pair = ("srp_private", "delivery_ledger")
    old_indexes = post[pair]["definition"]["indexes"]
    source_indexes = src[pair]["definition"]["indexes"]
    add = [i for i in source_indexes if i not in old_indexes]
    if len(add) != 1 or add[0]["name"] != "hourly_delivery_message_idx" or add[0]["constraint"]:
        raise ValueError("Unexpected SRP ledger index difference")
    post[pair]["definition"]["indexes"] = sorted(old_indexes + add, key=lambda i: i["name"])
    return post, ["ALTER TABLE srp.passport_list\n  " + ",\n  ".join(clauses) + ";", add[0]["definition"] + ";"]


def expectation(src, pre, post):
    values = []
    for (schema, name), row in sorted(src.items()):
        before = literal(fingerprint(pre[(schema, name)])) if (schema, name) in pre else "NULL"
        after = literal(fingerprint(post[(schema, name)]))
        values.append(f"({literal(schema)}, {literal(name)}, {literal(row['kind'])}, {before}, {after})")
    return ",\n".join(values)


def apply_sql(company, ref, src, pre, post, statements):
    schemas = ", ".join(literal(s) for s in (company, company + "_private"))
    query = CATALOG.read_text().split("WITH scope AS", 1)[1].split("\nCOMMIT;", 1)[0].strip().rstrip(";")
    start = query.index("WHERE ns.nspname IN (")
    end = query.index("\n", start)
    query = query[:start] + f"WHERE ns.nspname IN ({schemas})" + query[end:]
    body = "\n".join(statements)
    restrict_privileges = ""
    verify_acl = ""
    if not pre:
        restrict_privileges = """
-- Revoke default ACLs only on the newly created relations. Keep owners and namespace ACLs.
FOR grant_row IN
   SELECT c.oid::regclass AS target, c.relkind, a.grantee
   FROM pg_temp.business_expected e JOIN pg_namespace n ON n.nspname=e.ns
   JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.obj
   CROSS JOIN LATERAL aclexplode(c.relacl) a
   WHERE a.grantee <> c.relowner GROUP BY c.oid,c.relkind,a.grantee
LOOP
   EXECUTE format('REVOKE ALL ON %s %s FROM %s',
     CASE WHEN grant_row.relkind='S' THEN 'SEQUENCE' ELSE 'TABLE' END,
     grant_row.target, CASE WHEN grant_row.grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(grant_row.grantee)) END);
END LOOP;"""
        verify_acl = """
IF EXISTS (
   SELECT FROM pg_temp.business_expected e JOIN pg_namespace n ON n.nspname=e.ns
   JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.obj
   CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE a.grantee<>c.relowner
) THEN RAISE EXCEPTION 'Unexpected non-owner relation grant'; END IF;"""
    return f"""-- Generated from a reviewed, metadata-only paired catalog export by project_tables.py.
-- Browser project {company} / {ref}. The transaction aborts on a wrong project or unknown baseline.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '3s';
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM lead_inbox.installation
     WHERE singleton AND agency={literal(company)} AND project_ref={literal(ref)})
  THEN RAISE EXCEPTION 'Destination project binding mismatch: {company}'; END IF;
END $guard$;
CREATE TEMP TABLE business_expected(ns text,obj text,kind text,prior text,desired text,
   PRIMARY KEY(ns,obj)) ON COMMIT DROP;
INSERT INTO pg_temp.business_expected VALUES
{expectation(src, pre, post)};
CREATE TEMP VIEW business_actual AS
WITH catalog AS (
WITH scope AS {query}
)
SELECT schema_name AS ns, object_name AS obj,kind,md5((definition - 'user_triggers' - 'policies')::text) AS sig FROM catalog;
DO $projection$
DECLARE before_matches boolean; after_matches boolean; mismatched text; grant_row record;
BEGIN
  SELECT bool_and(a.sig IS NOT DISTINCT FROM e.prior AND (a.kind=e.kind OR a.kind IS NULL)),
         bool_and(a.sig IS NOT DISTINCT FROM e.desired AND a.kind=e.kind)
    INTO before_matches,after_matches FROM pg_temp.business_expected e
    LEFT JOIN pg_temp.business_actual a USING(ns,obj);
  IF NOT COALESCE(after_matches,false) THEN
    IF NOT COALESCE(before_matches,false) THEN
      SELECT string_agg(e.ns||'.'||e.obj, ', ' ORDER BY e.ns,e.obj) INTO mismatched
      FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
      WHERE a.sig IS DISTINCT FROM e.prior OR (a.kind IS NOT NULL AND a.kind<>e.kind);
      RAISE EXCEPTION 'Catalog drift; preserved target. Baseline mismatch on %',mismatched;
    END IF;
{body}
{restrict_privileges}
  END IF;
  SELECT string_agg(e.ns||'.'||e.obj, ', ' ORDER BY e.ns,e.obj) INTO mismatched
  FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
  WHERE a.sig IS DISTINCT FROM e.desired OR a.kind IS DISTINCT FROM e.kind;
  IF mismatched IS NOT NULL THEN RAISE EXCEPTION 'Projection postcondition failed on %',mismatched; END IF;
{verify_acl}
END $projection$;
DROP VIEW pg_temp.business_actual;
COMMIT;
"""


def protected_reversal(company, sql, src):
    """Generate a rollback-only rehearsal; operator can commit the exact reviewed reversal."""
    header = sql.split("DO $projection$", 1)[0]
    before = """
  SELECT NOT EXISTS (SELECT FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
    WHERE a.sig IS DISTINCT FROM e.prior OR (a.kind IS NOT NULL AND a.kind<>e.kind)) INTO at_baseline;"""
    after = """
  SELECT string_agg(e.ns||'.'||e.obj, ', ' ORDER BY e.ns,e.obj) INTO mismatched
  FROM pg_temp.business_expected e LEFT JOIN pg_temp.business_actual a USING(ns,obj)
  WHERE a.sig IS DISTINCT FROM e.desired OR a.kind IS DISTINCT FROM e.kind;
  IF mismatched IS NOT NULL THEN RAISE EXCEPTION 'Reversal held on catalog drift: %',mismatched; END IF;"""
    if company == "srp":
        tables = ["srp.passport_list", "srp_private.delivery_ledger"]
        nonempty = " OR ".join(identifier(c) + " IS NOT NULL" for c in SRP_PASSPORT_FIELDS)
        safety = f"""
  IF EXISTS (SELECT FROM srp.passport_list WHERE {nonempty})
  THEN RAISE EXCEPTION 'Reversal held: a new SRP attribute has a saved value'; END IF;"""
        drops = "DROP INDEX srp_private.hourly_delivery_message_idx RESTRICT;\n  ALTER TABLE srp.passport_list " + ", ".join(
            "DROP COLUMN " + identifier(c) + " RESTRICT" for c in SRP_PASSPORT_FIELDS) + ";"
    else:
        tables = [qualified(s,n) for (s,n),r in sorted(src.items()) if r["kind"]=="r"]
        safety = """
  IF EXISTS (SELECT FROM pg_temp.business_expected e JOIN pg_namespace n ON n.nspname=e.ns
    JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.obj
    WHERE EXISTS (SELECT FROM aclexplode(c.relacl) a WHERE a.grantee<>c.relowner)
       OR EXISTS (SELECT FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal)
       OR EXISTS (SELECT FROM pg_policy p WHERE p.polrelid=c.oid)
       OR EXISTS (SELECT FROM pg_publication_rel p WHERE p.prrelid=c.oid))
  THEN RAISE EXCEPTION 'Reversal held: downstream grants, triggers, policies or publication membership'; END IF;
  FOR r IN SELECT e.ns,e.obj,e.kind,s.seqstart,s.seqcache FROM pg_temp.business_expected e
       JOIN pg_namespace n ON n.nspname=e.ns JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.obj
       LEFT JOIN pg_sequence s ON s.seqrelid=c.oid ORDER BY e.ns,e.obj
  LOOP
    IF r.kind='r' THEN
      EXECUTE format('SELECT EXISTS (SELECT FROM %I.%I LIMIT 1)',r.ns,r.obj) INTO used;
    ELSE
      -- Serialize direct sequence users as well as table writers until the transaction finishes.
      EXECUTE format('ALTER SEQUENCE %I.%I CACHE %s',r.ns,r.obj,r.seqcache);
      EXECUTE format('SELECT is_called OR last_value<>$1 FROM %I.%I',r.ns,r.obj) INTO used USING r.seqstart;
    END IF;
    IF used THEN RAISE EXCEPTION 'Reversal held: rows or sequence activity in %.%',r.ns,r.obj; END IF;
  END LOOP;"""
        drops = "DROP TABLE " + ", ".join(tables) + " RESTRICT;"
        free_sequences = [qualified(s,n) for (s,n),r in sorted(src.items())
                    if r["kind"]=="S" and not r["definition"]["sequence"]["ownership"]]
        if free_sequences:
            drops += "\n  DROP SEQUENCE " + ", ".join(free_sequences) + " RESTRICT;"
    locks = "LOCK TABLE " + ", ".join(tables) + " IN ACCESS EXCLUSIVE MODE NOWAIT;"
    return (f"-- PROTECTED REVERSAL REHEARSAL for {company}. Ends in ROLLBACK. See TABLE-PROJECTION-RECOVERY.md.\n"
            + header + f"""DO $reverse$
DECLARE at_baseline boolean; mismatched text; used boolean; r record;
BEGIN
{before}
  IF at_baseline THEN RETURN; END IF;
{after}
  {locks}
{after}
{safety}
  {drops}
{before}
  IF NOT at_baseline THEN RAISE EXCEPTION 'Reversal failed structural baseline check'; END IF;
END $reverse$;
DROP VIEW pg_temp.business_actual;
ROLLBACK;
""")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("capture", type=Path, help="Directory containing verified-projects.json and five table exports")
    parser.add_argument("destination", type=Path, help="Output root for per-project SQL")
    parser.add_argument("--post", action="store_true", help="Compare the independently exported *-tables-post.json")
    args = parser.parse_args()
    load = lambda path: json.loads((args.capture / path).read_text())
    verified = {p["company"]: p["ref"] for p in load("verified-projects.json")}
    source = load("alislah-tables-pre.json")
    if verified.get("alislah") != "qxuxaymcsrjpzjserwzd":
        raise ValueError("Reference source project binding mismatch")
    summary = {}
    for company, ref in COMPANIES.items():
        if verified.get(company) != ref:
            raise ValueError(f"Verified destination association differs: {company}")
        src = table_map(source, company)
        pre = table_map(load(f"{company}-tables-pre.json"), company)
        if not src:
            raise ValueError(f"Reference has no relations: {company}")
        if company == "srp":
            post, stmts = srp_additions(src, pre)
        else:
            if pre:
                raise ValueError(f"Unexpected pre-existing relation on {company}; review required")
            post, stmts = src, create_projection(src)
        summary[company] = {
            "tables": sum(row["kind"] == "r" for row in src.values()),
            "sequences": sum(row["kind"] == "S" for row in src.values()),
            "constraints": sum(len(row["definition"]["constraints"] or []) for row in src.values()),
            "indexes_including_constraints": sum(len(row["definition"]["indexes"] or []) for row in src.values()),
            "source_views_outside_table_bundle": [r["object_name"] for r in source
                  if r["kind"] == "v" and r["schema_name"] in (company, company + "_private")],
            "retained_target_structural_drift": [f"{s}.{n}" for (s,n),r in src.items()
                if fingerprint(post[(s,n)]) != fingerprint(r)],
        }
        if args.post:
            actual = table_map(load(f"{company}-tables-post.json"), company)
            mismatch = [f"{s}.{n}" for (s,n),r in post.items() if (s,n) not in actual
                    or actual[(s,n)]["kind"]!=r["kind"] or fingerprint(actual[(s,n)])!=fingerprint(r)]
            access_changes = {}
            for key in sorted(post.keys() & actual.keys()):
                observed = actual[key]["definition"]
                baseline = pre[key]["definition"] if key in pre else {}
                for attribute in ("user_triggers", "policies"):
                    old = set(baseline.get(attribute) or [])
                    new = set(observed[attribute] or [])
                    if old != new:
                        relation = ".".join(key)
                        access_changes.setdefault(relation, {})[attribute] = {
                            "missing_baseline": sorted(old - new),
                            "added": sorted(new - old),
                        }
            summary[company]["trigger_policy_name_changes"] = access_changes
            summary[company]["post_mismatch"] = mismatch
            summary[company]["post_extra_preserved"] = sorted(f"{s}.{n}" for (s,n) in actual.keys()-post.keys())
        else:
            directory = args.destination / company
            directory.mkdir(parents=True,exist_ok=True)
            sql = apply_sql(company, ref, src, pre, post, stmts)
            (directory / FILENAME).write_text(sql)
            summary[company]["sql_sha256"] = hashlib.sha256(sql.encode()).hexdigest()
            recovery = directory / "rollback-rehearsal"
            recovery.mkdir(exist_ok=True)
            reverse = protected_reversal(company, sql, src)
            (recovery / FILENAME).write_text(reverse)
            summary[company]["rollback_rehearsal_sha256"] = hashlib.sha256(reverse.encode()).hexdigest()
    print(json.dumps(summary, indent=2))
    if args.post and any(
        info["post_mismatch"] or any(
            change["missing_baseline"] for changes in info["trigger_policy_name_changes"].values()
            for change in changes.values()
        ) for info in summary.values()
    ):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
