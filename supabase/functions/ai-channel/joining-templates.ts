// Shared by the website, template provisioning and the Meta delivery worker.
export const joiningTemplates = {
  agent_received: { name: 'alislah_agent_application_received', language: 'bn', text: 'AL ISLAH INTERNATIONAL-এ আপনার এজেন্ট আবেদনটি গ্রহণ করা হয়েছে। আবেদনটি পর্যালোচনার পর অনুমোদনের সিদ্ধান্ত জানানো হবে। আবেদন সংক্রান্ত সহায়তার জন্য আমাদের অফিসে যোগাযোগ করুন।' },
  agent_approved: { name: 'alislah_agent_application_approved', language: 'bn', text: 'AL ISLAH INTERNATIONAL-এ আপনার এজেন্ট আবেদন অনুমোদিত হয়েছে। আপনার নির্ধারিত রিলেশন ম্যানেজারের সঙ্গে পরবর্তী ধাপ ও অ্যাকাউন্টে প্রবেশের বিষয়ে যোগাযোগ করুন। লগইন পৃষ্ঠা: https://alislahint.com/login' },
  remote_approved: { name: 'alislah_remote_staff_approved', language: 'bn', text: 'AL ISLAH INTERNATIONAL-এ আপনার রিমোট স্টাফ আবেদন অনুমোদিত হয়েছে। আপনার নির্ধারিত টিম লিডারের সঙ্গে কাজের পরবর্তী ধাপ ও অ্যাকাউন্টে প্রবেশের বিষয়ে যোগাযোগ করুন। লগইন পৃষ্ঠা: https://alislahint.com/login' },
} as const;
export type JoiningKind = keyof typeof joiningTemplates;
export const loginTemplate = { name: 'probash_link_login_code', language: 'en_US' } as const;

// Approval is separate from application acceptance; these texts never promise
// provisioned portal access or tell users to use the retired four-digit login.
export const joiningTemplateRequests = [
  ...Object.values(joiningTemplates).map(template => ({ name: template.name, language: template.language, category: 'UTILITY', components: [{ type: 'BODY', text: template.text }] })),
  { ...loginTemplate, category: 'AUTHENTICATION', message_send_ttl_seconds: 300, components: [
    { type: 'BODY', add_security_recommendation: true },
    { type: 'FOOTER', code_expiration_minutes: 5 },
    { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: 'Copy Code' }] },
  ] },
];






