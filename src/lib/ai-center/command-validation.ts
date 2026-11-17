import type { CommandTurn } from './command-types';

export class CommandInputError extends Error {}
export function commandObject(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) throw new CommandInputError('AI_COMMAND_INVALID_INPUT');
  return value as Record<string, unknown>;
}
export function commandText(value: unknown, max = 120): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) throw new CommandInputError('AI_COMMAND_INVALID_INPUT');
  return value.trim();
}
export function commandMessage(value: unknown, max = 4000): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) throw new CommandInputError('AI_COMMAND_INVALID_INPUT');
  return value.trim();
}
export function commandId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new CommandInputError('AI_COMMAND_INVALID_RECORD');
  return value;
}
export function commandUuid(value: unknown): string {
  const result = commandText(value, 36);
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(result)) throw new CommandInputError('AI_COMMAND_INVALID_RECORD');
  return result;
}
export function commandDate(value: unknown): string {
  const result = commandText(value, 10);
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(result) || !Number.isFinite(Date.parse(`${result}T12:00:00Z`)) || new Date(`${result}T12:00:00Z`).toISOString().slice(0, 10) !== result) throw new CommandInputError('AI_COMMAND_INVALID_DATE');
  return result;
}
export function commandToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function resolveCommandDate(value: unknown, now = new Date()): string {
  const text = commandText(value, 40).toLowerCase();
  const offset = ({today:0,tomorrow:1,'day after tomorrow':2,'আজ':0,'আজকে':0,'আগামীকাল':1,'পরশু':2} as Record<string, number>)[text];
  const result = offset === undefined ? commandDate(text) : new Date(Date.parse(`${commandToday(now)}T12:00:00Z`) + offset * 86400000).toISOString().slice(0,10);
  const days = (Date.parse(`${result}T12:00:00Z`) - Date.parse(`${commandToday(now)}T12:00:00Z`)) / 86400000;
  if (days < 0 || days > 366) throw new CommandInputError('AI_COMMAND_INVALID_DATE');
  return result;
}
/** Quotes protect PostgREST grammar; wildcard characters are never accepted from a lookup. */
export function commandFilter(value: string): string {
  if (/[%*\\\u0000-\u001f\u007f]/.test(value)) throw new CommandInputError('AI_COMMAND_INVALID_SEARCH');
  return `"${value.replace(/"/g, '\\"')}"`;
}
export function commandNameFilter(value: string): string {
  if (value.includes('_')) throw new CommandInputError('AI_COMMAND_INVALID_SEARCH');
  // Wildcards are added only by trusted code, after validating the literal input.
  return `"%${commandFilter(value).slice(1, -1)}%"`;
}
export function commandPhone(value: unknown): string {
  const text = commandText(value, 25);
  if (!/^\+?[\d ()-]{8,25}$/.test(text)) throw new CommandInputError('AI_COMMAND_INVALID_PHONE');
  let phone = text.replace(/\D/g, '');
  if (phone.startsWith('00')) phone = phone.slice(2);
  if (/^01[3-9]\d{8}$/.test(phone)) phone = `88${phone}`;
  if (!/^[1-9]\d{7,14}$/.test(phone) || (phone.startsWith('880') && !/^8801[3-9]\d{8}$/.test(phone))) throw new CommandInputError('AI_COMMAND_INVALID_PHONE');
  return phone;
}
export function commandInput(body: Record<string, unknown>): {message:string; history:CommandTurn[]} {
  commandObject(body, ['message','history']);
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 4000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(message)) throw new CommandInputError('AI_COMMAND_INVALID_INPUT');
  const values = body.history ?? [];
  if (!Array.isArray(values) || values.length > 12 || values.length % 2) throw new CommandInputError('AI_COMMAND_INVALID_HISTORY');
  const history = values.map((value, i) => {
    const row = commandObject(value, ['role','text']);
    if (row.role !== (i % 2 === 0 ? 'user' : 'ai') || typeof row.text !== 'string' || !row.text.trim() || row.text.length > 6000) throw new CommandInputError('AI_COMMAND_INVALID_HISTORY');
    return {role:row.role, text:row.text} as CommandTurn;
  });
  if (history.reduce((sum,row) => sum + row.text.length, message.length) > 24_000) throw new CommandInputError('AI_COMMAND_INVALID_HISTORY');
  return {message, history};
}
