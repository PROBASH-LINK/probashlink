import {spawn, spawnSync} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {appOrigin, appPort, relayOrigin, connection, childEnvironment} from './config.mjs';
import {createRelay} from './relay.mjs';
import {assertNoEnvironmentFiles, isolatedEnvironment, stageWorkspace} from '../isolation.mjs';
import {watchSources} from './watch-sources.mjs';

async function reachable(origin) {
  // Next binds `localhost` to whichever family resolves first (often only ::1), so probe both loopbacks.
  const {port} = new URL(origin);
  const probes = ['http://127.0.0.1:' + port + '/', 'http://[::1]:' + port + '/'].map(async (url) => {
    await fetch(url, {method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(5000)});
    return true;
  });
  return Promise.any(probes).catch(() => false);
}

function listeningProcesses(port) {
  const output = spawnSync('/usr/sbin/lsof', ['-nP', '-iTCP:' + port, '-sTCP:LISTEN', '-Fpc'], {encoding: 'utf8'});
  if (output.error || output.status !== 0) return [];
  const found = [];
  let pid;
  for (const line of output.stdout.split('\n')) {
    if (line.startsWith('p')) pid = line.slice(1);
    else if (line.startsWith('c') && pid) found.push({pid, command: line.slice(1)});
  }
  return found;
}

async function listenRelay(relay) {
  const port = Number(new URL(relayOrigin).port);
  try {
    await new Promise((resolve, reject) => {
      relay.once('error', reject);
      relay.listen(port, '127.0.0.1', resolve);
    });
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    const appRunning = await reachable(appOrigin);
    const holders = listeningProcesses(port);
    const who = holders.length
      ? ' held by ' + holders.map((h) => h.command + ' (pid ' + h.pid + ')').join(', ')
      : '';
    if (appRunning)
      throw Error(
        'PROBASH LINK development is already running: reuse ' + appOrigin + ' (its read-only relay owns ' +
        relayOrigin + who + '). Stop that `npm run dev` first if you need a fresh start.'
      );
    throw Error(
      'The read-only relay port ' + relayOrigin + ' is in use' + who + ' but nothing answers at ' + appOrigin +
      ': a previous `npm run dev` left its relay behind. Free it with\n' +
      '  lsof -nP -iTCP:' + port + ' -sTCP:LISTEN\n' +
      '  kill ' + (holders.map((h) => h.pid).join(' ') || '<pid>') + '\n' +
      'then run `npm run dev` again (PROBASHLINK_LOCAL_RELAY_PORT picks another port for a side-by-side preview).'
    );
  }
}

async function main() {
  if (process.argv.length > 2)
    throw Error('The local development app uses the fixed localhost port 3000 (PROBASHLINK_LOCAL_APP_PORT for an isolated worktree preview)');
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const next = createRequire(join(root, 'package.json')).resolve('next/dist/bin/next');
  const portable = process.platform !== 'darwin';
  const config = connection(root, process.env, {localOnly: portable});
  const relay = createRelay(config);
  await listenRelay(relay);
  let home;
  try {
    home = await mkdtemp(join(tmpdir(), 'probashlink-dev-home-'));
    const directory = portable ? stageWorkspace('dev') : root;
    if (portable) assertNoEnvironmentFiles(directory);
    const isolation = portable ? isolatedEnvironment(process.env, root, appPort) : {};
    const env = {
      ...isolation,
      ...childEnvironment(config.clientKey ?? config.key, home, process.env, config),
    };
    if (portable) {
      env.NODE_OPTIONS = [isolation.NODE_OPTIONS,
        process.env.PL_MEDICAL_LOCAL_PREVIEW === '1' && '--max-http-header-size=65536'].filter(Boolean).join(' ');
      delete env.PROBASHLINK_ISOLATED_BUILD; // Use the development CSP that permits the read-only loopback relay.
      env.UPGRADE_PREVIEW = 'false';
      env.USERPROFILE = home;
    }
    const profile = fileURLToPath(new URL('local.sb', import.meta.url));
    const child = spawn(
      portable ? process.execPath : '/usr/bin/sandbox-exec',
      [
        ...(portable ? [] : ['-f', profile, process.execPath]),
        next,
        'dev',
        '--webpack',
        '--hostname',
        portable ? '127.0.0.1' : 'localhost',
        '--port',
        String(appPort),
      ],
      {cwd: directory, env, stdio: 'inherit', shell: false}
    );
    const stop = (signal) => child.kill(signal);
    const watchers = portable ? watchSources(root, directory, () => stop('SIGTERM')) : [];
    const interrupt = () => stop('SIGINT'),
      terminate = () => stop('SIGTERM');
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', terminate);
    console.log(
      'Starting ProbashLink at ' + appOrigin + ' with the read-only Supabase relay at ' + relayOrigin +
      (portable ? ' (authorized dashboard data requires a configured local Supabase at 127.0.0.1:54321)' : '')
    );
    try {
      const code = await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (status, signal) => resolve(status ?? (signal === 'SIGINT' ? 130 : 143)));
      });
      process.exitCode = code;
    } finally {
      for (const watcher of watchers) watcher.close();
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
