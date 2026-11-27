import 'server-only';
import {createHash, randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {customerPreviewDirectory} from '@/lib/medical/customer-order-directory';
import {medicalPreviewEnabled} from '@/lib/medical/foundation';
import {AccessError} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {isCompanyId} from '@/lib/companies/catalog';
import type {PriceBookService} from '@/lib/saudi-hub/price-book';
import type {PassportExtraction} from './extraction';
import {PASSPORT_READER_MAX_BYTES, passportReaderMimes, parsePassportRegistrationFields, validPassportUpload} from './registration-model';

// Local preview of the passport registration wizard (owner, 27 Nov 2026). On the developer machine every hosted write is
// blocked, so the wizard could never pass its upload step. Under the Medical local-preview gate these helpers stand in
// for the hosted upload ticket, the storage bucket, the OCR extraction and the registration RPCs with a disposable
// SQLite file in the same private temp directory the Medical preview uses. Nothing here touches Supabase, the storage
// bucket or an AI provider, and the gate never opens outside `npm run dev` on localhost:3000.
export function passportReaderLocalPreview(host: string | null | undefined): boolean {
  return medicalPreviewEnabled(host ?? '');
}

type Row = Record<string, unknown>;
type Statement = {get(...params: unknown[]): Row | undefined; all(...params: unknown[]): Row[]; run(...params: unknown[]): {lastInsertRowid: number | bigint}};
type Database = {exec(sql: string): void; prepare(sql: string): Statement; close(): void};
const ddl = `
CREATE TABLE IF NOT EXISTS files(ref TEXT PRIMARY KEY, company TEXT NOT NULL, kind TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT, bytes BLOB, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS passports(id INTEGER PRIMARY KEY AUTOINCREMENT, company TEXT NOT NULL, request_id TEXT NOT NULL UNIQUE, passport_no TEXT NOT NULL, fields TEXT NOT NULL, input TEXT NOT NULL, medical_mode TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS services(id TEXT PRIMARY KEY, company TEXT NOT NULL, passport_no TEXT NOT NULL, passport_id INTEGER, service TEXT NOT NULL, channel TEXT NOT NULL, cycle INTEGER NOT NULL,
  price_book_version TEXT NOT NULL, quantity INTEGER NOT NULL, unit_amount_minor INTEGER NOT NULL, amount_minor INTEGER NOT NULL, status TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(company,passport_no,service,cycle));
CREATE TABLE IF NOT EXISTS service_requests(request_id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, result TEXT NOT NULL);
`;
export function localPassportStore(file = join(customerPreviewDirectory(), 'passports.sqlite')) {
  function access<T>(work: (db: Database) => T): T {
    const sqlite = process.getBuiltinModule('node:sqlite') as {DatabaseSync: new (path: string) => Database} | undefined;
    if (!sqlite) throw new AccessError(503, 'LOCAL_PREVIEW_UNAVAILABLE');
    const db = new sqlite.DatabaseSync(file);
    try {
      db.exec('PRAGMA busy_timeout=5000'); db.exec(ddl); db.exec('BEGIN IMMEDIATE');
      const result = work(db); db.exec('COMMIT'); return result;
    } catch (error) { try { db.exec('ROLLBACK'); } catch { /* nothing to roll back */ } throw error; }
    finally { db.close(); }
  }
  const now = () => new Date().toISOString();
  return {
    /** The hosted route answers with a signed storage URL; locally the bytes go to /api/passport-reader/local-upload. */
    reserveUpload(input: unknown) {
      if (!validPassportUpload(input) || !isCompanyId(input.company) || !(passportReaderMimes as readonly string[]).includes(input.mimeType) ||
          !Number.isSafeInteger(input.byteSize) || input.byteSize < 1 || input.byteSize > PASSPORT_READER_MAX_BYTES) throw new AccessError(400, 'INVALID_PASSPORT_UPLOAD');
      const ref = randomUUID();
      access(db => db.prepare('INSERT INTO files(ref,company,kind,mime,size,created_at) VALUES(?,?,?,?,?,?)').run(ref, input.company, input.kind, input.mimeType, input.byteSize, now()));
      return {ref, uploadUrl: '/api/passport-reader/local-upload?ref=' + ref, storageMode: 'local' as const};
    },
    storeUpload(ref: unknown, bytes: Uint8Array, mime: string) {
      if (!isUuid(ref)) throw new AccessError(400, 'INVALID_PASSPORT_UPLOAD');
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      return access(db => {
        const row = db.prepare('SELECT company,kind,mime,size,sha256 FROM files WHERE ref=?').get(ref);
        if (!row) throw new AccessError(404, 'PASSPORT_FILE_NOT_FOUND');
        if (row.sha256 === sha256) return {ok: true as const, ref};
        if (row.sha256 !== null) throw new AccessError(409, 'PASSPORT_FILE_EXISTS');
        if (row.mime !== mime || Number(row.size) !== bytes.byteLength) throw new AccessError(400, 'INVALID_PASSPORT_UPLOAD');
        db.prepare('UPDATE files SET bytes=?,sha256=? WHERE ref=?').run(bytes, sha256, ref);
        return {ok: true as const, ref};
      });
    },
    /** A readable sample passport instead of OCR; the number follows the file so two uploads never collide. */
    extraction(company: unknown, passportRef: unknown): PassportExtraction & {extractionId: string; provider: string; model: string} {
      if (!isCompanyId(company) || !isUuid(passportRef)) throw new AccessError(400, 'PASSPORT_READER_INVALID');
      const file = access(db => db.prepare('SELECT company,kind,sha256 FROM files WHERE ref=?').get(passportRef));
      if (!file || file.company !== company || file.kind !== 'passport') throw new AccessError(403, 'PASSPORT_FILE_DENIED');
      if (file.sha256 === null) throw new AccessError(409, 'PASSPORT_FILE_NOT_UPLOADED');
      const serial = String(file.sha256).replace(/[^0-9]/g, '').padEnd(7, '0').slice(0, 7);
      return {
        fields: {passportNo: 'LP' + serial, firstName: 'NOMUNA', lastName: 'JATRI', dob: '1992-05-14', pob: 'DHAKA', sex: 'M', nationality: 'BANGLADESHI',
          doi: '2023-02-01', doe: '2033-01-31', personalNo: '1992051400' + serial.slice(0, 3), type: 'P', countryCode: 'BGD', father: 'NOMUNA PITA', emergencyPhone: '+8801700000000'},
        reviewFields: [], warnings: [], status: 'ready', mrz: 'unavailable', extractionId: randomUUID(), provider: 'local-fixture', model: 'sample-passport',
      };
    },
    /** The registration's shape follows the hosted RPC result the wizard validates (company, id, unique_id, status). */
    register(body: Record<string, unknown>) {
      const {company, requestId, passportRef, photoRef, fields, input, medicalMode} = body;
      if (!isCompanyId(company) || !isUuid(requestId) || !isUuid(passportRef) || !isUuid(photoRef) || !input || typeof input !== 'object' || Array.isArray(input) ||
          (medicalMode !== undefined && (company !== 'alislah' || !['new', 'already_completed'].includes(String(medicalMode))))) throw new AccessError(400, 'INVALID_PASSPORT_REGISTRATION');
      let parsed; try { parsed = parsePassportRegistrationFields(fields); } catch { throw new AccessError(400, 'INVALID_PASSPORT_DETAILS'); }
      const business = input as Record<string, unknown>;
      return access(db => {
        const existing = db.prepare('SELECT id,fields,input,medical_mode FROM passports WHERE request_id=?').get(requestId);
        const saved = (id: number, savedFields: typeof parsed, savedInput: Record<string, unknown>, mode: unknown) => ({
          company, id, unique_id: 'LOCAL-' + String(id).padStart(4, '0'), status: 'saved' as const, name: savedFields.firstName + ' ' + savedFields.lastName,
          staff: typeof savedInput.staff === 'string' ? savedInput.staff : undefined, ...(company === 'alislah' ? {medicalMode: (mode ?? 'new') as 'new' | 'already_completed'} : {}), localPreview: true as const,
        });
        if (existing) return saved(Number(existing.id), JSON.parse(String(existing.fields)), JSON.parse(String(existing.input)), existing.medical_mode);
        for (const ref of [passportRef, photoRef]) {
          const file = db.prepare('SELECT company,sha256 FROM files WHERE ref=?').get(ref);
          if (!file || file.company !== company || file.sha256 === null) throw new AccessError(409, 'PASSPORT_FILE_NOT_UPLOADED');
        }
        const inserted = db.prepare('INSERT INTO passports(company,request_id,passport_no,fields,input,medical_mode,created_at) VALUES(?,?,?,?,?,?,?)')
          .run(company, requestId, parsed.passportNo, JSON.stringify(parsed), JSON.stringify(business), medicalMode === undefined ? null : String(medicalMode), now());
        return saved(Number(inserted.lastInsertRowid), parsed, business, medicalMode);
      });
    },
    /** The AL ISLAH monthly exemption counter the wizard reads before it offers "already completed". */
    medicalEntryState(passportId?: number) {
      const month = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit'}).format(new Date()).slice(0, 7);
      if (passportId !== undefined) {
        const row = access(db => db.prepare('SELECT medical_mode,created_at FROM passports WHERE id=? AND company=?').get(passportId, 'alislah'));
        const mode = row?.medical_mode ?? null;
        return {company: 'alislah', passportId, medicalMode: mode, ...(mode === 'already_completed' ? {registeredMonth: String(row?.created_at).slice(0, 7)} : {})};
      }
      const used = Number(access(db => db.prepare("SELECT count(*) n FROM passports WHERE company='alislah' AND medical_mode='already_completed' AND substr(created_at,1,7)=?").get(month))?.n ?? 0);
      return {company: 'alislah', scope: 'company', timezone: 'Asia/Dhaka', month, limit: 10, used, remaining: 10 - used, canRegister: used < 10};
    },
    /** The Saudi Hub service orders, with the hosted RPC's rules: one open order per passport and service, replayable requests. */
    recordServices(order: {role: string | null; agency: string; requestId: string; passportNo: string; passportId?: number; channel: 'internal' | 'b2b'; priceBookVersion: string; items: {service: PriceBookService; quantity: number; unitAmountMinor: number}[]}) {
      const fingerprint = createHash('sha256').update(JSON.stringify([order.agency, order.passportNo, order.passportId ?? null, order.channel, order.priceBookVersion, order.items])).digest('hex');
      return access(db => {
        const prior = db.prepare('SELECT fingerprint,result FROM service_requests WHERE request_id=?').get(order.requestId);
        if (prior) { if (prior.fingerprint === fingerprint) return JSON.parse(String(prior.result)); throw new AccessError(400, 'REQUEST_CONFLICT'); }
        const items: Row[] = [], skipped: string[] = [], at = now();
        for (const item of order.items) {
          const open = db.prepare("SELECT * FROM services WHERE company=? AND passport_no=? AND service=? AND status IN ('requested','in_progress')").get(order.agency, order.passportNo, item.service);
          if (open) { skipped.push(item.service); items.push(dto(open)); continue; }
          const cycle = Number(db.prepare('SELECT coalesce(max(cycle),0)+1 c FROM services WHERE company=? AND passport_no=? AND service=?').get(order.agency, order.passportNo, item.service)?.c ?? 1);
          const id = randomUUID();
          db.prepare('INSERT INTO services(id,company,passport_no,passport_id,service,channel,cycle,price_book_version,quantity,unit_amount_minor,amount_minor,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
            .run(id, order.agency, order.passportNo, order.passportId ?? null, item.service, order.channel, cycle, order.priceBookVersion, item.quantity, item.unitAmountMinor, item.unitAmountMinor * item.quantity, 'requested', at, at);
          items.push(dto(db.prepare('SELECT * FROM services WHERE id=?').get(id)!));
        }
        const result = {ok: true, action: 'record', agency: order.agency, passportNo: order.passportNo, items, skipped, localPreview: true};
        db.prepare('INSERT INTO service_requests(request_id,fingerprint,result) VALUES(?,?,?)').run(order.requestId, fingerprint, JSON.stringify(result));
        return result;
      });
    },
    listServices(agency: string, passportNo: string | null) {
      const items = access(db => (passportNo
        ? db.prepare('SELECT * FROM services WHERE company=? AND passport_no=? ORDER BY updated_at DESC').all(agency, passportNo)
        : db.prepare('SELECT * FROM services WHERE company=? ORDER BY updated_at DESC LIMIT 100').all(agency)).map(dto));
      return {agency, passportNo, asOf: now(), total: items.length, items, localPreview: true};
    },
  };
}
function dto(row: Row) {
  return {id: row.id, agency: row.company, passportNo: row.passport_no, passportId: row.passport_id, service: row.service, channel: row.channel, cycle: row.cycle,
    priceBookVersion: row.price_book_version, quantity: row.quantity, unitAmountMinor: row.unit_amount_minor, amountMinor: row.amount_minor, currency: 'BDT',
    status: row.status, note: null, version: row.version, requestedAt: row.created_at, updatedAt: row.updated_at};
}
