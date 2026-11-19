"""Run the deployed PostgreSQL 17 Reader migrations on four disconnected synthetic fixture databases."""
import argparse
import json
from pathlib import Path
import socket
import struct
import subprocess
from tempfile import TemporaryDirectory

from project_tables import COMPANIES, create_projection

VERSION = "20261118200253_company_passport_reader_tables.sql"


class LocalDatabase:
    """Simple query protocol on the private temporary Unix socket, with no network fallback."""
    def __init__(self, directory, database):
        self.socket = socket.socket(socket.AF_UNIX)
        self.socket.connect(str(directory / ".s.PGSQL.58624"))
        self.stream = self.socket.makefile("rb")
        startup = struct.pack("!I", 196608) + b"user\0postgres\0database\0" + database.encode() + b"\0client_encoding\0UTF8\0\0"
        self.send(b"", startup)
        self.read_results()

    def send(self, kind, data):
        self.socket.sendall(kind + struct.pack("!I", len(data) + 4) + data)

    def read_results(self):
        rows = []
        error = None
        while True:
            kind = self.stream.read(1)
            if not kind:
                raise ConnectionError("Private fixture closed before completion")
            length = struct.unpack("!I", self.stream.read(4))[0]
            data = self.stream.read(length - 4)
            if kind == b"E":
                fields = {field[:1]: field[1:].decode() for field in data.split(b"\0") if field}
                error = fields[b"M"]
            elif kind == b"D":
                count, = struct.unpack_from("!H", data)
                offset, values = 2, []
                for _ in range(count):
                    size, = struct.unpack_from("!i", data, offset)
                    offset += 4
                    values.append(None if size < 0 else data[offset:offset + size].decode())
                    offset += max(size, 0)
                rows.append(values)
            elif kind == b"Z":
                if error:
                    raise RuntimeError(error)
                return rows

    def query(self, sql):
        self.send(b"Q", sql.encode() + b"\0")
        return self.read_results()

    def expect_error(self, sql, message):
        try:
            self.query(sql)
        except RuntimeError as error:
            assert message.lower() in str(error).lower(), error
            self.query("ROLLBACK; RESET ROLE")
            return
        raise AssertionError("Fixture expected a refusal")

    def close(self):
        self.stream.close()
        self.socket.close()


def exercise(directory, capture, repo, company, ref):
    db = LocalDatabase(directory, company)
    try:
        db.query("CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY); CREATE SCHEMA lead_inbox; "
                 "CREATE TABLE lead_inbox.installation(singleton boolean, agency text, project_ref text)")
        rows = json.loads((capture / f"{company}-reader-catalog.json").read_text())
        assert len(rows) == 1 and rows[0]["object_name"] == "passport_reader_files"
        db.query("\n".join(create_projection({("public", "passport_reader_files"): rows[0]})))
        db.query("ALTER DEFAULT PRIVILEGES GRANT SELECT,INSERT,UPDATE ON TABLES TO service_role")
        packages = repo / "supabase/destination-migrations" / company
        apply = (packages / VERSION).read_text()
        verify = (packages / "verify" / VERSION).read_text()
        reverse = (packages / "rollback-rehearsal" / VERSION).read_text()
        db.expect_error(apply, "binding mismatch")
        db.query(f"INSERT INTO lead_inbox.installation VALUES(true,'{company}','{ref}')")
        oid = "SELECT 'public.passport_reader_files'::regclass::oid"
        original = db.query(oid)
        db.query(apply)
        db.query(apply)
        proof = db.query(verify)
        assert len(proof) == 4 and all(row[1:] == ["t"] * 5 for row in proof)
        db.query(reverse)
        assert db.query("SELECT count(*) FROM public.passport_reader_settings") == [["0"]]
        db.query(f"INSERT INTO public.passport_reader_settings(company) VALUES('{company}')")
        assert db.query("SELECT enabled FROM public.passport_reader_settings") == [["f"]]
        db.expect_error("INSERT INTO public.passport_reader_settings(company) VALUES('alislah')", "check constraint")
        db.expect_error("UPDATE public.passport_reader_settings SET updated_by='00000000-0000-4000-8000-000000000001'", "foreign key")
        db.expect_error("SET ROLE service_role; SELECT * FROM public.passport_reader_settings", "permission denied")
        db.expect_error(reverse, "rows or sequence activity")
        assert db.query(oid) == original
        db.query("ALTER TABLE public.passport_reader_details ADD COLUMN fixture_drift boolean")
        db.expect_error(apply, "catalog drift")
        print(company, "PASS: apply/replay, 20 postconditions, disabled default, native FK, RLS/ACL, drift, rollback guards")
    finally:
        db.close()


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("postgres_bin", type=Path, help="Existing directory containing PostgreSQL 17 postgres, initdb, pg_ctl")
    cli.add_argument("capture", type=Path, help="Directory of read-only Reader table metadata exports")
    args = cli.parse_args()
    version = subprocess.check_output([args.postgres_bin / "postgres", "--version"], text=True)
    if "PostgreSQL) 17." not in version:
        cli.error("The hosted metadata signatures in this release are from PostgreSQL 17")
    repo = Path(__file__).resolve().parents[2]
    with TemporaryDirectory(dir="/tmp", prefix="pl-reader-") as temp:
        directory = Path(temp)
        command = [args.postgres_bin / "pg_ctl", "-D", directory / "data"]
        subprocess.run([args.postgres_bin / "initdb", "-D", directory / "data", "-U", "postgres", "--no-locale",
                        "--auth-local=trust", "--auth-host=reject"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(command + ["-l", directory / "server.log", "-o", f"-k {directory} -c listen_addresses='' -p 58624", "start"],
                       check=True, stdout=subprocess.DEVNULL)
        try:
            control = LocalDatabase(directory, "postgres")
            try:
                control.query("CREATE ROLE service_role")
                for company, ref in COMPANIES.items():
                    control.query("CREATE DATABASE " + company)
                    exercise(directory, args.capture, repo, company, ref)
            finally:
                control.close()
        finally:
            subprocess.run(command + ["-m", "fast", "stop"], check=True, stdout=subprocess.DEVNULL)


if __name__ == "__main__":
    main()
