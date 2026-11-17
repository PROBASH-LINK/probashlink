import {companyDetails} from '@/lib/companies/catalog';
import type {CompanyId} from './companies';

// Master workspace branding is separate from public-site and chat branding.
export const masterCompanyLogos:Record<CompanyId,string>={
 alislah:'/images/master-dashboard/alislah-logo-20261018.jpg',
 thawabet:'/images/master-dashboard/thawabet-logo-20261018.jpg',
 srp:companyDetails.srp.logo,
 mahmuda:companyDetails.mahmuda.logo,
 ayman:companyDetails.ayman.logo,
};
