// Builds a local artifact only. This module has no database client or deployment entry point.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const directory = new URL('../../docs/medical/', import.meta.url);
const sources = [
  'gate-b-authority.sql',
  'document-revision-proposal.sql',
  'gate-b-storage.sql',
  'gate-b-finance-source.sql',
  'payment-settlement-proposal.sql',
  'gate-b-finance-writer.sql',
];
const digest = value => createHash('sha256').update(value).digest('hex');

export async function buildGateBPackage() {
  const manifest = [];
  const statements = ["BEGIN;\nSET LOCAL lock_timeout='2s';\nSET LOCAL statement_timeout='30s';"];
  for (const filename of sources) {
    const raw = await readFile(new URL(filename,directory),'utf8');
    const lines = raw.trimEnd().split('\n');
    const first = lines.findIndex(line => line.trim() && !line.trimStart().startsWith('--'));
    if (lines[first] === 'BEGIN;') {
      if (lines.at(-1) !== 'COMMIT;') throw new Error('Unexpected transaction boundary in '+filename);
      lines.splice(first,1);
      lines.pop();
    }
    if (lines.some(line => /^\s*(begin|commit|rollback|start transaction)\s*;\s*$/i.test(line))) {
      throw new Error('Unexpected nested transaction control in '+filename);
    }
    manifest.push({ filename, sha256:digest(raw) });
    statements.push('-- '+filename+"\nSET LOCAL search_path=pg_catalog,public;\n"+lines.join('\n'));
  }
  statements.push('COMMIT;\n');
  const sql = statements.join('\n\n');
  return { sql,manifest,sha256:digest(sql) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [destination,...extra] = process.argv.slice(2);
  if (!destination || extra.length) throw new Error('Usage: node scripts/medical/gate-b-package.mjs OUTPUT.sql');
  const {sql,manifest,sha256} = await buildGateBPackage();
  await writeFile(destination,sql,{flag:'wx'});
  console.log(JSON.stringify({manifest,sha256},null,2));
}
