import { ClipboardCheck, PlaneTakeoff, ShieldCheck, Stamp, Stethoscope, type LucideIcon } from 'lucide-react';
import { money } from '@/app/medical/customer/portal-api';
import { mofaAttestationServiceFeeMinor, policeClearanceServiceFeeMinor, saudiHubFromMinor } from '@/lib/saudi-hub/pricing';

// The Saudi Hub (owner, 27 Nov 2026): the five pre-departure services, in the order a passenger needs them. The header
// mega menu and the /saudi-hub page share this list. Only the Medical service is open today; the others are announced
// and link to their section of the hub page until their own flows exist.
export type SaudiServiceId = 'medical' | 'takamol' | 'police_clearance' | 'mofa_attestation' | 'pre_departure_pack';
export interface SaudiService {
  id: SaudiServiceId; Icon: LucideIcon; open: boolean; href: string;
  name: string; blurb: string; price: string; detail: string;
}
type Translate = (bn: string, en: string) => string;
type Href = (path: string, updates?: Record<string, string | undefined>) => string;

export function saudiServices({ t, lang, href, medicalFromMinor }: { t: Translate; lang: 'bn' | 'en'; href: Href; medicalFromMinor: number }): SaudiService[] {
  const from = (minor: number) => t(money(minor, lang) + ' থেকে', 'from ' + money(minor, lang));
  const plusOfficial = (minor: number) => t('সার্ভিস ফি ' + money(minor, lang) + ' + সরকারি ফি', 'Service fee ' + money(minor, lang) + ' + official fee');
  return [
    { id: 'medical', Icon: Stethoscope, open: true, href: href('/medical-booking'),
      name: t('মেডিকেল পরীক্ষা', 'Medical test'), blurb: t('Wafid স্লিপ ও সেন্টারে পরীক্ষা', 'Wafid slip and the test at the centre'),
      price: from(medicalFromMinor),
      detail: t('সেন্টারের ফি ও Wafid স্লিপ আলাদা দেখানো হয়; সার্ভিস ফি নরমাল বা প্রিমিয়াম। আগে শুধু স্লিপ ফি।', 'The centre fee and the Wafid slip are shown separately; the service fee is normal or premium. Only the slip fee upfront.') },
    { id: 'takamol', Icon: ClipboardCheck, open: false, href: href('/saudi-hub') + '#takamol',
      name: t('Takamol দক্ষতা পরীক্ষা', 'Takamol skills test'), blurb: t('প্রশিক্ষণ, মক টেস্ট ও SVP বুকিং', 'Training, mock test and SVP booking'),
      price: from(saudiHubFromMinor.takamol),
      detail: t('সরকারি ফি USD 85 (৳১২৫ হারে) + সার্ভিস ফি: শুধু স্লিপ, নরমাল বা প্রিমিয়াম। নরমাল ও প্রিমিয়ামে হাতে-কলমে প্রশিক্ষণ ও মক টেস্ট।', 'Official fee USD 85 (at ৳125) + service fee: slip only, normal or premium. Normal and premium include hands-on training and a mock test.') },
    { id: 'police_clearance', Icon: ShieldCheck, open: false, href: href('/saudi-hub') + '#police_clearance',
      name: t('পুলিশ ক্লিয়ারেন্স', 'Police clearance'), blurb: t('আবেদন থেকে সার্টিফিকেট পর্যন্ত', 'From application to certificate'),
      price: plusOfficial(policeClearanceServiceFeeMinor),
      detail: t('অনলাইন আবেদন, চালান, থানার ভেরিফিকেশনের ফলো-আপ ও সার্টিফিকেট সংগ্রহ।', 'Online application, payment challan, follow-up of the police verification and collection of the certificate.') },
    { id: 'mofa_attestation', Icon: Stamp, open: false, href: href('/saudi-hub') + '#mofa_attestation',
      name: t('MOFA সত্যায়ন', 'MOFA attestation'), blurb: t('সনদ ও কাগজপত্রের সত্যায়ন', 'Attestation of certificates and documents'),
      price: t('সার্ভিস ফি ' + money(mofaAttestationServiceFeeMinor.normal, lang) + ' থেকে + সরকারি ফি', 'Service fee from ' + money(mofaAttestationServiceFeeMinor.normal, lang) + ' + official fee'),
      detail: t('পররাষ্ট্র মন্ত্রণালয়ে কাগজপ্রতি সত্যায়ন; নরমাল বা প্রিমিয়াম সার্ভিস ফি, সরকারি ফি আলাদা।', 'Per-document attestation at the Ministry of Foreign Affairs; normal or premium service fee, official fee separate.') },
    { id: 'pre_departure_pack', Icon: PlaneTakeoff, open: false, href: href('/saudi-hub') + '#pre_departure_pack',
      name: t('যাত্রার প্রস্তুতি প্যাক', 'Pre-departure pack'), blurb: t('ওরিয়েন্টেশন, সিম ও অ্যাপ সেটআপ, চেকলিস্ট', 'Orientation, SIM and app setup, checklist'),
      price: money(saudiHubFromMinor.pre_departure_pack, lang),
      detail: t('যাওয়ার আগের ওরিয়েন্টেশন, সৌদি সিম ও Absher/Tawakkalna/Qiwa সেটআপ, চুক্তি ও অধিকার, কাগজের চেকলিস্ট, বিমানবন্দর ব্রিফিং। সবার জন্য এক দাম।', 'Pre-departure orientation, Saudi SIM and Absher/Tawakkalna/Qiwa setup, contract and rights, document checklist, airport briefing. One price for everyone.') },
  ];
}
