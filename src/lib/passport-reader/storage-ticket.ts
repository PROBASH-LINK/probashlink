import type {CompanyId} from '@/lib/companies/catalog';
import {companyDataOrigin} from '@/lib/companies/business-project';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {isUuid} from '@/lib/security/policy';
import {PASSPORT_READER_BUCKET} from './registration-model';

export function passportUploadDestination(company:CompanyId, reference:unknown, url:unknown, actor?:string, central=false) {
  if (!isUuid(reference) || typeof url !== 'string') throw Error('INVALID_PASSPORT_UPLOAD_TICKET');
  const target = new URL(url);
  const origin = company === 'alislah' || central ? ownerPilotOrigin : companyDataOrigin(company);
  const prefix = '/storage/v1/object/upload/sign/' + PASSPORT_READER_BUCKET + '/' + company + '/';
  const [subject, file, ...extra] = target.pathname.slice(prefix.length).split('/');
  if (target.origin !== origin || target.username || target.password || target.hash ||
      !target.pathname.startsWith(prefix) || !isUuid(subject) || (actor !== undefined && subject !== actor) ||
      file !== reference || extra.length || target.searchParams.size !== 1 || !target.searchParams.get('token')) {
    throw Error('INVALID_PASSPORT_UPLOAD_TICKET');
  }
  return target.href;
}
