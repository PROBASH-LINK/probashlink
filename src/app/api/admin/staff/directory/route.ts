import {companies, isCompanyId, type CompanyId} from '@/lib/companies/catalog';
import type {StaffDirectory} from '@/lib/master-staff/model';
import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {requireMasterOwner} from '@/lib/security/master-owner';

export async function GET(request: Request) {
  try {
    const actor = await requireMasterOwner(request);
    const company = new URL(request.url).searchParams.get('company') ?? 'all';
    if (company !== 'all' && !isCompanyId(company)) {
      throw new AccessError(400, 'INVALID_FILTER');
    }
    const agencyIds = company === 'all' ? Object.keys(companies) as CompanyId[] : [company];
    const agencies = await Promise.all(agencyIds.map(async agency => {
      async function readPage(page: number) {
        const {data, error} = await actor.supabase.rpc('app_master_staff_directory', {
          p_company: agency, p_search: '', p_role: '', p_page: page,
        });
        const directory = data as StaffDirectory | null;
        if (error || directory?.company !== agency || !Array.isArray(directory.rows)
          || !Number.isSafeInteger(directory.total) || directory.total < 0
          || !Number.isSafeInteger(directory.pageSize) || directory.pageSize < 1) {
          throw new AccessError(503, 'STAFF_SERVICE_UNAVAILABLE');
        }
        return directory;
      }
      const first = await readPage(1);
      const rows = [...first.rows];
      const pageCount = Math.ceil(first.total / first.pageSize);
      for (let page = 2; page <= pageCount; page++) {
        rows.push(...(await readPage(page)).rows);
      }
      return rows.filter(row => row.status !== 'Deleted' && row.status !== 'Transferred')
        .map(({name, role, protected: owner}) => ({name, role, owner, agency}));
    }));
    return Response.json({rows: agencies.flat()}, {headers: privateHeaders});
  } catch (error) {
    return accessFailure(error);
  }
}
