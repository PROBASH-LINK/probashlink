import { connectedMedicalDevices, validMedicalBrowserState } from '@/components/master-dashboard/medical-browser-client';
import { requireDashboardMaster } from '@/lib/access-control/master-dashboard';
import { isCompanyId } from '@/lib/companies/catalog';
import { requireCompanyWorkspaces } from '@/lib/companies/server-config';
import { readScopedPortalCompanyReport } from '@/lib/companies/report-gateway';
import { managementOperations } from '@/lib/master-dashboard/management-operations';
import { createOwnerReader } from '@/lib/security/preview-reader';
import { masterOverviewSource, readCentralMasterReport } from '@/lib/master-dashboard/company-report';
import { messagingHealth } from '@/lib/master-dashboard/messaging-health';
import { agencySummary, integrationSummary, registrySummary } from '@/lib/master-dashboard/operational-summary';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';
import { requireMasterOwner } from '@/lib/security/master-owner';
import { workspaceReadOrigin } from '@/lib/security/workspace-origin';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    if (request.headers.has('x-organization-id')) throw new AccessError(400, 'ORGANIZATION_OVERRIDE_DENIED');
    if (!workspaceReadOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403, 'ORIGIN_DENIED');
    const q = new URL(request.url).searchParams, source = q.get('source');
    const { client, authority } = await requireDashboardMaster(source === 'registry' ? 'agency.view' : 'report.view');
    if (q.getAll('source').length !== 1 || (source === 'agency' ? q.size !== 2 : q.size !== 1))
      throw new AccessError(400, 'INVALID_SOURCE');
    const reply = (value: unknown) => Response.json(value, { headers: privateHeaders });
    if (source === 'registry') {
      const { data, error } = await client.rpc('s12_master_overview');
      const summary = !error && registrySummary(data);
      if (!summary) throw new AccessError(error?.code === '42501' ? 403 : 503, 'REGISTRY_UNAVAILABLE');
      return reply(summary);
    }
    if (source !== 'agency' && source !== 'messaging' && source !== 'medical-browser') throw new AccessError(400, 'INVALID_SOURCE');
    // Legacy reports still require their own verified management principal and destination policy.
    const owner = await requireMasterOwner(request);
    if (owner.user.id !== authority.userId) throw new AccessError(403, 'IDENTITY_MISMATCH');
    if (source === 'medical-browser') {
      const { data, error } = await owner.supabase.rpc('app_medical_browser', { p_operation: 'state', p_data: {} });
      if (error || !validMedicalBrowserState(data)) throw new AccessError(error?.code === '42501' ? 403 : 503, 'MEDICAL_STATUS_UNAVAILABLE');
      return reply({ asOf: new Date().toISOString(), connected: connectedMedicalDevices(data).length });
    }
    if (source === 'messaging') {
      const { data, error } = await owner.supabase.rpc('app_messaging_health', { p_company: null });
      if (error) throw new AccessError(error.code === '42501' ? 403 : 503, 'MESSAGING_HEALTH_UNAVAILABLE');
      return reply(integrationSummary(messagingHealth(data)));
    }
    requireCompanyWorkspaces();
    const agency = q.get('agency');
    if (!isCompanyId(agency)) throw new AccessError(400, 'INVALID_COMPANY');
    if (agency === 'alislah') return reply(await managementOperations(await createOwnerReader(request, { request, actor: owner })));
    const selected = masterOverviewSource(agency, process.env);
    const { report, role } = selected === 'central-company-gateway'
      ? await readCentralMasterReport(request, agency, { request, actor: owner })
      : await readScopedPortalCompanyReport(request, agency, owner);
    return reply(agencySummary(agency, selected, role, report));
  } catch (error) { return accessFailure(error); }
}
