import type {AuditEvent} from './contract';

// Export only audit metadata. Exclude record links, target IDs, free-form content and actor contact details.
const columns=['id','at','agencyId','actorKind','actorId','actorRole','module','action','outcome','source'] as const;
function field(value:string|null){
  const text=value??'';
  const safe=/^[\s\uFEFF]*[=+@-]/u.test(text)||/^[\t\r\n]/u.test(text)?"'"+text:text;
  return '"'+safe.replaceAll('"','""')+'"';
}
export function auditCsv(items:AuditEvent[]){
  return '\uFEFF'+[columns.join(','),...items.map(row=>columns.map(k=>field(row[k])).join(','))].join('\r\n')+'\r\n';
}
