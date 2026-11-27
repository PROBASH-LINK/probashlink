#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, '.next-isolated');
const next = path.join(root, 'node_modules/next/dist/bin/next');
const defaultPort = 3100;
const fixturePort = 54329;
const sourceEntries = [
  'src', 'public', 'hooks', 'types', 'supabase/functions', 'package.json', 'package-lock.json',
  'next.config.ts', 'postcss.config.mjs', 'tsconfig.json',
];

export function isolatedEnvironment(source, directory = root, port = defaultPort) {
  const env = {};
  for (const [key, value] of Object.entries(source)) {
    if (/^(?:path|systemroot|windir|comspec|pathext|temp|tmp|tmpdir|home|userprofile|localappdata|appdata|processor_architecture|number_of_processors|ci)$/i.test(key)) {
      env[key] = value;
    }
  }
  const payload = Buffer.from(JSON.stringify({ role: 'anon', iss: 'supabase', exp: 4102444800 })).toString('base64url');
  return {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${fixturePort}`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url') + '.' + payload + '.synthetic_signature',
    NEXT_TELEMETRY_DISABLED: '1', GOOGLE_AUTH_ENABLED: 'false',
    APP_ENV: 'isolated', UPGRADE_PREVIEW: 'true', PROBASHLINK_ISOLATED_BUILD: '1',
    APP_ORIGIN: `http://127.0.0.1:${port}`,
    GIT_OPTIONAL_LOCKS: '0', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'safe.directory', GIT_CONFIG_VALUE_0: directory,
    NODE_OPTIONS: '--import=' + pathToFileURL(path.join(directory, 'scripts/isolation-network.mjs')).href,
  };
}

export function assertNoEnvironmentFiles(directory = root) {
  for (const name of readdirSync(directory)) {
    if (/^\.env(?:$|\.)/i.test(name)) throw Error('ISOLATION_REFUSED_ENV_FILE: ' + name);
  }
}

export function commandFor(command, port = defaultPort) {
  const node = (...args) => [process.execPath, args];
  switch (command) {
    case 'scan': return node('scripts/scan-release-secrets.mjs');
    case 'test': return node('--test', '--test-concurrency=2', ...readdirSync(path.join(root, 'tests/security')).filter(name => name.endsWith('.test.mjs')).map(name => 'tests/security/' + name));
    case 'typecheck': return node('node_modules/typescript/bin/tsc', '--noEmit', '--incremental', 'false');
    case 'lint': return node('node_modules/eslint/bin/eslint.js', '.');
    case 'build': return node(next, 'build', '--webpack');
    case 'dev': return node(next, 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(port));
    case 'start': return node(next, 'start', '--hostname', '127.0.0.1', '--port', String(port));
    default: throw Error('ISOLATION_UNKNOWN_COMMAND');
  }
}

function ensureDirectory(directory) {
  const entry = lstatSync(directory);
  if (!entry.isDirectory() || entry.isSymbolicLink()) throw Error('ISOLATION_UNSAFE_DIRECTORY');
}

export function stageWorkspace(command) {
  mkdirSync(output, { recursive: true });
  ensureDirectory(output);
  if (command === 'start') {
    const pointer = path.join(output, 'last-build');
    if (!existsSync(pointer)) throw Error('ISOLATION_BUILD_REQUIRED: run npm run build:safe');
    const name = readFileSync(pointer, 'utf8').trim();
    if (!/^build-[A-Za-z0-9]+$/.test(name)) throw Error('ISOLATION_INVALID_BUILD');
    const directory = path.join(output, name);
    ensureDirectory(directory);
    return directory;
  }
  // Next reads dotenv and generates types in its project directory. Stage only app inputs.
  const directory = mkdtempSync(path.join(output, command + '-'));
  for (const entry of sourceEntries) {
    cpSync(path.join(root, entry), path.join(directory, entry), {
      recursive: true,
      filter(source) {
        if (/^\.env(?:$|\.)/i.test(path.basename(source))) return false;
        const item = lstatSync(source);
        if (!item.isDirectory() && !item.isFile()) throw Error('ISOLATION_UNSAFE_SOURCE_ENTRY');
        return true;
      },
    });
  }
  return directory;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [command, option, portValue, ...extra] = process.argv.slice(2);
    const serving = command === 'dev' || command === 'start';
    const port = option === undefined ? defaultPort : Number(portValue);
    if (extra.length || (option !== undefined && (!serving || option !== '--port' || !/^\d{4,5}$/.test(portValue) || port < 1024 || port > 65535 || port === fixturePort))) {
      throw Error('ISOLATION_INVALID_ARGS: optional --port <1024–65535> for dev/start');
    }
    const [executable, args] = commandFor(command, port);
    const directory = serving || command === 'build' ? stageWorkspace(command) : root;
    assertNoEnvironmentFiles(directory);
    const env = isolatedEnvironment(process.env, root, port);
    const child = spawn(executable, args, { cwd: directory, env, stdio: 'inherit', shell: false });
    child.on('error', () => { console.error('ISOLATION_CHILD_FAILED'); process.exitCode = 1; });
    child.on('exit', (code) => {
      process.exitCode = code ?? 1;
      if (command === 'build' && code === 0) {
        const pointer = path.join(directory, 'build-pointer');
        writeFileSync(pointer, path.basename(directory));
        renameSync(pointer, path.join(output, 'last-build'));
      }
    });
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
