import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const pgBin = process.env.PROBASH_TEST_PG_BIN;
const pgClient = process.env.PROBASH_TEST_PG_CLIENT;
export const medicalPostgresConfigured = Boolean(pgBin && pgClient);

export async function withMedicalPostgres(clientsCount, verify) {
    const { Client } = (await import(pathToFileURL(pgClient))).default;
    const dir = await mkdtemp('/tmp/pl-medical-pg-');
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
      for (let index = 0; index < clientsCount; index++) {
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
      return await verify(clients);
    } finally {
      await Promise.allSettled(clients.map((client) => client.end()));
      try {
        if (started) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    }
}
