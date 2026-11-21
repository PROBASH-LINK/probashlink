import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';
import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { privateHeaders } from '@/lib/security/http';
import { requireMasterOwner } from '@/lib/security/master-owner';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { workspaceReadOrigin } from '@/lib/security/workspace-origin';
import {agencyMetricNames as metrics, agencyReportCsv} from '@/lib/lead-routing/agency-report-csv';
import {missingMasterRpc} from '@/lib/lead-routing/missing-master-rpc';
import type {InquiryRow} from '@/lib/lead-routing/master-communication-report';

export const dynamic = 'force-dynamic';

type Counts = Record<keyof typeof metrics, number>;
type Summary = {revision:string;asOf:string;totals:Counts;agencies:{id:string;name:string;counts:Counts}[]};
type DetailRow = {id?:string;agency?:string|null;routingPreference?:string|null;channel?:string;staff?:string|null};

const allowedAgencies = ['alislah','thawabet','srp','mahmuda','ayman','__central'];
const allowedKeys = new Set(['from','to','startTime','endTime','agency','channel','metric','drillAgency','staff','before','asOf','revision','format']);
const badFilter = () => new AccessError(400,'INVALID_REPORT_FILTER');

function date(value:string|null) {
  if (value===null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw badFilter();
  const at=new Date(value+'T00:00:00.000Z');
  if (!Number.isFinite(at.getTime()) || at.toISOString().slice(0,10)!==value) throw badFilter();
  return value;
}

function readFilters(query:URLSearchParams) {
  for (const key of query.keys()) {
    if (!allowedKeys.has(key) || query.getAll(key).length!==1) throw badFilter();
  }
  const from=date(query.get('from')), to=date(query.get('to'));
  const startTime=query.get('startTime'), endTime=query.get('endTime');
  const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if ((from===null)!==(to===null) || (from && to && from>to) ||
      (startTime===null)!==(endTime===null) ||
      (startTime!==null && (from===null || !clock.test(startTime) || !clock.test(endTime!) ||
        (from===to && startTime>endTime!)))) throw badFilter();
  const agency=query.get('agency'), channel=query.get('channel'), metric=query.get('metric');
  const drillAgency=query.get('drillAgency'), staff=query.get('staff'), before=query.get('before');
  const revision=query.get('revision'), asOf=query.get('asOf'), format=query.get('format');
  if ((agency!==null&&!allowedAgencies.includes(agency)) || (drillAgency!==null&&!allowedAgencies.includes(drillAgency)) ||
      (agency && drillAgency && agency!==drillAgency) || (channel!==null&&!['website','messenger','whatsapp'].includes(channel)) ||
      (metric!==null&&!Object.hasOwn(metrics,metric)) || (!metric && (drillAgency || staff!==null || before!==null)) ||
      (staff!==null && (!/^[^\u0000-\u001f\u007f]{1,120}$/.test(staff) || !(agency || drillAgency))) ||
      (before!==null && !/^[1-9][0-9]{0,17}$/.test(before)) || (format!==null && format!=='csv') ||
      (format==='csv' && metric!==null) || ((format==='csv' || metric!==null) && revision===null) ||
      (revision===null)!==(asOf===null) || (revision!==null && !/^[a-f0-9]{64}$/.test(revision)) ||
      (asOf!==null && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(asOf) ||
        !Number.isFinite(Date.parse(asOf))))) throw badFilter();
  return {from,to,startTime,endTime,agency,channel,metric,drillAgency,staff,before,revision,asOf,format};
}

function counts(value:unknown):value is Counts {
  if (!value || typeof value!=='object') return false;
  const object=value as Record<string,unknown>;
  return Object.keys(metrics).every(key=>typeof object[key]==='number' && Number.isSafeInteger(object[key]) && Number(object[key])>=0);
}

function hasRoutingDetails(row:unknown) {
  if (!row || typeof row!=='object') return false;
  const {routingOptions,routingBlocker}=row as Record<string,unknown>;
  return (routingBlocker===null || typeof routingBlocker==='string') &&
    Array.isArray(routingOptions) && routingOptions.every(option=>
      option && typeof option.agency==='string' && typeof option.reason==='string');
}

const recordedTime=(value:unknown)=>value===null || (typeof value==='string' && Number.isFinite(Date.parse(value)));
function hasRecordedEvidence(row:Partial<InquiryRow>) {
  const {transfer,ingressRetry}=row;
  return recordedTime(row.priorTakenAt) && recordedTime(row.customerRequestedAt) &&
    ((row.fallbackConsent==='unknown' && row.fallbackConsentAt===null) ||
      (row.fallbackConsent==='recorded_change' && typeof row.fallbackConsentAt==='string' && recordedTime(row.fallbackConsentAt))) &&
    (transfer===null || (transfer && ['pending','approved','declined'].includes(transfer.state) &&
      [transfer.fromAgency,transfer.toAgency].every(id=>allowedAgencies.includes(id) && id!=='__central') &&
      typeof transfer.requestedAt==='string' && recordedTime(transfer.requestedAt) && recordedTime(transfer.reviewedAt))) &&
    (ingressRetry===null || (ingressRetry && row.channel==='whatsapp' &&
      ['scheduled','failed','conflict','recovered','unknown'].includes(ingressRetry.state) &&
      Number.isSafeInteger(ingressRetry.attempts) && ingressRetry.attempts>=0 &&
      Number.isSafeInteger(ingressRetry.totalAttempts) && ingressRetry.totalAttempts>=ingressRetry.attempts &&
      [ingressRetry.receivedAt,ingressRetry.nextAt,ingressRetry.failedAt,ingressRetry.conflictAt].every(recordedTime)));
}

export async function GET(request:Request) {
  try {
    if (!centralCommunicationEnabled() || process.env.PROBASHLINK_MASTER_ROUTING_READ!=='enabled')
      throw new AccessError(404,'REPORT_DISABLED');
    if (!workspaceReadOrigin(request,process.env.APP_ORIGIN)) throw new AccessError(403,'INVALID_ORIGIN');
    const auth=await authConfiguration();
    if (auth.preview || auth.url!==ownerPilotOrigin) throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    const {supabase,organizationId}=await requireMasterOwner(request);
    const f=readFilters(new URL(request.url).searchParams);
    const args={
      p_org:organizationId,p_from:f.from,p_to:f.to,p_start_time:f.startTime,p_end_time:f.endTime,
      p_agency:f.agency,p_channel:f.channel,p_metric:f.metric,p_drill_agency:f.drillAgency,p_staff:f.staff,
      p_before:f.before,p_as_of:f.asOf,p_revision:f.revision,
    };
    const primary='app_master_inquiry_report';
    let {data,error}=await supabase.rpc(primary,args);
    const recorded=error && missingMasterRpc(error,primary);
    if (recorded) {
      ({data,error}=await supabase.rpc('app_master_recorded_inquiry_report',args));
    }
    if (error) {
      if (error.code==='42501') throw new AccessError(403,'MASTER_ACCESS_DENIED');
      if (error.code==='40001') throw new AccessError(409,'REPORT_CHANGED');
      if (['22023','22007','22008'].includes(error.code)) throw badFilter();
      if (error.code==='57014') throw new AccessError(503,'REPORT_QUERY_TIMEOUT');
      if (['42P01','42703','42883','PGRST202','PGRST205'].includes(error.code))
        throw new AccessError(503,'REPORT_SCHEMA_UNAVAILABLE');
      if (error.message==='REPORT_AGENCY_DIRECTORY_INCOMPLETE') throw new AccessError(503,'REPORT_AGENCY_DIRECTORY_INCOMPLETE');
      throw new AccessError(503,'REPORT_DATA_UNAVAILABLE');
    }
    if (!data || (recorded && data.coverage!=='recorded') ||
        typeof data.revision!=='string' || !/^[a-f0-9]{64}$/.test(data.revision) ||
        typeof data.asOf!=='string' || !Number.isFinite(Date.parse(data.asOf)))
      throw new AccessError(503,'REPORT_DATA_UNAVAILABLE');
    if (f.metric) {
      const agency=f.drillAgency??f.agency;
      if (!Number.isSafeInteger(data.matchedCount) || data.matchedCount<0 || !Array.isArray(data.items) ||
          data.items.length>Math.min(50,data.matchedCount) ||
          !data.items.every((row:DetailRow|null)=>row && typeof row.id==='string' && /^[1-9]\d{0,18}$/.test(row.id) &&
            (!agency || (row.agency??row.routingPreference??'__central')===agency) &&
            (!f.channel || row.channel===f.channel) && (!f.staff || row.staff===f.staff)) ||
          new Set(data.items.map((row:DetailRow)=>row.id)).size!==data.items.length ||
          (recorded && !data.items.every(hasRecordedEvidence)) ||
          (f.metric==='pending' && !data.items.every(hasRoutingDetails)) ||
          (data.next!==null && (typeof data.next!=='string' || !/^[1-9][0-9]{0,17}$/.test(data.next))))
        throw new AccessError(503,'REPORT_DATA_UNAVAILABLE');
    } else {
      if (!counts(data.totals) || !Array.isArray(data.agencies) || !Array.isArray(data.staff) ||
          !['assignmentTime','completionTime','receiptTime','firstReplyTime'].every(key=>
            Number.isSafeInteger(data.dataGaps?.[key]) && data.dataGaps[key]>=0) ||
          !data.agencies.every((agency:Summary['agencies'][number])=>agency && typeof agency.id==='string' &&
            (!f.agency || f.agency===agency.id) &&
            typeof agency.name==='string' && counts(agency.counts)) ||
          !data.staff.every((staff:{counts?:unknown;agency?:string})=>staff && (!f.agency || f.agency===staff.agency) && counts(staff.counts)))
        throw new AccessError(503,'REPORT_DATA_UNAVAILABLE');
      if (f.format==='csv') return agencyReportCsv(data,f,privateHeaders);
    }
    return Response.json(data,{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
