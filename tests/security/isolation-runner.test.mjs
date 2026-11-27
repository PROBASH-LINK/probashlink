import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isolatedEnvironment, assertNoEnvironmentFiles, commandFor } from '../../scripts/isolation.mjs';

test('safe commands discard inherited credentials, proxy configuration and Node hooks', () => {
  const env = isolatedEnvironment({
    PATH: 'fixture-path', NEXT_PUBLIC_SUPABASE_URL: 'https://production.invalid', APP_ENV: 'production',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-private', CRON_SECRET: 'fixture-private',
    OPENAI_API_KEY: 'fixture-private', HTTPS_PROXY: 'https://fixture.invalid',
    NODE_OPTIONS: '--require=fixture.js', GITHUB_TOKEN: 'fixture-private',
  });
  for (const key of ['SUPABASE_SERVICE_ROLE_KEY', 'CRON_SECRET', 'OPENAI_API_KEY', 'HTTPS_PROXY', 'GITHUB_TOKEN']) {
    assert.equal(key in env, false);
  }
  assert.equal(env.APP_ENV, 'isolated');
  assert.equal(env.UPGRADE_PREVIEW, 'true');
  assert.equal(env.NEXT_PUBLIC_SUPABASE_URL, 'http://127.0.0.1:54329');
  assert.match(env.NODE_OPTIONS, /isolation-network.mjs/);
  assert.doesNotMatch(env.NODE_OPTIONS, /fixture.js/);
  assert.deepEqual(commandFor('dev')[1].slice(-4), ['--hostname', '127.0.0.1', '--port', '3100']);
  assert.throws(() => commandFor('deploy'), /ISOLATION_UNKNOWN_COMMAND/);
});

test('dotenv present in the command workspace stops launch', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'probash-isolation-'));
  const env = path.join(dir, '.env.local');
  try {
    assert.doesNotThrow(() => assertNoEnvironmentFiles(dir));
    writeFileSync(env, 'FIXTURE_ONLY=true');
    assert.throws(() => assertNoEnvironmentFiles(dir), /ISOLATION_REFUSED_ENV_FILE/);
  } finally {
    unlinkSync(env);
    rmdirSync(dir);
  }
});

test('fetch, HTTPS, TLS and TCP deny non-loopback hosts before transmission', () => {
  for (const code of [
    "await fetch('https://database.invalid/rest/v1/passports')",
    "await fetch('https://messaging.invalid/v99/messages',{method:'POST',body:'synthetic'})",
    "const {get}=await import('node:https');get('https://provider.invalid/')",
    "const {connect}=await import('node:tls');connect({host:'database.invalid',port:443})",
    "const {connect}=await import('node:net');connect(443,'192.0.2.1')",
    "const {connect}=await import('node:net');connect({host:'localhost',port:443,lookup(){throw Error('lookup ran')}})",
  ]) {
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
      env: isolatedEnvironment(process.env), encoding: 'utf8', timeout: 5000,
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /ISOLATED_NETWORK_DENIED/);
  }
});

test('loopback HTTP data works and a redirect out of loopback is rejected', () => {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import {createServer} from 'node:http';
    const server = createServer((req, res) => {
      if (req.url === '/redirect') res.writeHead(302, {Location:'https://provider.invalid/'});
      res.end('fixture-only');
    });
    try {
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      const url = 'http://127.0.0.1:' + server.address().port;
      assert.equal(await (await fetch(url)).text(), 'fixture-only');
      await assert.rejects(fetch(url + '/redirect'), /fetch failed/);
    } finally { server.close(); }
  `], { env: isolatedEnvironment(process.env), encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 0, result.stderr);
});
