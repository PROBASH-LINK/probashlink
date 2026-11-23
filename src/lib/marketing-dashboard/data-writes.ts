import {communicationWritesEnabled} from '@/lib/lead-routing/communication-mode';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import type {RecordSection} from './contract';

/** CRM lead edits use native record authority. Only marketplace work follows the communication rollout. */
export function marketingWritesEnabled(section:RecordSection){
  if(previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')return false;
  return section==='leads'||(section!=='adLeads'&&communicationWritesEnabled());
}
