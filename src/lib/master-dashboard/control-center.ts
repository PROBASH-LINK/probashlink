import {companies, isCompanyId, type CompanyId} from './companies';
import {masterModules, masterModuleHref, type MasterModuleId} from './menu-routes';
import type {CompanyMetrics, CompanySnapshot, MasterSnapshot} from './model';

export type Language = 'bn' | 'en';
/** A display filter only. Company-specific routes still require a CompanyId. */
export type CompanyScope = CompanyId | 'all';
export type ControlView = 'overview' | 'companies' | 'operations' | 'inbox' | 'finance' | 'staff' | 'settings' | 'reports' | 'menus' | 'paid-services' | 'permissions' | 'marketing' | 'representatives' | 'automation' | 'price-book';
export type ControlAction = {id:string; company:CompanyId; kind:'overdue'|'today'|'new'; count:number; href:string};
export type ControlLink = {
  id:string;
  group:'work'|'inbox'|'finance'|'people'|'setup'|'reports';
  bn:string;
  en:string;
  descriptionBn:string;
  descriptionEn:string;
  href:string;
};

/** One name per view: sidebar, page title, breadcrumb and mobile bar all read from here (owner, 27 Nov 2026). */
export const navLabels:Record<ControlView,{bn:string;en:string}> = {
  'paid-services':{bn:'পেইড সার্ভিস',en:'Paid Services'},
  'price-book':{bn:'দামের তালিকা',en:'Price book'}, // Saudi Hub price book (owner, 27 Nov 2026)
  overview:{bn:'নিয়ন্ত্রণ',en:'Control'},
  companies:{bn:'প্রতিষ্ঠান',en:'Organizations'},
  operations:{bn:'কাজ',en:'Work'},
  inbox:{bn:'ইনবক্স',en:'Inbox'},
  finance:{bn:'অর্থ ও হিসাব',en:'Finance'},
  staff:{bn:'টিম ও অ্যাক্সেস',en:'People & Access'},
  settings:{bn:'সেটিংস',en:'Settings'},
  reports:{bn:'রিপোর্ট',en:'Reports'},
  menus:{bn:'এজেন্সির সব পেজ',en:'Agency pages'},
  permissions:{bn:'অনুমতি ও পরিচয়',en:'Permissions & identity'},
  marketing:{bn:'মার্কেটিং',en:'Marketing'},
  representatives:{bn:'আন্তর্জাতিক প্রতিনিধি',en:'International representatives'},
  automation:{bn:'AI ও অটোমেশন',en:'AI & automation'},
};

/** The five sidebar items and the views folded under each (owner review step 3, 27 Nov 2026). Every view keeps its URL. */
export const navGroups:ReadonlyArray<{view:ControlView;children:ReadonlyArray<ControlView>}> = [
  {view:'overview',children:[]},
  {view:'companies',children:['operations','reports']},
  {view:'finance',children:['paid-services']},
  {view:'inbox',children:[]},
  {view:'settings',children:['staff','price-book','menus']},
];
export function navParent(view:ControlView):ControlView {
  return navGroups.find(group=>group.view===view||group.children.includes(view))?.view ?? 'overview';
}

export function isControlView(value:unknown):value is ControlView {
  return typeof value==='string' && Object.hasOwn(navLabels,value);
}

export function isCompanyScope(value:unknown):value is CompanyScope {
  return value==='all' || isCompanyId(value);
}

export type FounderView = ControlView | 'delegation' | 'security' | 'audit';
export function isFounderView(value:unknown):value is FounderView {
  return value==='delegation'||value==='audit'||value==='security'||isControlView(value);
}

export function grandMasterHref(view:FounderView,scope:CompanyScope) {
  return '/grand-master?'+new URLSearchParams({view,scope});
}

const metricKeys = ['leads','newLeads','passports','staff','conversations','followupsToday','followupsOverdue'] as const;
const companyIds = Object.keys(companies) as CompanyId[];
const isRecord = (value:unknown):value is Record<string,unknown> => typeof value==='object' && value!==null && !Array.isArray(value);
const isTimestamp = (value:unknown):value is string => typeof value==='string' && value.trim()!=='' && Number.isFinite(Date.parse(value));

function validMetrics(value:unknown):value is CompanyMetrics {
  return isRecord(value) && metricKeys.every(key=>Number.isSafeInteger(value[key]) && Number(value[key])>=0);
}

/** Presentation validation; the overview API remains responsible for authorization. */
export function isMasterSnapshot(value:unknown):value is MasterSnapshot {
  if(!isRecord(value) || !isTimestamp(value.checkedAt) || !Array.isArray(value.companies) || value.companies.length!==companyIds.length)return false;
  const seen = new Set<CompanyId>();
  for(const row of value.companies){
    if(!isRecord(row) || !isCompanyId(row.id) || seen.has(row.id) || !isTimestamp(row.checkedAt))return false;
    if(row.status==='available' ? !validMetrics(row.metrics) : row.status!=='unavailable' || row.metrics!==null)return false;
    seen.add(row.id);
  }
  return seen.size===companyIds.length;
}

/** Retain unavailable rows so the interface can show gaps instead of hiding them. */
export function scopeRows(snapshot:MasterSnapshot|null, scope:CompanyScope):CompanySnapshot[] {
  if(!snapshot || !Array.isArray(snapshot.companies) || !isCompanyScope(scope))return [];
  return snapshot.companies.filter(row=>isCompanyId(row.id) && (scope==='all' || row.id===scope));
}

export function inboxHref(company:CompanyId, view?:'leads'|'followups') {
  if(view==='followups'&&company!=='alislah')return masterModuleHref(company,'followups');
  const base=masterModuleHref(company,'crm');
  return view ? base+'?'+new URLSearchParams({view}) : base;
}

/** Each action is a workload count, not a distinct customer or payment decision. */
export function buildActions(snapshot:MasterSnapshot|null, scope:CompanyScope):ControlAction[] {
  const actions:ControlAction[] = [];
  for(const row of scopeRows(snapshot,scope)){
    if(row.status!=='available' || !validMetrics(row.metrics))continue;
    for(const [kind,key] of [['overdue','followupsOverdue'],['today','followupsToday'],['new','newLeads']] as const){
      const count = row.metrics[key];
      if(count>0)actions.push({id:`${row.id}:${kind}`,company:row.id,kind,count,href:inboxHref(row.id,kind==='new'?'leads':'followups')});
    }
  }
  const priority = {overdue:0,today:1,new:2};
  return actions.sort((a,b)=>priority[a.kind]-priority[b.kind] || b.count-a.count || companyIds.indexOf(a.company)-companyIds.indexOf(b.company));
}

type LinkText = Omit<ControlLink,'id'|'href'>;
const moduleText:Record<MasterModuleId,LinkText> = {
  crm:{group:'inbox',bn:'গ্রাহক ইনবক্স',en:'CRM inbox',descriptionBn:'প্রতিষ্ঠানের কথোপকথন দেখুন।',descriptionEn:'Open this organization’s conversations.'},
  followups:{group:'inbox',bn:'ফলো-আপ',en:'Follow-ups',descriptionBn:'প্রতিষ্ঠানের নির্ধারিত ফলো-আপ দেখুন।',descriptionEn:'Review scheduled follow-ups for this organization.'},
  workflow:{group:'work',bn:'ওয়ার্কফ্লো',en:'Workflow',descriptionBn:'মেডিকেল থেকে ম্যানপাওয়ার পর্যন্ত পাসপোর্টের প্রতিটি ধাপ।',descriptionEn:'Medical, Takamol, MOFA, OKALA, VISA and Manpower processing.'},
  'paid-services':{group:'finance',bn:'পেইড সার্ভিস',en:'Paid Services',descriptionBn:'সার্ভিসের আবেদন ও পেমেন্ট।',descriptionEn:'Service requests and payments.'},
  visa:{group:'work',bn:'ভিসা সেন্টার',en:'Visa Center',descriptionBn:'ভিসা ও প্রসেসিংয়ের কাজ দেখুন।',descriptionEn:'Open visa applications and processing.'},
  finance:{group:'finance',bn:'ফাইন্যান্স সেন্টার',en:'Finance Center',descriptionBn:'এজেন্সির বিদ্যমান হিসাব খুলুন।',descriptionEn:'Open the agency’s existing finance pages.'},
  ksa:{group:'finance',bn:'সৌদি আরবের খরচ',en:'KSA Expenses',descriptionBn:'সৌদি আরবের খরচের রেকর্ড দেখুন।',descriptionEn:'Review expense records for Saudi Arabia.'},
  rider:{group:'work',bn:'রাইডারের কাজ',en:'Rider Tasks',descriptionBn:'রাইডারের দায়িত্ব ও কাজ পরিচালনা করুন।',descriptionEn:'Manage rider assignments and tasks.'},
  work:{group:'work',bn:'ওয়ার্ক সেন্টার',en:'Work Center',descriptionBn:'মেডিকেল, তাকামুল ও BMET-এর কাজ।',descriptionEn:'Medical, Takamol and BMET workflows.'},
  offices:{group:'setup',bn:'অফিস ও ক্যাটাগরি',en:'Office & Categories',descriptionBn:'অফিস ও কাজের ক্যাটাগরি পরিচালনা করুন।',descriptionEn:'Manage offices and their categories.'},
  'work-categories':{group:'setup',bn:'কাজের ক্যাটাগরি',en:'Work Categories',descriptionBn:'Normal ও B2B কাজের ক্যাটাগরি দেখুন।',descriptionEn:'Manage Normal and B2B work categories.'},
  tools:{group:'work',bn:'প্রয়োজনীয় টুলস',en:'Tools',descriptionBn:'নথি ও পাসপোর্টের সহায়ক টুলস।',descriptionEn:'Document and passport utilities.'},
  'fit-card':{group:'work',bn:'ফিট কার্ডের সারাংশ',en:'Fit Card Summary',descriptionBn:'অফিসের মেডিকেল সারাংশ PDF তৈরি করুন।',descriptionEn:'Prepare an office medical summary PDF.'},
  reports:{group:'reports',bn:'এজেন্সির রিপোর্ট',en:'Agency reports',descriptionBn:'নির্বাচিত এজেন্সির বিস্তারিত রিপোর্ট।',descriptionEn:'Read reports for the selected agency.'},
  profile:{group:'setup',bn:'আমার প্রোফাইল',en:'My Profile',descriptionBn:'নিজের প্রোফাইলের তথ্য পরিচালনা করুন।',descriptionEn:'Manage your profile information.'},
};

/** Existing page destinations only. Each destination verifies its own access. */
export function controlLinks(company:CompanyId):ControlLink[] {
  if(!isCompanyId(company))return [];
  const companyModule = (legacy:string,isolated:string) => company==='alislah' ? `/management/dashboard${legacy}` : `/management/agencies/${company}?module=${isolated}`;
  const links:ControlLink[] = [
    {id:'hourly-assignments',group:'reports',bn:'দৈনিক স্টাফ বরাদ্দ',en:'Daily staff assignments',descriptionBn:'প্রতিদিনের চ্যাট বরাদ্দ, স্টাফের উত্তর ও উত্তর বাকি।',descriptionEn:'Daily chat assignments, staff replies and chats awaiting reply.',href:`/admin/reports/hourly?company=${company}`},
    {id:'passports',group:'work',bn:'পাসপোর্ট তালিকা',en:'Passport List',descriptionBn:'এজেন্সির পাসপোর্ট রেকর্ড খুলুন।',descriptionEn:'Open the agency’s passport records.',href:companyModule('/passports','passports')},
    {id:'central-services',group:'work',bn:'কেন্দ্রীয় সার্ভিস ও ফি',en:'Central Services & Fees',descriptionBn:'মেডিকেল, তাকামুল ও মানপাওয়ারের আবেদন।',descriptionEn:'Medical, Takamul and manpower requests.',href:`/admin/central-services?company=${company}`},
    {id:'receipts',group:'finance',bn:'পাসপোর্ট পেমেন্ট যাচাই',en:'Passport Payment Verification',descriptionBn:'রসিদ ও যাচাইয়ের বর্তমান অবস্থা দেখুন।',descriptionEn:'Review receipts and verification status.',href:company==='alislah'?'/admin/passport-payments?company=alislah':companyModule('/money-receipt','receipts')},
    {id:'staff',group:'people',bn:'স্টাফ ও প্রবেশাধিকার',en:'Staff Access',descriptionBn:'এজেন্সির টিম ও অনুমতি পরিচালনা করুন।',descriptionEn:'Manage agency staff and their access.',href:`/admin/staff?company=${company}`},
    {id:'workspace',group:'setup',bn:'এজেন্সির ড্যাশবোর্ড',en:'Agency workspace',descriptionBn:'এজেন্সির নিজস্ব ড্যাশবোর্ড খুলুন।',descriptionEn:'Open the agency’s own dashboard.',href:company==='alislah'?'/management/dashboard':`/management/agencies/${company}`},
    {id:'ai-workspace',group:'setup',bn:'AI ও যোগাযোগ',en:'AI Workspace',descriptionBn:'এজেন্সির AI ও যোগাযোগের নিয়ন্ত্রণ।',descriptionEn:'Agency AI and communication controls.',href:`/admin/ai/workspace?company=${company}`},
    {id:'learning',group:'setup',bn:'লার্নিং স্টুডিও',en:'Learning Studio',descriptionBn:'AI-এর উত্তর পর্যালোচনা ও শেখানো।',descriptionEn:'Review AI replies and manage learning.',href:`/admin/ai/control?company=${company}`},
    {id:'settings',group:'setup',bn:'প্রবেশাধিকার ও সেটিংস',en:'Access & Settings',descriptionBn:'মাস্টার অ্যাকাউন্ট ও এজেন্সির পরিচিতি।',descriptionEn:'Owner account and agency identities.',href:`/admin?view=settings&company=${company}`},
    {id:'menus',group:'setup',bn:'এজেন্সির সব পেজ',en:'Agency Pages',descriptionBn:'এজেন্সির বিদ্যমান পেজগুলো খুঁজুন।',descriptionEn:'Browse the agency’s existing pages.',href:`/admin?view=menus&company=${company}`},
    {id:'portfolio-report',group:'reports',bn:'এজেন্সিগুলোর তুলনামূলক রিপোর্ট',en:'Portfolio report',descriptionBn:'এজেন্সিভিত্তিক রেকর্ড ও ফলো-আপ তুলনা।',descriptionEn:'Compare agency records and follow-ups.',href:`/admin?view=reports&company=${company}`},
    {id:'export',group:'reports',bn:'সব এজেন্সির রিপোর্ট ডাউনলোড',en:'Export all agencies',descriptionBn:'সব পাঁচ এজেন্সির বর্তমান CSV রিপোর্ট।',descriptionEn:'Download a current CSV for all five agencies.',href:'/api/admin/overview?format=csv'},
    {id:'meta-triage',group:'inbox',bn:'Meta triage · অমীমাংসিত বার্তা ও কমেন্ট',en:'Meta triage · unbound messages & comments',descriptionBn:'নতুন নম্বর ও অচেনা কমেন্ট সঠিক inquiry-তে বাঁধুন; তার আগে স্টাফ এগুলো দেখে না।',descriptionEn:'Bind new numbers and unknown comments to the right inquiry; staff cannot see them before that.',href:'/admin/meta-triage'},
    ...masterModules.filter(module=>module[company]!==null).map(module=>({id:module.id,...moduleText[module.id],href:masterModuleHref(company,module.id)})),
  ];
  if(company==='alislah')links.push({id:'marketing',group:'setup',bn:'মার্কেটিং এজেন্ট',en:'Marketing Agent',descriptionBn:'ব্যবসার নির্দেশনা, কনটেন্ট পরিকল্পনা ও খসড়া।',descriptionEn:'Business guidance, content planning and drafts.',href:'/admin/marketing?company=alislah'});
  if(company==='alislah')links.push({id:'saudi-recruitment',group:'work',bn:'সৌদি নিয়োগ ও আগমন',en:'Saudi Recruitment & Arrival',descriptionBn:'প্রতিনিধি, বিমানবন্দরে রিসিভ, ইকামা ও যোগদানের যাচাই।',descriptionEn:'Representatives, airport receipt, Iqama and joining verification.',href:'/admin/companies/alislah/workflow?tab=work'});
  if(company==='alislah')links.push({id:'medical-payments',group:'finance',bn:'মেডিক্যাল পেমেন্ট যাচাই',en:'Medical Payment Verification',descriptionBn:'ব্যাংকের জমা ও স্ক্রিনশট মিলিয়ে পেমেন্ট নিশ্চিত করুন।',descriptionEn:'Verify bank credits and payment screenshots.',href:'/admin/medical-payments'});
  if(company==='alislah'&&process.env.NEXT_PUBLIC_TAKAMOL_WORKFLOW_ENABLED==='true')links.push({id:'takamol-payments',group:'finance',bn:'তাকামুল পেমেন্ট যাচাই',en:'Takamol Payment Verification',descriptionBn:'তাকামুলের জমা ও প্রমাণ মিলিয়ে পেমেন্ট নিশ্চিত করুন।',descriptionEn:'Verify Takamol bank credits and payment evidence.',href:'/admin/takamol-payments'});
  links.push({id:'owner-finance',group:'finance',bn:'সঞ্চয় ও দেনা',en:'Savings & Debt',descriptionBn:'নিজ এজেন্সির জমা ও দেনা পরিশোধ খুলুন।',descriptionEn:'Open this agency’s savings deposits and debt repayments.',href:masterModuleHref(company,'finance')+'?tab=savings'});
  return links;
}
