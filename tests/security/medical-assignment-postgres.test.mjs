import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const pgBin = process.env.PROBASH_TEST_PG_BIN;
const pgClient = process.env.PROBASH_TEST_PG_CLIENT;
test(
  'native PostgreSQL serializes same-order retries and concurrent capacity reservations',
  {
    skip: !(pgBin && pgClient) && 'Requires local PostgreSQL binaries and pg client',
  },
  async () => {
    const { Client } = (await import(pathToFileURL(pgClient))).default;
    const dir = await mkdtemp('/tmp/pl-assignment-pg-');
    const data = join(dir, 'db'),
      sock = join(dir, 'sock'),
      passfile = join(dir, 'pass');
    const password = randomBytes(24).toString('hex');
    const run = (command, args) =>
      execFileSync(join(pgBin, command), args, {
        env: { PATH: '/usr/bin:/bin', LC_ALL: 'C', TZ: 'UTC' },
        timeout: 30_000,
      });
    const clients = [];
    let started = false;
    try {
      await mkdir(sock, { mode: 0o700 });
      await writeFile(passfile, password + '\n', { mode: 0o600 });
      run('initdb', [
        '-D',
        data,
        '-U',
        'fixture',
        '--no-locale',
        '--encoding=UTF8',
        '--auth-host=reject',
        '--auth-local=scram-sha-256',
        '--pwfile=' + passfile,
      ]);
      await rm(passfile);
      await writeFile(
        join(data, 'postgresql.auto.conf'),
        `listen_addresses=''\nunix_socket_directories='${sock}'\nunix_socket_permissions=0700\n`,
      );
      run('pg_ctl', ['-D', data, '-l', join(dir, 'pg.log'), '-w', 'start']);
      started = true;
      for (let index = 0; index < 5; index++) {
        const client = new Client({
          host: sock,
          user: 'fixture',
          database: 'postgres',
          password,
          statement_timeout: 5000,
        });
        clients.push(client);
        await client.connect();
      }
      const [admin, ...workers] = clients;
      await admin.query(
        await readFile(
          new URL('../../docs/medical/assignment-reservation-proposal.sql', import.meta.url),
          'utf8',
        ),
      );
      const orders = Array.from({ length: 5 }, () => randomUUID());
      const partner = randomUUID(),
        org = randomUUID();
      await admin.query(
        'insert into medical_assignment_review.eligible_order select unnest($1::uuid[]),$2,true',
        [orders, org],
      );
      await admin.query('insert into medical_assignment_review.partner_capacity values($1,true,2)', [
        partner,
      ]);
      const reserve = async (worker, order, key = randomUUID()) =>
        (
          await worker.query(
            `select medical_assignment_review.reserve($1,$2,$3,$4,clock_timestamp()+interval '10 minutes') as id`,
            [order, partner, key, randomUUID()],
          )
        ).rows[0].id;
      const key = randomUUID();
      const same = await Promise.all(workers.map((worker) => reserve(worker, orders[0], key)));
      assert.ok(same[0]);
      assert.equal(new Set(same).size, 1);
      const contended = await Promise.all(workers.map((worker, index) => reserve(worker, orders[index + 1])));
      assert.equal(contended.filter(Boolean).length, 1);
      assert.equal(
        (await admin.query('select count(*)::int n from medical_assignment_review.outbox')).rows[0].n,
        2,
      );
      await admin.query("update medical_assignment_review.offer set state='expired' where id=$1", [same[0]]);
      const pending = orders.find((_, index) => index > 0 && !contended[index - 1]);
      assert.ok(await reserve(workers[0], pending));
      assert.equal(
        (
          await admin.query(
            "select count(*)::int n from medical_assignment_review.offer where state='offered'",
          )
        ).rows[0].n,
        2,
      );
      await admin.query('create role no_medical_access; set role no_medical_access');
      await assert.rejects(
        admin.query('select * from medical_assignment_review.offer'),
        (error) => error.code === '42501',
      );
    } finally {
      await Promise.allSettled(clients.map((client) => client.end()));
      try {
        if (started) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    }
  },
);
