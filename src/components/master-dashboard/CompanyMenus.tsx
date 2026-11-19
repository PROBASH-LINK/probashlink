'use client';
import {ArrowUpRight} from 'lucide-react';
import {companies,type CompanyId} from '@/lib/master-dashboard/companies';
import {companyDetails} from '@/lib/companies/catalog';
import {masterDestination} from '@/lib/master-dashboard/menu-routes';
import s from './master-dashboard.module.css';

const legacyMenus:Record<'alislah'|'thawabet',Array<{label:string;links:Array<[string,string]>}>>={
 alislah:[
  {label:'Marketing',links:[['Marketing Agent','/admin/marketing?company=alislah']]},
  {label:'Passport Center',links:[['Visa Center','/management/dashboard/visa-apply']]},
  {label:'Finance',links:[['Finance Center','/management/dashboard/finance-center'],['KSA Expenses','/management/dashboard/ksa-expenses']]},
  {label:'Team & Operations',links:[['Staff Access','/admin/staff?company=alislah'],['Rider Tasks','/management/dashboard/rider-tasks'],['Work Center','/management/dashboard/work-center'],['Office & Categories','/management/dashboard/office-categories']]},
  {label:'Tools',links:[['Tools','/management/dashboard/tools']]},
  {label:'Reports & Settings',links:[['Reports','/management/dashboard/reports'],['My Profile','/management/dashboard/profile']]},
 ],
 thawabet:[
  {label:'Passport Center',links:[['Workflow','/management/companies/thawabet?module=workflow']]},
  {label:'Finance',links:[['Finance Center','/management/companies/thawabet?module=expenses']]},
  {label:'Team & Operations',links:[['Staff Access','/admin/staff?company=thawabet'],['Rider Tasks','/management/companies/thawabet?module=rider'],['Work Center','/management/companies/thawabet?module=work-center'],['Office & Categories','/management/companies/thawabet?module=office-categories']]},
  {label:'Tools',links:[['Tools','/management/companies/thawabet?module=tools']]},
  {label:'Reports & Settings',links:[['Reports','/management/companies/thawabet?module=reports'],['My Profile','/management/companies/thawabet?module=account']]},
 ],
};

function companyMenus(company:CompanyId){return company==='alislah'?legacyMenus.alislah:legacyMenus.thawabet.map(group=>({...group,links:[...group.links.map(([label,path])=>[label,path.replaceAll('thawabet',company)] as [string,string]),...((company==='mahmuda'||company==='ayman')&&group.label==='Team & Operations'?[['Work Categories',`/management/companies/${company}?module=categories`] as [string,string]]:[])]}));}
export default function CompanyMenus({company}:{company:CompanyId}){
 return <section aria-label="Company menus">
  <div className={s.sectionHeading}><div><h2>Company menus</h2><p>Select a company to open its existing pages.</p></div>
   <span className={s.selectedCompanyBadge}>{companies[company].name}{company==='mahmuda'?<> · {companyDetails.mahmuda.affiliation}</>:companies[company].license&&<> · {companies[company].license}</>}</span>
  </div>
  <div className={s.operationsGrid}>{companyMenus(company).map(group=><section className={s.panel} key={`${company}:${group.label}`}><div className={s.panelTitle}><div><h2>{group.label}</h2><p>{companies[company].name}</p></div></div><div className={s.companyMenuLinks}>{group.links.map(([label,href])=><a key={href} href={masterDestination(href,company)}><span>{label}</span><ArrowUpRight size={17}/></a>)}</div></section>)}</div>
 </section>;
}
