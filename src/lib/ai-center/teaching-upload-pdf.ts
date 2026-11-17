import 'server-only';
// Keep pdf-lib visible to Next's standalone dependency tracing. Parsing itself
// only runs in the short-lived worker below; never fall back to the web process.
import 'pdf-lib';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { AccessError } from '@/lib/security/access';

export const TEACHING_PDF_PARSE_TIMEOUT_MS = 5000;
export const TEACHING_PDF_WORKER_LIMITS = { maxOldGenerationSizeMb: 64, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 };
export const TEACHING_PDF_DECODE_STREAM_BYTES = 4 * 1024 * 1024;
export const TEACHING_PDF_DECODE_TOTAL_BYTES = 16 * 1024 * 1024;
const workerCode = `
  const { parentPort, workerData } = require('node:worker_threads');
  (async () => {
    try {
      const { dirname, join } = require('node:path');
      // Resolve inside native Node code, not in the webpack-compiled parent:
      // webpack may otherwise replace require.resolve with a numeric module ID.
      const library = require('node:module').createRequire(workerData.packagePath).resolve('pdf-lib');
      const libraryDirectory = dirname(library);
      if (require(join(libraryDirectory, '../package.json')).version !== '1.17.1') throw Error();
      const DecodeStream = require(join(libraryDirectory, 'core/streams/DecodeStream.js')).default;
      if (typeof DecodeStream.prototype.ensureBuffer !== 'function') throw Error();
      let allocated = 0;
      // pdf-lib 1.17.1's decode filters all grow through this method. Bound
      // ArrayBuffer allocations too: V8 worker heap limits alone exclude them.
      DecodeStream.prototype.ensureBuffer = function(requested) {
        if (!Number.isSafeInteger(requested) || requested < 0 || requested > workerData.streamLimit) throw Error();
        if (requested <= this.buffer.byteLength) return this.buffer;
        let size = Math.max(512, this.minBufferLength);
        if (!Number.isSafeInteger(size) || size > workerData.streamLimit) throw Error();
        while (size < requested) size *= 2;
        if (size > workerData.streamLimit || allocated + size > workerData.totalLimit) throw Error();
        allocated += size;
        const next = new Uint8Array(size);
        next.set(this.buffer);
        this.buffer = next;
        return next;
      };
      const { PDFDocument } = require(library);
      const document = await PDFDocument.load(workerData.bytes, { ignoreEncryption: false, updateMetadata: false, throwOnInvalidObject: true });
      if (document.isEncrypted) throw Error();
      parentPort.postMessage({ pageCount: document.getPageCount() });
    } catch { parentPort.postMessage({ invalid: true }); }
  })();
`;

export async function teachingUploadPdfPages(bytes: Uint8Array): Promise<number> {
  try {
    return await new Promise<number>((resolve, reject) => {
      let settled = false;
      const worker = new Worker(workerCode, { eval: true, workerData: { packagePath: join(process.cwd(), 'package.json'), bytes, streamLimit: TEACHING_PDF_DECODE_STREAM_BYTES, totalLimit: TEACHING_PDF_DECODE_TOTAL_BYTES }, resourceLimits: TEACHING_PDF_WORKER_LIMITS, stdout: true, stderr: true });
      worker.stdout?.resume(); worker.stderr?.resume();
      const finish = (pageCount?: number) => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        void worker.terminate().catch(() => undefined);
        if (pageCount === undefined) reject(new AccessError(422, 'TEACHING_UPLOAD_INVALID_FILE'));
        else resolve(pageCount);
      };
      const timer = setTimeout(() => finish(), TEACHING_PDF_PARSE_TIMEOUT_MS);
      worker.once('message', (value: unknown) => {
        const count = value && typeof value === 'object' && 'pageCount' in value ? value.pageCount : undefined;
        finish(typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : undefined);
      });
      worker.once('error', () => finish());
      worker.once('exit', () => finish());
    });
  } catch { throw new AccessError(422, 'TEACHING_UPLOAD_INVALID_FILE'); }
}
