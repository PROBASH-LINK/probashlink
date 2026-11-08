import 'server-only';
import {createHash} from 'node:crypto';
import {record,canonicalJson} from './device-protocol';
import {reportFields} from './validation';
import type {MedicalJobClaim,MedicalLookupOutcome} from './types';
const source='https://wafid.com/en/medical-status-search/';
/** Shape and content integrity for signed local captures. Database enforces
 * freshness for a new commit, after checking an exact idempotent receipt. */
export function verifiedLookup(value:unknown,job:Pick<MedicalJobClaim,'passportNumber'|'nationality'>,now:number,checkFreshness=true):value is MedicalLookupOutcome {
 if(!record(value)||Object.keys(value).some(k=>!['outcome','reason','observation'].includes(k))||!['FIT','UNFIT','PENDING','NOT_FOUND','BLOCKED','FAILED'].includes(String(value.outcome))||
  !(value.reason===null||typeof value.reason==='string'&&/^[A-Z][A-Z0-9_]{2,119}$/.test(value.reason)))return false;
 if(!['FIT','UNFIT','PENDING'].includes(String(value.outcome)))return value.observation===undefined;
 const observation=value.observation;
 if(!record(observation)||Object.keys(observation).sort().join(',')!=='fields,nationality,observedAt,passportNumber,result,sourceHash,sourceUrl'||observation.passportNumber!==job.passportNumber||observation.nationality!==job.nationality||observation.result!==value.outcome||
  observation.sourceUrl!==source||!reportFields(observation.fields)||typeof observation.observedAt!=='string'||typeof observation.sourceHash!=='string')return false;
 const time=Date.parse(observation.observedAt);
 if(!Number.isFinite(time)||checkFreshness&&(time>now+30_000||time<now-180_000)||!/^[a-f0-9]{64}$/.test(observation.sourceHash))return false;
 const content={passportNumber:observation.passportNumber,nationality:observation.nationality,result:observation.result,fields:observation.fields,sourceUrl:observation.sourceUrl,observedAt:observation.observedAt};
 return createHash('sha256').update(canonicalJson(content)).digest('hex')===observation.sourceHash;
}

