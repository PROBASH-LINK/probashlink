import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';

const require = createRequire(import.meta.url);
class AccessError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
function load(file, deps) {
  const input = readFileSync(new URL('../../src/lib/' + file + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(input, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  Function(
    'module',
    'exports',
    'require',
    outputText,
  )(mod, mod.exports, (key) => (Object.hasOwn(deps, key) ? deps[key] : require(key)));
  return mod.exports;
}
const pdfParser = load('ai-center/teaching-upload-pdf', {
  'server-only': {},
  '@/lib/security/access': { AccessError },
});
const task = load('medical/task', {});
const { validateMedicalDocument, maxMedicalDocumentBytes } = load('medical/document-validation', {
  'server-only': {},
  '@/lib/security/access': { AccessError },
  '@/lib/ai-center/teaching-upload-pdf': pdfParser,
  './task': task,
});
const jpeg = { name: 'sample.jpg', mimeType: 'image/jpeg' };
const documentPdf = { name: 'sample.pdf', mimeType: 'application/pdf' };
async function syntheticImage(width = 640, height = 480, color = '#181818') {
  return sharp({ create: { width, height, channels: 3, background: color } })
    .jpeg()
    .toBuffer();
}

test('decodes images, verifies file extension and signature, and flags dimensions and clarity for a reviewer', async () => {
  const image = await syntheticImage(200, 240);
  const validated = await validateMedicalDocument('passport_size_photo', image, jpeg);
  assert.equal(validated.mimeType, 'image/jpeg');
  assert.equal(validated.evidence.width, 200);
  assert.equal(validated.evidence.height, 240);
  assert.match(validated.sha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(validated.evidence.qualityFlags, ['small_dimensions', 'lighting_check', 'clarity_check']);
  assert.equal(validated.disposition, 'verification_pending');
  await assert.rejects(
    validateMedicalDocument('passport_scan', image, { ...jpeg, name: 'image.png' }),
    (e) => e.status === 415,
  );
  await assert.rejects(
    validateMedicalDocument('passport_scan', image, { ...jpeg, mimeType: 'image/png' }),
    (e) => e.status === 415,
  );
});

test('rejects malformed, oversized and unsupported bytes, including PNG on the camera path', async () => {
  await assert.rejects(
    validateMedicalDocument('passport_scan', new Uint8Array(maxMedicalDocumentBytes + 1), jpeg),
    (e) => e.status === 413,
  );
  await assert.rejects(
    validateMedicalDocument('passport_size_photo', Buffer.from([255, 216, 255, 7]), jpeg),
    (e) => e.status === 422,
  );
  await assert.rejects(
    validateMedicalDocument('passport_scan', Buffer.from('%PDF-1.7\n%%EOF'), documentPdf),
    (e) => e.status === 422,
  );
  await assert.rejects(
    validateMedicalDocument(
      'guided_camera_photo',
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0xd, 0xa, 0x1a, 0xa]),
      {
        name: 'selected.png',
        mimeType: 'image/png',
      },
    ),
    (e) => e.status === 415,
  );
});

test('a valid synthetic PDF requires passport-page review and suspicious syntax is quarantined without clearance claims', async () => {
  const doc = await PDFDocument.create();
  doc.addPage();
  const bytes = Buffer.from(await doc.save());
  const valid = await validateMedicalDocument('passport_scan', bytes, documentPdf);
  assert.equal(valid.evidence.pages, 1);
  assert.ok(valid.evidence.qualityFlags.includes('passport_page_requires_review'));
  const inert = Buffer.concat([
    bytes.subarray(0, -5),
    Buffer.from('% /OpenAction marker in a comment\n%%EOF'),
  ]);
  const flagged = await validateMedicalDocument('passport_scan', inert, documentPdf);
  assert.equal(flagged.disposition, 'quarantined');
  assert.deepEqual(flagged.evidence.qualityFlags, ['active_pdf_content']);
  assert.equal(flagged.evidence.scan, 'local_rules_only');
  await assert.rejects(
    validateMedicalDocument('passport_size_photo', bytes, documentPdf),
    (e) => e.status === 415,
  );
});

test('guided gallery decodes JPEG, PNG and WebP while direct capture accepts JPEG only', async () => {
  const image = await syntheticImage();
  for (const [extension,mimeType] of [['jpeg','image/jpeg'],['png','image/png'],['webp','image/webp']]) {
    const bytes=await sharp(image).toFormat(extension).toBuffer();
    const file={name:'synthetic.'+extension,mimeType};
    const selected=await validateMedicalDocument('guided_camera_photo',bytes,{...file,guidedSource:'gallery'});
    assert.equal(selected.mimeType,mimeType);
    assert.equal(selected.evidence.width,640);
    if(extension==='jpeg'){
      const captured=await validateMedicalDocument('guided_camera_photo',bytes,{...file,guidedSource:'camera'});
      assert.equal(captured.sha256,selected.sha256);
    }else{
      await assert.rejects(validateMedicalDocument('guided_camera_photo',bytes,{...file,guidedSource:'camera'}),e=>e.status===415);
    }
  }
  const pdf=await PDFDocument.create();
  pdf.addPage();
  for(const guidedSource of ['gallery','camera']){
    await assert.rejects(validateMedicalDocument('guided_camera_photo',await pdf.save(),{...documentPdf,guidedSource}),e=>e.status===415);
  }
  await assert.rejects(validateMedicalDocument('guided_camera_photo',image,{name:'mismatch.png',mimeType:'image/png',guidedSource:'gallery'}),e=>e.status===415);
});
