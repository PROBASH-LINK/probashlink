export type Offer = {service:string;agency:string;name:string;country:string;work:string;bn:string;en:string};
export type IntakeJob = {
  id:string;lease:string;disposition:string;text:string|null;offers:Offer[];
  country?:string|null;work?:string|null;requestedAgency?:string|null;clarifications?:number;
};
const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const matches=(text:string,alias:string)=>alias.length>0 && (' '+text+' ').includes(' '+normalize(alias)+' ');
const countryNames:Record<string,string[]>={
  'saudi-arabia':['Saudi Arabia','Saudi','KSA','সৌদি আরব','সৌদি','সৌদিতে','সৌদি আরবে'],
  malaysia:['Malaysia','মালয়েশিয়া','মালয়েশিয়ায়','মালয়েশিয়াতে'],
  qatar:['Qatar','কাতার','কাতারে'],uae:['UAE','United Arab Emirates','আমিরাত','দুবাই'],
};
const workNames:Record<string,string[]>={
  'factory-worker':['factory','কারখানা','কারখানায়','ফ্যাক্টরি','ফ্যাক্টরিতে'],
  'petrol-pump':['petrol pump','petrol station','পেট্রোল পাম্প'],
  'plantation-worker':['plantation','বাগানের কাজ','প্ল্যান্টেশন'],
  'service-sector':['service sector','সেবা খাত'], 'super-shop':['super shop','supermarket','সুপার শপ','সুপারশপ'],
  'residential-hotel':['residential hotel','আবাসিক হোটেল'], 'coffee-shop-worker':['coffee shop','কফি শপ'],
  'food-delivery-bike':['bike delivery','bike rider','ফুড ডেলিভারি বাইক','বাইকে ডেলিভারি'],
  'food-delivery-car':['car delivery','food delivery car','গাড়িতে ডেলিভারি'],
  'indoor-cleaner':['indoor cleaner','ইনডোর ক্লিনার'], 'restaurant-worker':['restaurant','restaurant worker','রেস্টুরেন্ট','রেস্তোরাঁ'],
  'warehouse-worker':['warehouse','ওয়্যারহাউস','গুদাম','গুদামে'],
};
const agencyNames:Record<string,string[]>={
  alislah:['al islah','al-islah','আল ইসলাহ','আল-ইসলাহ'],srp:['SRP','এসআরপি','এস আর পি'],
  thawabet:['Thawabet','থাওয়াবেত','থাওয়াবেট','থাওয়াবেত'],mahmuda:['Mahmuda Global','মাহমুদা গ্লোবাল','মাহমুদা'],
  ayman:['Fly Ayman','ফ্লাই আয়মান','ফ্লাই আইমান'],
};
// Information-directory entries are topics. A country and job match cannot
// establish the existence, price, conditions or timing of a vacancy.
const human=/\b(human|agent|representative|staff|operator|complaints?|refunds?|guarantee\w*|salar(?:y|ies)|wages?|pay(?:ment)?|fees?|costs?|prices?|visas?|passports?|vacanc(?:y|ies)|hiring|openings?|licen[cs]\w*|approvals?|timelines?|processing time|how (?:long|soon|much)|when (?:can|will)|job offers?|available (?:jobs?|positions?)|(?:jobs?|positions?) available)\b|বেতন|মজুরি|খরচ|টাকা|ফি(?:\s|[?।!]|$)|ভিসা|পাসপোর্ট|অভিযোগ|ফেরত|স্টাফ|মানুষের|কর্মকর্তা|প্রতিনিধি|গ্যারান্টি|নিশ্চয়তা|নিশ্চয়তা|লাইসেন্স|লাইসেন্?স|শূন্যপদ|নিয়োগ চলছে|নিয়োগ চলছে|কত\s*(?:দিন|সময়|সময়|মাস)|কবে|চাকরি (?:খালি|আছে)|লোক নিচ্ছে/iu;
const uncertain=/\b(not|except|instead|either|versus|change|switch)\b|চাই না|বাদে|বদল|পরিবর্তন|অন্য এজেন্সি|নয়|নয়/iu;
export function catalogQuestion(text:string) {
  if (/(?:which|what|list(?: of)?)\s+(?:destination\s+)?countr(?:y|ies)\b|(?:কোন কোন|কী কী|কি কি|কোনসব)\s*দেশ|দেশ(?:ের|গুলোর)?\s*তালিকা/iu.test(text)) return 'catalogue_countries';
  if (/(?:which|what|list(?: of)?)\s+(?:(?:types?|kinds?)\s+of\s+)?(?:jobs?|work|categories|roles|trades)\b|(?:কী কী|কি কি|কোন কোন|কী ধরনের|কি ধরনের)\s*(?:কাজ|চাকরি)|(?:কাজ|চাকরি)(?:ের|র)?\s*তালিকা/iu.test(text)) return 'catalogue_jobs';
  return null;
}
export function intakeEvidence(job:IntakeJob) {
  const raw=job.text||'',text=normalize(raw);
  const language=/[\u0980-\u09FF]/.test(raw)?'bn':'en';
  const countries=new Set<string>(),works=new Set<string>(),agencies=new Set<string>();
  for (const offer of job.offers) {
    if ([offer.country,...countryNames[offer.country]||[]].some(a=>matches(text,a))) countries.add(offer.country);
    if ([offer.work,offer.bn,offer.en,...workNames[offer.work]||[]].some(a=>matches(text,a))) works.add(offer.work);
    if ([offer.agency,offer.name,...agencyNames[offer.agency]||[]].some(a=>matches(text,a))) agencies.add(offer.agency);
  }
  // Preserve an agency explicitly named even when it currently has no coverage.
  for(const [id,names] of Object.entries(agencyNames)) if(names.some(a=>matches(text,a))) agencies.add(id);
  const country=[...countries][0]||job.country||null, work=[...works][0]||job.work||null;
  const agency=[...agencies][0]||job.requestedAgency||null;
  const unclearAgency=agencies.size===0 && /\bagency\b|\binternational\b|এজেন্সি|এজেন্সী|ইন্টারন্যাশনাল/i.test(raw)
    && !/\b(any agency|no preference)\b|যেকোনো এজেন্সি|যেকোন এজেন্সি|পছন্দ নির্দিষ্ট করিনি/i.test(raw);
  const conflict=uncertain.test(raw)||unclearAgency||countries.size>1||works.size>1||agencies.size>1
    || Boolean(job.country&&country!==job.country||job.work&&work!==job.work||job.requestedAgency&&agency!==job.requestedAgency);
  const sensitive=human.test(raw);
  const services=[...new Set(job.offers.filter(o=>o.country===country&&o.work===work&&(!agency||o.agency===agency)).map(o=>o.service))];
  return {language,country,work,agency,conflict,sensitive,services};
}
