export type ReportLanguage = 'bn' | 'en';

const english: Record<string, string> = {
 'লিডের অবস্থা, যোগাযোগ ও স্টাফের কাজ—একই হিসাবের ভিত্তিতে।':'Lead status, recorded contact and staff work from the same report.',
 'শুরুর তারিখ':'Start date', 'শেষ তারিখ':'End date', 'দেশ':'Country', 'স্টাফ':'Staff', 'উৎস':'Source',
 'আজ':'Today', 'গতকাল':'Yesterday', 'শেষ ৭ দিন':'Last 7 days', 'শেষ ৩০ দিন':'Last 30 days', 'নিজস্ব সময়':'Custom period',
 'এই পুরোনো লিংকের নির্দিষ্ট হিসাব দেখানো হচ্ছে। পরিচয়ের নাম লুকানো আছে; ফিল্টার নিজে থেকে বদলানো হয়নি।':'This older link keeps its original report filter. Historical identity names are hidden; the filter has not been changed.',
 'স্টাফ ফিল্টার মুছুন':'Clear staff filter',
 'তারিখ পরিবর্তন হয়েছে। নতুন হিসাব দেখতে Show report চাপুন।':'Dates have changed. Select Show report to load the new report.',
 'অসম্পূর্ণ বা আগের হিসাব দেখানো ও export বন্ধ আছে।':'Incomplete or previous results are hidden, and export is disabled.',
 'আবার চেষ্টা করুন':'Retry', 'সম্পূর্ণ রিপোর্ট তৈরি হচ্ছে…':'Preparing the complete report…',
 'সব মিলিয়ে হিসাব নিশ্চিত হওয়ার পর ফলাফল দেখানো হবে।':'Results appear after the complete response has been verified.',
 'সম্পূর্ণ রিপোর্ট':'Complete report',
 'নির্বাচিত সময়ে তৈরি লিডের বর্তমান অবস্থা ও প্রথম সফল যোগাযোগ।':'Current status and first successful recorded contact for leads created in the selected period.',
 'নতুন লিড':'New leads', 'নির্বাচিত সময়ে তৈরি':'Created in the selected period',
 'সফল যোগাযোগ হয়েছে':'Successfully contacted', 'প্রথম সফল recorded outcome পাওয়া গেছে':'First successful recorded outcome found',
 'সফল যোগাযোগ বাকি':'Not yet successfully contacted', 'সফল outcome এখনও নেই':'No successful recorded outcome yet',
 'প্রথম সাড়ার মধ্যম সময়':'Median first response', 'প্রথম সাড়ার মধ্যম':'Median first response',
 'এই ফিল্টারে নতুন লিড নেই। পুরোনো লিডে যোগাযোগ ও বর্তমান বাকি কাজ নিচে আলাদা দেখা যাবে।':'No new leads match these filters. Activity on older leads and current backlog are shown separately below.',
 'এগুলো snapshot-এর বর্তমান status; অতীত দিনের status পুনর্গঠন নয়। সফল যোগাযোগ স্টাফের recorded outcome থেকে গণনা করা হয়; Call Later সফল ধরা হয় না। প্রথম সাড়ার মধ্যম সময় নির্বাচিত সময়ে তৈরি লিডের; স্টাফ অনুযায়ী এটি লিডের বর্তমান owner-এর হিসাবে দেখানো হয়, কলকারী স্টাফের কাজের হিসাব নয়। সাড়ার সময়ের মধ্যে অফিস বন্ধের সময়ও থাকে।':'Statuses reflect this snapshot, not a reconstruction of past-day statuses. Successful contact comes from staff-recorded outcomes; Call Later does not count as successful. Median first response covers leads created in the selected period and is attributed to their current owner, not the calling staff member. Elapsed response time includes non-working hours.',
 'উৎস অনুযায়ী ফলাফল':'Results by source', 'লিডের উৎস':'Lead source', 'যোগাযোগ হয়েছে':'Contacted',
 'কল প্রচেষ্টা*':'Call attempts*', 'সফল কল*':'Successful calls*', 'স্বতন্ত্র যোগাযোগ*':'Unique contacts*',
 'এই ফিল্টারে উৎসের ফলাফল নেই।':'No source results match these filters.',
 '* কলের হিসাব নির্বাচিত সময়ে করা কাজ; পুরোনো লিডে করা কলও অন্তর্ভুক্ত। Interested ও Visit planned শুধু ঐ নির্দিষ্ট বর্তমান status।':'* Call activity covers the selected period, including calls to older leads. Interested and Visit planned refer only to those specific current statuses.',
 'সংযুক্ত তথ্যের সীমা':'Data availability',
 'Sales/Passport conversion এবং campaign/ad-set খরচ বা ROI এখন সংযুক্ত নয় — তাই এগুলো শূন্য হিসেবে দেখানো হয়নি।':'Sales/passport conversion, campaign/ad-set spending and ROI are not connected. They are not reported as zero.',
 'নির্বাচিত সময়ের কাজ ও snapshot-এর বর্তমান দায়িত্ব।':'Work recorded in the selected period, alongside current ownership at the snapshot.',
 'কল প্রচেষ্টা':'Call attempts', 'কলের event সংখ্যা':'Number of recorded call events',
 'সফল কল':'Successful calls', 'এক লিডে একাধিক event হতে পারে':'A lead can have more than one event',
 'স্বতন্ত্র সফল যোগাযোগ':'Unique successful contacts', 'এক লিড একবার গণনা':'Each lead counted once',
 'অর্পিত দায়িত্ব':'Assignments', 'সময়ে নথিবদ্ধ assignment':'Assignments recorded in the selected period',
 'গৃহীত দায়িত্ব':'Accepted assignments', 'সময়ে নথিবদ্ধ acceptance':'Acceptances recorded in the selected period',
 'অফিসে আগমন':'Office arrivals', 'নথিবদ্ধ visit; বাস্তব উপস্থিতির পূর্ণ যাচাই নয়':'Recorded visits; not full verification of physical attendance',
 'বর্তমানে বাকি কাজ':'Current backlog', 'এই অংশ নির্বাচিত lead-creation সময়ের মধ্যে সীমিত নয়':'Not restricted to leads created in the selected period',
 'বর্তমান দায়িত্ব':'Currently owned', 'আজকের সক্রিয় follow-up':'Active follow-ups due today', 'সময় পেরোনো follow-up':'Overdue follow-ups',
 'গ্রহণের সময় পেরিয়েছে':'Acceptance overdue', 'যোগাযোগের সময় পেরিয়েছে':'Contact overdue',
 'স্টাফের তুলনামূলক কাজ':'Staff activity comparison',
 'ডিফল্ট ক্রম: স্বতন্ত্র সফল যোগাযোগ বেশি আগে; সমান হলে নামের ক্রম।':'Default order: most unique successful contacts first, then name for ties.',
 'সাজান':'Sort by', 'স্বতন্ত্র যোগাযোগ':'Unique contacts', 'অর্পিত':'Assigned', 'গৃহীত':'Accepted', 'আজ follow-up':'Follow-ups today',
 'দায়িত্বহীন':'Unassigned', 'দ্রুত প্রথম সাড়া':'Fastest first response',
 'এখানে দেখানোর মতো বর্তমান স্টাফের সারি নেই। পুরোনো রেকর্ডের হিসাব উপরে ও বিস্তারিত তালিকায় আছে।':'No current staff rows to display. Historical records remain included in totals and detail lists.',
 'এই ফিল্টারে স্টাফের কাজ বা বর্তমান দায়িত্ব নেই।':'No staff activity or current ownership matches these filters.',
 'পুরোনো পরিচয়ের নাম স্টাফ তালিকা ও স্টাফ নির্বাচন থেকে লুকানো আছে। মোট হিসাব ও বিস্তারিত তালিকায় তাদের সব রেকর্ড সংরক্ষিত আছে।':'Historical identity names are hidden from the staff table and selector. All their records remain included in totals and detail lists.',
 'কলের কৃতিত্ব recorded caller-এর; নতুন লিড, সেই লিডের প্রথম সাড়ার মধ্যম সময় ও বর্তমান দায়িত্ব বর্তমান owner-এর হিসাবে। একই লিডে একাধিক স্টাফ যোগাযোগ করলে প্রতিটি স্টাফের হিসাবে আসতে পারে, কিন্তু উপরের মোটে একবার। এই ক্রম থেকে লিড বণ্টন বা অনুমতি পরিবর্তন হয় না।':'Call activity is attributed to the recorded caller. New leads, their median first response and current ownership are attributed to the current owner. A lead contacted by several staff can appear for each person, but only once in the overall unique total. This ranking does not change lead allocation or permissions.',
 'ইতিহাস ও পরিচয়ের coverage':'History and identity coverage',
 'পুরোনো পরিচয়ের সংরক্ষিত রিপোর্ট':'Archived identity report', 'নির্বাচিত স্টাফ':'Selected staff',
 'সেশন শেষ হয়েছে। আবার সাইন ইন করুন।':'Your session has ended. Sign in again.',
 'সেশন যাচাই করা যায়নি। আবার চেষ্টা করুন।':'Your session could not be verified. Please retry.',
 'রিপোর্ট আসতে বেশি সময় লাগছে। আবার চেষ্টা করুন।':'The report is taking too long. Please retry.',
 'এই রিপোর্ট দেখার অনুমতি নেই।':'You do not have permission to view this report.',
 'সঠিক তারিখ ও ফিল্টার নির্বাচন করুন। সর্বোচ্চ ৩৬৭ দিনের রিপোর্ট দেখা যাবে।':'Choose valid dates and filters. The maximum report period is 367 days.',
 'সম্পূর্ণ রিপোর্ট পাওয়া যায়নি। আবার চেষ্টা করুন।':'The complete report could not be loaded. Please retry.',
 'অসম্পূর্ণ রিপোর্ট পাওয়া গেছে। আবার চেষ্টা করুন।':'The response was incomplete. Please retry.',
 'রিপোর্ট পাওয়া যায়নি। আবার চেষ্টা করুন।':'The report could not be loaded. Please retry.',
 'রিপোর্টের ফিল্টার বা সেশন বদলেছে। নতুন রিপোর্ট থেকে আবার ডাউনলোড করুন।':'The report filters, language or session changed. Download again from the current report.',
 'রিপোর্ট notification queue-তে যোগ হয়েছে।':'The report was added to the notification queue.',
 'রিপোর্টের ছবি তৈরি করা যায়নি।':'The report image could not be created.',
};

const bengali: Record<string, string> = {
 'AL ISLAH · LEAD CENTER':'AL ISLAH · লিড সেন্টার', 'Lead performance report':'লিডের কাজের রিপোর্ট',
 'Refresh':'হালনাগাদ', 'Report period':'রিপোর্টের সময়সীমা', 'Start date':'শুরুর তারিখ', 'End date':'শেষ তারিখ',
 'Report country':'রিপোর্টের দেশ', 'Report staff':'রিপোর্টের স্টাফ', 'Report source':'রিপোর্টের উৎস',
 'All countries':'সব দেশ', 'All staff':'সব স্টাফ', 'All authorized staff':'অনুমোদিত সব স্টাফ', 'All sources':'সব উৎস',
 'Show report':'রিপোর্ট দেখুন', 'Preparing PNG…':'ছবি তৈরি হচ্ছে…', 'Download PNG':'ছবি ডাউনলোড', 'Preparing…':'তৈরি হচ্ছে…', 'Notify Admin':'অ্যাডমিনকে জানান',
 'Snapshot:':'হিসাবের সময়:', '· Dhaka':'· ঢাকা', 'Lead status snapshot':'নতুন লিডের বর্তমান অবস্থা',
 'Marketing-source outcomes':'লিডের উৎসভিত্তিক হিসাব', 'Source outcomes table; scroll horizontally for all columns':'উৎসের ফলাফলের তালিকা; সব কলাম দেখতে পাশে স্ক্রল করুন',
 'Interested':'আগ্রহী', 'Visit planned':'অফিসে আসার পরিকল্পনা', 'Will Visit Office':'অফিসে আসবেন',
 'Staff Performance Leaderboard':'স্টাফের কাজের তুলনা', 'Sort staff performance':'স্টাফের কাজের ক্রম',
 'Staff performance table; scroll horizontally for all columns':'স্টাফের কাজের তালিকা; সব কলাম দেখতে পাশে স্ক্রল করুন',
 'Overdue follow-up':'সময় পেরোনো ফলো-আপ', 'Unassigned':'দায়িত্বহীন',
 'প্রথম সফল recorded outcome পাওয়া গেছে':'প্রথম সফল যোগাযোগের ফল নথিভুক্ত হয়েছে', 'সফল outcome এখনও নেই':'সফল যোগাযোগের ফল এখনো নেই',
 'কলের event সংখ্যা':'নথিভুক্ত কলের ঘটনা', 'এক লিডে একাধিক event হতে পারে':'এক লিডে একাধিক কল থাকতে পারে',
 'সময়ে নথিবদ্ধ assignment':'নির্বাচিত সময়ে দায়িত্ব অর্পণ', 'সময়ে নথিবদ্ধ acceptance':'নির্বাচিত সময়ে দায়িত্ব গ্রহণ',
 'নথিবদ্ধ visit; বাস্তব উপস্থিতির পূর্ণ যাচাই নয়':'নথিভুক্ত ভিজিট; বাস্তব উপস্থিতির পূর্ণ যাচাই নয়',
 'এই অংশ নির্বাচিত lead-creation সময়ের মধ্যে সীমিত নয়':'এটি নির্বাচিত সময়ে তৈরি লিডের মধ্যে সীমাবদ্ধ নয়',
 'আজকের সক্রিয় follow-up':'আজকের সক্রিয় ফলো-আপ', 'সময় পেরোনো follow-up':'সময় পেরোনো ফলো-আপ', 'আজ follow-up':'আজকের ফলো-আপ',
 'তারিখ পরিবর্তন হয়েছে। নতুন হিসাব দেখতে Show report চাপুন।':'তারিখ পরিবর্তন হয়েছে। নতুন হিসাব দেখতে “রিপোর্ট দেখুন” চাপুন।',
 'অসম্পূর্ণ বা আগের হিসাব দেখানো ও export বন্ধ আছে।':'অসম্পূর্ণ বা আগের হিসাব দেখানো ও ডাউনলোড বন্ধ আছে।',
 'নির্বাচিত সময়ের কাজ ও snapshot-এর বর্তমান দায়িত্ব।':'নির্বাচিত সময়ের কাজ এবং হিসাব নেওয়ার সময়কার দায়িত্ব।',
 'এগুলো snapshot-এর বর্তমান status; অতীত দিনের status পুনর্গঠন নয়। সফল যোগাযোগ স্টাফের recorded outcome থেকে গণনা করা হয়; Call Later সফল ধরা হয় না। প্রথম সাড়ার মধ্যম সময় নির্বাচিত সময়ে তৈরি লিডের; স্টাফ অনুযায়ী এটি লিডের বর্তমান owner-এর হিসাবে দেখানো হয়, কলকারী স্টাফের কাজের হিসাব নয়। সাড়ার সময়ের মধ্যে অফিস বন্ধের সময়ও থাকে।':'এগুলো হিসাব নেওয়ার সময়কার অবস্থা; অতীত দিনের অবস্থা পুনর্গঠন নয়। স্টাফের নথিভুক্ত ফল থেকে সফল যোগাযোগ গণনা হয়; “পরে কল করুন” সফল নয়। প্রথম সাড়ার মধ্যম সময় নির্বাচিত সময়ে তৈরি লিডের। স্টাফভিত্তিক এই সময় লিডের বর্তমান দায়িত্বপ্রাপ্তের হিসাবে দেখানো হয়, কলকারী স্টাফের কাজের হিসাবে নয়। এতে অফিস বন্ধের সময়ও অন্তর্ভুক্ত।',
 '* কলের হিসাব নির্বাচিত সময়ে করা কাজ; পুরোনো লিডে করা কলও অন্তর্ভুক্ত। Interested ও Visit planned শুধু ঐ নির্দিষ্ট বর্তমান status।':'* কলের হিসাবে নির্বাচিত সময়ে পুরোনো লিডে করা কলও অন্তর্ভুক্ত। “আগ্রহী” ও “অফিসে আসার পরিকল্পনা” শুধু সংশ্লিষ্ট বর্তমান অবস্থা বোঝায়।',
 'Sales/Passport conversion এবং campaign/ad-set খরচ বা ROI এখন সংযুক্ত নয় — তাই এগুলো শূন্য হিসেবে দেখানো হয়নি।':'বিক্রয় বা পাসপোর্টে রূপান্তর, বিজ্ঞাপনের খরচ ও বিনিয়োগের ফল এখন সংযুক্ত নয়; তাই এগুলো শূন্য দেখানো হয়নি।',
 'কলের কৃতিত্ব recorded caller-এর; নতুন লিড, সেই লিডের প্রথম সাড়ার মধ্যম সময় ও বর্তমান দায়িত্ব বর্তমান owner-এর হিসাবে। একই লিডে একাধিক স্টাফ যোগাযোগ করলে প্রতিটি স্টাফের হিসাবে আসতে পারে, কিন্তু উপরের মোটে একবার। এই ক্রম থেকে লিড বণ্টন বা অনুমতি পরিবর্তন হয় না।':'কলের হিসাব নথিভুক্ত কলকারীর। নতুন লিড, সেই লিডের প্রথম সাড়ার মধ্যম সময় ও বর্তমান দায়িত্ব বর্তমান দায়িত্বপ্রাপ্তের হিসাবে। একই লিডে একাধিক স্টাফ যোগাযোগ করলে প্রত্যেকের হিসাবে আসতে পারে, কিন্তু উপরের মোটে একবার গণনা হয়। এই ক্রম লিড বণ্টন বা অনুমতি বদলায় না।',
 'ইতিহাস ও পরিচয়ের coverage':'ইতিহাস ও পরিচয়ের তথ্যের পরিধি',
 'রিপোর্টের ফিল্টার বা সেশন বদলেছে। নতুন রিপোর্ট থেকে আবার ডাউনলোড করুন।':'রিপোর্টের ফিল্টার, ভাষা বা সেশন বদলেছে। নতুন রিপোর্ট থেকে আবার ডাউনলোড করুন।',
 'রিপোর্ট notification queue-তে যোগ হয়েছে।':'রিপোর্ট নোটিফিকেশন পাঠানোর সারিতে যোগ হয়েছে।',
};

export function reportText(value: string, language: ReportLanguage) {
 return (language === 'bn' ? bengali : english)[value] ?? value;
}

export function reportErrorText(value: string, language: ReportLanguage) {
 if (Object.hasOwn(english, value)) return reportText(value, language);
 return language === 'bn' ? 'রিপোর্টের কাজ সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।' : 'The report request could not be completed. Please retry.';
}

const countries: Record<string, string> = {
 'Saudi Arabia':'সৌদি আরব', 'Malaysia':'মালয়েশিয়া', 'Europe Country':'ইউরোপের দেশ', 'Italy':'ইতালি', 'Romania':'রোমানিয়া',
 'Kuwait':'কুয়েত', 'Poland':'পোল্যান্ড', 'Qatar':'কাতার', 'Maldives':'মালদ্বীপ', 'Dubai (UAE)':'দুবাই (UAE)',
 'Singapore':'সিঙ্গাপুর', 'MAURITIUS':'মরিশাস', 'Oman':'ওমান', 'South Korea':'দক্ষিণ কোরিয়া', 'UAE':'সংযুক্ত আরব আমিরাত',
 'Laos':'লাওস', 'Brunei':'ব্রুনেই', 'CROATIA':'ক্রোয়েশিয়া', 'Bahrain':'বাহরাইন',
};
export const reportCountry = (value: string, language: ReportLanguage) => language === 'bn' ? countries[value] ?? reportText(value, language) : value;

const values: Record<string, string> = {
 'new':'নতুন', 'pending':'অপেক্ষমাণ', 'interested':'আগ্রহী', 'will visit office':'অফিসে আসবেন', 'not interested':'আগ্রহী নন',
 'call later':'পরে কল করুন', 'no answer':'উত্তর পাওয়া যায়নি', 'wrong number':'ভুল নম্বর', 'unassigned':'দায়িত্বহীন',
 'converted':'রূপান্তরিত', 'closed':'বন্ধ', 'completed':'সম্পন্ন', 'follow up':'ফলো-আপ', 'manual':'সরাসরি এন্ট্রি',
 'unknown':'অজানা', 'unknown source':'অজানা উৎস', 'referral':'রেফারেল', 'website':'ওয়েবসাইট', 'walk in':'সরাসরি আগমন',
};
export function reportValue(value: string, language: ReportLanguage) {
 const readable = value.replaceAll('_', ' ');
 return language === 'bn' ? values[readable.toLowerCase()] ?? reportText(readable, language) : readable;
}
