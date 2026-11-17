/** Presentation only: never changes assignment, lead status or notification delivery. */
export default function ApplyLeadDetails({ lead, language = "bn" }: { lead: Record<string, unknown>; language?: "bn" | "en" }) {
  const labels: Record<string, string> = {'হ্যাঁ':'Yes','না':'No','তথ্য নেই':'Not recorded','নির্ধারিত নেই':'Unassigned','পছন্দের কাজ':'Preferred job','জেলা':'District','গন্তব্য দেশ':'Destination','দায়িত্বপ্রাপ্ত স্টাফ':'Assigned staff','পাসপোর্ট প্রস্তুত':'Passport ready','অফিসে আসতে আগ্রহী':'Office visit interest','WhatsApp সম্মতি':'WhatsApp consent','লিডের উৎস':'Lead source'};
  const label = (text: string) => language === 'en' ? labels[text] || text : text;
  const context = lead.response_context && typeof lead.response_context === 'object' && !Array.isArray(lead.response_context)
    ? lead.response_context as Record<string, unknown> : {};
  const value = (...values: unknown[]) => values.find(v => typeof v === 'string' && v.trim()) as string | undefined;
  const answer = (v: unknown) => v === true ? 'হ্যাঁ' : v === false ? 'না' : 'তথ্য নেই';
  const fields = [
    ['পছন্দের কাজ', value(context.preferred_job, lead.trade) || 'তথ্য নেই'],
    ['জেলা', value(context.city, lead.city) || 'তথ্য নেই'],
    ['গন্তব্য দেশ', value(lead.target_country, lead.country) || 'তথ্য নেই'],
    ['দায়িত্বপ্রাপ্ত স্টাফ', value(lead.assigned_to) || 'নির্ধারিত নেই'],
    ['পাসপোর্ট প্রস্তুত', answer(context.passport_ready)],
    ['অফিসে আসতে আগ্রহী', answer(context.office_visit_intent)],
    ['WhatsApp সম্মতি', answer(context.whatsapp_opt_in)],
    ['লিডের উৎস', value(lead.source) || 'তথ্য নেই'],
  ];
  return <details className="mt-3 min-w-0 rounded-2xl border border-line-emerald-200 bg-surface-emerald-50/40 text-left normal-case">
    <summary className="cursor-pointer px-3 py-3 text-xs font-semibold text-ink-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-700">
      {language === 'en' ? 'Application details' : 'আবেদনের তথ্য'} <span className="ml-1 font-normal text-ink-slate-600">#{String(lead.id ?? '—')}</span>
    </summary>
    <dl className="grid grid-cols-1 gap-3 px-3 pb-3 sm:grid-cols-2">
      {fields.map(([title, text]) => <div key={title} className="min-w-0">
        <dt className="text-xs font-normal text-ink-slate-600">{label(title)}</dt>
        <dd className="mt-1 break-words text-sm font-semibold text-ink-slate-800">{label(text)}</dd>
      </div>)}
      {value(lead.notes) && <div className="min-w-0 sm:col-span-2"><dt className="text-xs text-ink-slate-600">{language === 'en' ? 'Application notes' : 'আবেদনের নোট'}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm font-normal text-ink-slate-800">{value(lead.notes)}</dd></div>}
    </dl>
  </details>;
}
