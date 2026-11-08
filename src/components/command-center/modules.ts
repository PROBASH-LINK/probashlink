import { allowedManagementModules } from '@/lib/security/management-access';
import { leadInboxHref, leadInboxPath } from '@/lib/leads/navigation';
export const modules = [
  ['Dashboard', '', 'Business overview সারসংক্ষেপ'],
  ['Passport list', '/passports', 'Clients passport database পাসপোর্ট'],
  ['Workflow Status', '/passports/workflow', 'Visa documents processing প্রসেসিং'],
  ['Lead Center', '/whatsapp-chat', 'Live Chat Inbox messages Follow-ups reports কথোপকথন'],
  ['Money receipts', '/money-receipt', 'Payments collection রসিদ'],
  ['Paid Services', '/paid-services', 'Contact Medical Takamul Manpower paid services পেইড সার্ভিস'],
  ['Finance Center', '/finance-center', 'Staff commission Savings Debt Money return সঞ্চয় দেনা কমিশন ফেরত'],
  ['KSA Expenses', '/ksa-expenses', 'KSA visa expense KSA work expense সৌদি ভিসা কাজ খরচ'],
  ['Staff directory', '/staff-list', 'Team staff টিম'],
  ['Rider tasks', '/rider-tasks', 'Delivery tasks rider'],
  ['Office & Categories', '/office-categories', 'Processing offices Work categories Takamol categories অফিস ক্যাটাগরি'],
  ['Work Categories', '/work-category-catalogue', 'Normal B2B work trade categories কাজ ক্যাটাগরি পেশা'],
  ['Work Center', '/work-center', 'Medical Takamol BMET মেডিকেল তাকামল বিএমইটি'],
  ['Tools', '/tools', 'Fit Card PDF Passport Progress tracking ফিট কার্ড পাসপোর্ট অনুসন্ধান টুলস'],
  ['Visa center', '/visa-apply', 'Visa stamping আবেদন'],
  ['Reports', '/reports', 'Business report রিপোর্ট'],
  ['My profile', '/profile', 'Account settings প্রোফাইল'],
] as const;
export const moduleHref = (suffix: string) => suffix === '/my-leads' ? leadInboxHref() : `/management/dashboard${suffix}`;
export const companyMenuPaths = ['', '/whatsapp-chat', '/passports', '/money-receipt', '/paid-services'] as const;

// Match the existing sidebar's presentation rules. This only chooses navigation
// links; the verified server session/permissions remain the authorization gate.
export function visibleModules(profile: { name: string; role?: string; username?: string }) {
  const allowed = allowedManagementModules(profile.role);
  return companyMenuPaths.flatMap(path => modules.filter(item => item[1] === path && (allowed === null || allowed.has(item[1]))));
}

export const navigationGroups = [
 {id:'overview',label:'Overview',paths:['']},
 {id:'leads',label:'Lead Center',paths:['/whatsapp-chat']},
 {id:'passports',label:'Passport List',paths:['/passports']},
 {id:'workflow',label:'Workflow Status',paths:['/passports/workflow']},
 {id:'finance',label:'Money Receipts',paths:['/money-receipt']},
 {id:'paid-services',label:'Paid Services',paths:['/paid-services']},
];
export function activeModule(pathname:string,view?:string|null){
 if((pathname===leadInboxPath&&view==='leads')||pathname==='/management/dashboard/my-leads')return modules.find(m=>m[1]==='/whatsapp-chat');
 return [...modules].sort((a,b)=>b[1].length-a[1].length).find(m=>pathname===`/management/dashboard${m[1]}` || (m[1]!==''&&pathname.startsWith(`/management/dashboard${m[1]}/`)));
}
