import { previewReadColumns } from './preview-data-columns';

export class PreviewQueryError extends Error {
  constructor(public readonly code: string) { super(code); }
}

function reject(): never { throw new PreviewQueryError('PREVIEW_QUERY_NOT_ALLOWED'); }

// Split PostgREST lists while preserving quoted values and parenthesized groups.
function parts(value: string): string[] {
  let depth = 0, quoted = false, escaped = false, start = 0;
  const result: string[] = [];
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (escaped) { escaped = false; continue; }
    if (quoted && ch === '\\') { escaped = true; continue; }
    if (ch === '"') { quoted = !quoted; continue; }
    if (quoted) continue;
    if (ch === '(') depth++;
    if (ch === ')' && --depth < 0) reject();
    if (ch === ',' && depth === 0) { result.push(value.slice(start, i).trim()); start = i + 1; }
    if (depth > 5) reject();
  }
  if (depth || quoted || escaped) reject();
  result.push(value.slice(start).trim());
  if (result.some(item => !item)) reject();
  return result;
}

function allowedColumn(table: string, column: string): boolean {
  return Object.hasOwn(previewReadColumns, table) && previewReadColumns[table].split(',').includes(column);
}

function projection(table: string, value: string): string {
  return parts(value).map(item => {
    if (item === '*') return previewReadColumns[table];
    if (allowedColumn(table, item)) return item;
    // This is the only embedded relation used by the existing management pages.
    const joined = /^passport_list!inner\(([^()]+)\)$/.exec(item);
    if (table === 'staff_commissions' && joined) {
      return `passport_list!inner(${projection('passport_list', joined[1])})`;
    }
    return reject();
  }).join(',');
}

function predicate(table: string, value: string, depth = 0): void {
  if (depth > 4) reject();
  const group = /^(?:and|or)\((.*)\)$/.exec(value);
  if (group) { for (const item of parts(group[1])) predicate(table, item, depth + 1); return; }
  const match = /^([a-z_][a-z_0-9]*)\.((?:not\.)?(?:eq|neq|gt|gte|lt|lte|like|ilike|is|in))\.(.+)$/.exec(value);
  if (!match || !allowedColumn(table, match[1])) reject();
  // Validate delimiters so another predicate cannot hide behind a scalar value.
  if (parts(match[3]).length !== 1) reject();
}

/** Flat, explicit projections only; no arbitrary URL, schema, RPC or computed field. */
export function previewReadQuery(table: string, query: URLSearchParams): URLSearchParams {
  if (!Object.hasOwn(previewReadColumns, table)) throw new PreviewQueryError('PREVIEW_TABLE_NOT_AVAILABLE');
  if (query.toString().length > 16_384 || [...query].length > 40) reject();
  const safe = new URLSearchParams();
  for (const [key, value] of query) {
    if (/[\u0000-\u001f\u007f]/.test(value)) reject();
    if (['select', 'order', 'limit', 'offset'].includes(key) && query.getAll(key).length !== 1) reject();
    if (key === 'select') { safe.set(key, projection(table, value)); continue; }
    if (key === 'order') {
      for (const item of parts(value)) {
        const match = /^([a-z_][a-z_0-9]*)(?:\.(?:asc|desc))?(?:\.(?:nullsfirst|nullslast))?$/.exec(item);
        if (!match || !allowedColumn(table, match[1])) reject();
      }
    } else if (key === 'limit' || key === 'offset') {
      if (!/^\d{1,7}$/.test(value) || Number(value) > (key === 'limit' ? 1000 : 1_000_000)) reject();
    } else if (key === 'or' || key === 'and') {
      if (!value.startsWith('(') || !value.endsWith(')')) reject();
      for (const item of parts(value.slice(1, -1))) predicate(table, item);
    } else if (table === 'staff_commissions' && key === 'passport_list.country' && (query.get('select') || '').includes('passport_list!inner(')) {
      predicate('passport_list', `country.${value}`);
    } else {
      predicate(table, `${key}.${value}`);
    }
    safe.append(key, value);
  }
  if (!safe.has('select')) safe.set('select', previewReadColumns[table]);
  if (!safe.has('limit')) safe.set('limit', '1000');
  return safe;
}

export function previewReadHeaders(source: Headers): Headers {
  if (['accept-profile', 'content-profile'].some(name => source.has(name) && source.get(name) !== 'public')) reject();
  const result = new Headers();
  const requestedAccept = source.get('accept');
  const accept = !requestedAccept || requestedAccept === '*/*' ? 'application/json' : requestedAccept;
  if (!['application/json', 'application/vnd.pgrst.object+json'].includes(accept)) reject();
  result.set('Accept', accept);
  const prefer = source.get('prefer');
  if (prefer) {
    if (!/^count=(exact|planned|estimated)$/.test(prefer)) reject();
    result.set('Prefer', prefer);
  }
  const range = source.get('range');
  if (range) {
    const match = /^(\d{1,7})-(\d{1,7})$/.exec(range);
    if (!match || Number(match[2]) < Number(match[1]) || Number(match[2]) - Number(match[1]) >= 1000 || Number(match[2]) > 1_000_000) reject();
    result.set('Range', range);
    result.set('Range-Unit', 'items');
  }
  return result;
}
