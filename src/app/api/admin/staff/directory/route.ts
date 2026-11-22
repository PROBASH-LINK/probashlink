import {companies, isCompanyId, type CompanyId} from '@/lib/companies/catalog';
import {scopedStaffDirectory} from '@/lib/master-staff/contracts';
import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {requireMasterOwner} from '@/lib/security/master-owner';

export async function GET(request: Request) {
  try {
    const actor = await requireMasterOwner(request);
    const query = new URL(request.url).searchParams;
    const company = query.get('company') ?? 'all';
    if ((company !== 'all' && !isCompanyId(company)) || query.getAll('company').length > 1) {
      throw new AccessError(400, 'INVALID_FILTER');
    }
    const agencyIds = company === 'all' ? Object.keys(companies) as CompanyId[] : [company];
    async function readAgency(agency:CompanyId) {
      async function readPage(page: number) {
        const {data, error} = await actor.supabase.rpc('app_master_staff_directory', {
          p_company: agency, p_search: '', p_role: '', p_page: page,
        });
        if (error) throw new AccessError(error.code === '42501' ? 403 : 503,
          error.code === '42501' ? 'STAFF_ACCESS_DENIED' : 'STAFF_SERVICE_UNAVAILABLE');
        return scopedStaffDirectory(data,agency,page);
      }
      const first = await readPage(1);
      const rows = [...first.rows];
      const pageCount = Math.ceil(first.total / first.pageSize);
      for (let page = 2; page <= pageCount; page++) {
        rows.push(...(await readPage(page)).rows);
      }
      return rows.filter(row => row.status !== 'Deleted' && row.status !== 'Transferred')
        .map(({name, role, protected: owner}) => ({name, role, owner, agency}));
    }
    const rows:Awaited<ReturnType<typeof readAgency>>=[];
    // Keep cross-agency review bounded as the configured registry grows.
    const concurrency=4;
    for(let offset=0;offset<agencyIds.length;offset+=concurrency) {
      const batch=await Promise.all(agencyIds.slice(offset,offset+concurrency).map(readAgency));
      for(const agencyRows of batch) rows.push(...agencyRows);
    }
    return Response.json({rows}, {headers: privateHeaders});
  } catch (error) {
    return accessFailure(error);
  }
}
