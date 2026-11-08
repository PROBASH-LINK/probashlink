import { AiInputError, collections, recordValues, type AiRecord } from './schema';

export const teachingResources = ['jobs', 'faqs', 'info'] as const;
export type TeachingResource = typeof teachingResources[number];
export type TeachingValues = Record<string, string | boolean>;
export type TeachingTarget = { id: number; version: string } | null;
export type TeachingCandidate = { id: number; version: string; values: TeachingValues };
export type TeachingConflict = { resource: TeachingResource; id: number; version: string; title: string; existingExcerpt: string; proposedExcerpt: string; question: string };
export type TeachingReview = { candidates: TeachingCandidate[]; conflicts: TeachingConflict[]; snapshotVersion: string };
export type TeachingDraft = {
  resource: TeachingResource;
  values: TeachingValues;
  summary: string;
  assumptions: string[];
  questions: string[];
};
export type TeachingPreparation = {
  deferred: boolean;
  reason?: string;
  original: string;
  draft?: TeachingDraft;
  candidates: TeachingCandidate[];
  conflicts: TeachingConflict[];
  snapshotVersion?: string;
};

export function teachingObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) throw new AiInputError('TEACHING_INVALID_INPUT');
  return value as Record<string, unknown>;
}
export function teachingKeys(value: Record<string, unknown>, allowed: readonly string[]) {
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new AiInputError('TEACHING_INVALID_INPUT');
}
export function teachingText(value: unknown, max: number, required = true) {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value) || (required && !value.trim())) throw new AiInputError('TEACHING_INVALID_INPUT');
  return value.trim();
}
export function teachingResource(value: unknown): TeachingResource {
  if (!teachingResources.includes(value as TeachingResource)) throw new AiInputError('TEACHING_PUBLIC_FACTS_ONLY');
  return value as TeachingResource;
}
function notes(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 8) throw new AiInputError('TEACHING_INVALID_INPUT');
  return value.map(item => teachingText(item, 600));
}
export function teachingValues(resource: TeachingResource, value: unknown, complete = false): TeachingValues {
  const input = teachingObject(value);
  const fields = collections[resource].fields as Record<string, number>;
  teachingKeys(input, [...Object.keys(fields), ...(resource === 'jobs' ? ['is_active'] : [])]);
  const clean: TeachingValues = {};
  for (const [key, item] of Object.entries(input)) {
    if (key === 'is_active') {
      if (typeof item !== 'boolean') throw new AiInputError('TEACHING_INVALID_INPUT');
      clean[key] = item;
    } else clean[key] = teachingText(item, fields[key], false);
  }
  if (resource === 'jobs' && !Object.hasOwn(clean, 'is_active')) clean.is_active = true;
  if (complete) return recordValues(resource, clean);
  return clean;
}
export function missingTeachingFields(draft: Pick<TeachingDraft, 'resource' | 'values'>) {
  return collections[draft.resource].required.filter(key => !String(draft.values[key] || '').trim());
}
export function teachingDraft(value: unknown, complete = false): TeachingDraft {
  const input = teachingObject(value);
  teachingKeys(input, ['resource', 'values', 'summary', 'assumptions', 'questions']);
  const resource = teachingResource(input.resource);
  const draft = { resource, values: teachingValues(resource, input.values, complete), summary: teachingText(input.summary, 1000), assumptions: notes(input.assumptions), questions: notes(input.questions) };
  if (complete && draft.questions.length) throw new AiInputError('TEACHING_QUESTIONS_REMAIN');
  return draft;
}
export function teachingTarget(value: unknown): TeachingTarget {
  if (value === null) return null;
  const target = teachingObject(value);
  teachingKeys(target, ['id', 'version']);
  if (typeof target.id !== 'number' || !Number.isSafeInteger(target.id) || target.id < 1 || typeof target.version !== 'string' || !/^[a-f0-9]{64}$/.test(target.version)) throw new AiInputError('TEACHING_INVALID_TARGET');
  return { id: target.id, version: target.version };
}
export function teachingSnapshotVersion(value: unknown) {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) throw new AiInputError('TEACHING_REVIEW_REQUIRED');
  return value;
}
const normalized = (value: unknown) => String(value ?? '').normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
export function teachingIdentity(resource: TeachingResource, values: Record<string, unknown>) {
  return normalized(values[resource === 'jobs' ? 'job_title' : resource === 'faqs' ? 'question' : 'topic']);
}
export function sameTeachingValues(resource: TeachingResource, left: Record<string, unknown>, right: Record<string, unknown>) {
  const keys = [...Object.keys(collections[resource].fields), ...(resource === 'jobs' ? ['is_active'] : [])];
  return keys.every(key => (key === 'is_active' ? left[key] === right[key] : String(left[key] ?? '').trim() === String(right[key] ?? '').trim()));
}
export function matchingTeachingRows(resource: TeachingResource, values: TeachingValues, rows: AiRecord[]) {
  const identity = teachingIdentity(resource, values);
  return identity ? rows.filter(row => teachingIdentity(resource, row) === identity) : [];
}
export type TeachingSavePlan = { kind: 'existing' | 'update'; row: AiRecord } | { kind: 'create' };
/** A selected record is mandatory for an existing title/question/topic. */
export function teachingSavePlan(resource: TeachingResource, values: TeachingValues, rows: AiRecord[], target: TeachingTarget, version: (row: AiRecord) => string): TeachingSavePlan {
  if (target) {
    const row = rows.find(item => item.id === target.id);
    if (!row) throw new AiInputError('TEACHING_RECORD_CHANGED');
    if (version(row) !== target.version) throw new AiInputError('TEACHING_RECORD_CHANGED');
    if (sameTeachingValues(resource, values, row)) return { kind: 'existing', row };
    return { kind: 'update', row };
  }
  const matches = matchingTeachingRows(resource, values, rows);
  if (matches.length === 1 && sameTeachingValues(resource, values, matches[0])) return { kind: 'existing', row: matches[0] };
  if (matches.length) throw new AiInputError('TEACHING_SELECT_EXISTING');
  return { kind: 'create' };
}
export function teachingFingerprintInput(draft: TeachingDraft, target: TeachingTarget, snapshotVersion: string) {
  const fields = Object.keys(collections[draft.resource].fields);
  return JSON.stringify([draft.resource, ...fields.map(key => draft.values[key] ?? ''), draft.resource === 'jobs' ? draft.values.is_active : null, target?.id ?? null, target?.version ?? null, snapshotVersion]);
}
