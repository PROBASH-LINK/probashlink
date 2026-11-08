export const aiSections = [
  { slug: 'workspace', label: 'Business assistant', description: 'ব্যবসার পুরোনো operational assistant', icon: 'agent' },
  { slug: 'control', label: 'AI Learning Studio', description: 'Feedback, review ও পরীক্ষিত উন্নতি', icon: 'settings' },
  { slug: 'passport-reader', label: 'Passport Reader', description: 'পাসপোর্ট কপি থেকে তথ্য পড়া ও যাচাই', icon: 'agent' },
  { slug: 'automation', label: 'Automation Center', description: 'দায়িত্ব, follow-up, ভিজিট ও রিপোর্ট', icon: 'automation' },
  { slug: 'ai-agent', label: 'AI Agent', description: 'Agent playground', icon: 'agent' },
  { slug: 'connect-ai', label: 'Connect AI', description: 'Model ও সংযোগ', icon: 'connect' },
  { slug: 'webhook', label: 'Webhook', description: 'Channel ও auto-reply', icon: 'webhook' },
  { slug: 'auto-mod', label: 'Auto Mod', description: 'Moderation তালিকা', resource: 'moderation', icon: 'moderation' },
  { slug: 'ai-jobs', label: 'AI Jobs', description: 'Jobs ও services', resource: 'jobs', icon: 'jobs' },
  { slug: 'ai-faqs', label: 'FAQs', description: 'অনুমোদিত উত্তর', resource: 'faqs', icon: 'faqs' },
  { slug: 'ai-info', label: 'Company Info', description: 'কোম্পানির তথ্য', resource: 'info', icon: 'info' },
  { slug: 'settings', label: 'AI Settings', description: 'Agent instructions', resource: 'instructions', icon: 'settings' },
] as const;
export type AiSection = typeof aiSections[number]['slug'];
export const aiHref = (slug: string) => `/admin/ai/${slug}?company=alislah`;

export const aiPrimarySections = aiSections.filter(item => item.slug === 'control');
export const aiLegacySections = aiSections.filter(item => item.slug !== 'workspace' && item.slug !== 'control');
