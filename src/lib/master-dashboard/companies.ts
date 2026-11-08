import {companies as companyBrands,companyLabels,type CompanyId} from '@/lib/companies/catalog';
export {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
/** Master uses short names without changing legal receipt branding. */
export const companies=Object.fromEntries(Object.entries(companyBrands).map(([id,brand])=>[id,{...brand,name:companyLabels[id as CompanyId]}])) as {[K in CompanyId]:Omit<typeof companyBrands[K],'name'>&{name:string}};
