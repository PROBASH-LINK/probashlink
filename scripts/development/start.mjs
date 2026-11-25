import {spawn} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {appOrigin, appPort, relayOrigin, connection, childEnvironment} from './config.mjs';
import {createRelay} from './relay.mjs';

async function main() {
  if (process.platform !== 'darwin')
    throw Error(
      'The local production-read launcher requires the macOS network sandbox used by the primary project'
    );
  if (process.argv.length > 2)
    throw Error('The local development app uses the fixed localhost port 3000 (PROBASHLINK_LOCAL_APP_PORT for an isolated worktree preview)');
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const next = createRequire(join(root, 'package.json')).resolve('next/dist/bin/next');
  const config = connection(root);
  const relay = createRelay(config);
  await new Promise((resolve, reject) => {
    relay.once('error', reject);
    relay.listen(Number(new URL(relayOrigin).port), '127.0.0.1', resolve);
  });
  let home;
  try {
    home = await mkdtemp(join(tmpdir(), 'probashlink-dev-home-'));
    const env = childEnvironment(config.key, home, process.env, config);
    const profile = fileURLToPath(new URL('local.sb', import.meta.url));
    const child = spawn(
      '/usr/bin/sandbox-exec',
      [
        '-f',
        profile,
        process.execPath,
        next,
        'dev',
        '--webpack',
        '--hostname',
        'localhost',
        '--port',
        String(appPort),
      ],
      {cwd: root, env, stdio: 'inherit'}
    );
    const stop = (signal) => child.kill(signal);
    const interrupt = () => stop('SIGINT'),
      terminate = () => stop('SIGTERM');
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', terminate);
    console.log(
      'Starting ProbashLink at ' + appOrigin + ' with the read-only Supabase relay at ' + relayOrigin
    );
    try {
      const code = await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (status, signal) => resolve(status ?? (signal === 'SIGINT' ? 130 : 143)));
      });
      process.exitCode = code;
    } finally {
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', terminate);
    }
  } finally {
    relay.closeAllConnections();
    await new Promise((resolve) => relay.close(resolve));
    if (home) await rm(home, {recursive: true, force: true});
  }
}
main().catch((error) => {
  console.error('Local development startup failed: ' + error.message);
  process.exitCode = 1;
});
