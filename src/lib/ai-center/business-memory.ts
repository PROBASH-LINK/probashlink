import 'server-only';
import type { AiContext } from './server';

/** Private owner context. This key is deliberately absent from publicSettingKeys. */
export const BUSINESS_MEMORY_KEY = 'command_business_memory_v1';
export const BUSINESS_MEMORY_MAX_LENGTH = 60_000;
export type BusinessMemoryFact = { id: string; topic: string; details: string; source: string };
export type BusinessMemorySource = { resource: 'jobs' | 'faqs' | 'info' | 'instructions'; id: number; label: string; excerpt: string };
export type BusinessMemoryConflict = { id: string; topic: string; question: string; sources: BusinessMemorySource[] };
export type BusinessMemory = {
  version: 1;
  updatedAt: string;
  source: string;
  facts: BusinessMemoryFact[];
  conflicts: BusinessMemoryConflict[];
};

export class BusinessMemoryError extends Error {
  constructor() { super('AI_BUSINESS_CONTEXT_UNAVAILABLE'); }
}
const invalid = () => new BusinessMemoryError();
function object(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) throw invalid();
  const keys = Object.keys(value);
  if (keys.length !== fields.length || keys.some(key => !fields.includes(key))) throw invalid();
  return value as Record<string, unknown>;
}
function text(value: unknown, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) throw invalid();
  return value.trim();
}
function id(value: unknown): string {
  const result = text(value, 64);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(result)) throw invalid();
  return result;
}
function list(value: unknown, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw invalid();
  return value;
}
function uniqueIds(rows: { id: string }[]) {
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw invalid();
}

/** The document remains reference data; validating its shape does not grant authority. */
export function validateBusinessMemory(value: unknown): BusinessMemory {
  const input = object(value, ['version', 'updatedAt', 'source', 'facts', 'conflicts']);
  if (input.version !== 1) throw invalid();
  const updatedAt = text(input.updatedAt, 24);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(updatedAt) || !Number.isFinite(Date.parse(updatedAt)) || new Date(updatedAt).toISOString() !== (updatedAt.length === 20 ? updatedAt.replace('Z', '.000Z') : updatedAt)) throw invalid();
  const facts = list(input.facts, 40).map(value => {
    const fact = object(value, ['id', 'topic', 'details', 'source']);
    return { id: id(fact.id), topic: text(fact.topic, 200), details: text(fact.details, 2500), source: text(fact.source, 600) };
  });
  const conflicts = list(input.conflicts, 12).map(value => {
    const conflict = object(value, ['id', 'topic', 'question', 'sources']);
    const sources = list(conflict.sources, 8).map(value => {
      const source = object(value, ['resource', 'id', 'label', 'excerpt']);
      if (!['jobs', 'faqs', 'info', 'instructions'].includes(String(source.resource)) || typeof source.id !== 'number' || !Number.isSafeInteger(source.id) || source.id < 1) throw invalid();
      return { resource: source.resource as BusinessMemorySource['resource'], id: source.id, label: text(source.label, 200), excerpt: text(source.excerpt, 1500) };
    });
    if (new Set(sources.map(source => `${source.resource}:${source.id}`)).size !== sources.length) throw invalid();
    return { id: id(conflict.id), topic: text(conflict.topic, 200), question: text(conflict.question, 1000), sources };
  });
  uniqueIds(facts); uniqueIds(conflicts);
  if (!facts.length && !conflicts.length) throw invalid();
  const result: BusinessMemory = { version: 1, updatedAt, source: text(input.source, 600), facts, conflicts };
  if (JSON.stringify(result).length > BUSINESS_MEMORY_MAX_LENGTH) throw invalid();
  return result;
}

/** Called only after requireAiOwner. Never reads a generic table or writes a setting. */
export async function readBusinessMemory(context: Pick<AiContext, 'db'>): Promise<BusinessMemory | null> {
  try {
    const { data, error } = await context.db.from('ai_settings').select('value').eq('key', BUSINESS_MEMORY_KEY).maybeSingle();
    if (error || typeof data?.value !== 'string' || !data.value.trim() || data.value.length > BUSINESS_MEMORY_MAX_LENGTH) return null;
    return validateBusinessMemory(JSON.parse(data.value));
  } catch { return null; }
}
