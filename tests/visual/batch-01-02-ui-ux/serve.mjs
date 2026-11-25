// Serves the before/after comparison gallery on loopback only, so it can be reviewed in a browser
// without copying screenshots into the application bundle.
//   node tests/visual/batch-01-02-ui-ux/serve.mjs [--dir=output/batch-01-02-ui-ux] [--port=3101]
import {createReadStream, statSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname, resolve, sep} from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || 'true']; }));
const root = resolve(args.dir ?? 'output/batch-01-02-ui-ux');
const port = Number(args.port ?? 3101);
const types = {'.html': 'text/html; charset=utf-8', '.png': 'image/png', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8'};

createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = resolve(root, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
  const type = types[extname(file)];
  if (!file.startsWith(root + sep) || !type) { res.writeHead(404); return res.end('not found'); }
  let size;
  try { size = statSync(file).size; } catch { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, {'content-type': type, 'content-length': size, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff'});
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`gallery: http://localhost:${port}/ (${root})`));
