import {fixedUsdToBdtMinor, wafidSlipUsd} from '@/lib/medical/customer-order';
import {mofaAttestationServiceFeeMinor, policeClearanceServiceFeeMinor, preDeparturePackMinor, takamolOfficialMinor, takamolOfficialUsd, takamolServiceFeeMinor} from './pricing';

// The Saudi Pre-Departure Hub price book (owner decisions, 26–27 Nov 2026): one versioned reference for the five
// services on both channels. "public" is what the website shows to a walk-in customer; "internal" is the all-inclusive
// price for the owner's own passengers and for other agencies (B2B) — never shown on the public site. Integer poisha.
// The public Medical figures here mirror src/lib/medical/customer-order.ts (the portal's own configuration stays the
// source for orders); the hosted central-services rate table is configured separately and needs its own approval.
export const priceBookVersion = 'saudi-hub-20261127';
export type PriceChannel = 'public' | 'internal';
export type PriceBookService = 'medical' | 'takamol' | 'police_clearance' | 'mofa_attestation' | 'pre_departure_pack';
export type Bilingual = {bn: string; en: string};
export interface PublicTier {id: string; name: Bilingual; serviceFeeMinor: number; totalMinor: number | null}
export interface PriceBookEntry {
  service: PriceBookService;
  unit: 'passport' | 'document';
  name: Bilingual;
  public: {
    officialMinor: number | null;        // pass-through government/centre cost when it is fixed; null = depends on the official schedule
    officialLabel: Bilingual;
    tiers: readonly PublicTier[];        // PROBASH LINK's own fee per level; totalMinor = official + fee when the official cost is fixed
    upfront: Bilingual; refund: Bilingual;
  };
  internal: {
    totalMinor: number;                  // all-inclusive, per unit, same for own passengers and B2B
    officialEstimateMinor: number | null;// the part that is passed through, for accounting; null = not fixed
    includes: Bilingual; upfront: Bilingual; refund: Bilingual;
  };
}

const medicalCentreMinor = 850_000, wafidSlipMinor = wafidSlipUsd * fixedUsdToBdtMinor, medicalOfficialMinor = medicalCentreMinor + wafidSlipMinor;
const medicalServiceFeeMinor = {normal: 300_000, premium: 500_000} as const;
const tier = (id: string, name: Bilingual, serviceFeeMinor: number, officialMinor: number | null): PublicTier =>
  ({id, name, serviceFeeMinor, totalMinor: officialMinor === null ? null : officialMinor + serviceFeeMinor});
const normal: Bilingual = {bn: 'নরমাল', en: 'Normal'}, premium: Bilingual = {bn: 'প্রিমিয়াম', en: 'Premium'};

export const priceBook: readonly PriceBookEntry[] = [
  {service: 'medical', unit: 'passport', name: {bn: 'মেডিকেল পরীক্ষা', en: 'Medical test'},
    public: {officialMinor: medicalOfficialMinor, officialLabel: {bn: 'সেন্টারের ফি ৳8,500 + Wafid স্লিপ USD ' + wafidSlipUsd + ' (৳125 হারে)', en: 'Centre fee ৳8,500 + Wafid slip USD ' + wafidSlipUsd + ' at ৳125'},
      tiers: [tier('normal', normal, medicalServiceFeeMinor.normal, medicalOfficialMinor), tier('premium', premium, medicalServiceFeeMinor.premium, medicalOfficialMinor)],
      upfront: {bn: 'আগে শুধু স্লিপ ফি; সেন্টারের ফি কেন্দ্রে; সার্ভিস ফি এখন বা পরে', en: 'Only the slip fee upfront; the centre fee at the centre; the service fee now or later'},
      refund: {bn: 'Unfit হলে সার্ভিস ফি পুরো ফেরত; সরকারি ও কেন্দ্রের ফি নয়', en: 'Unfit: service fee refunded in full; official and centre fees are not'}},
    internal: {totalMinor: 2_000_000, officialEstimateMinor: medicalOfficialMinor,
      includes: {bn: 'ফুল-সার্ভিস: স্লিপ, সেন্টারের ফি আমরা দিই, সেন্টারে সঙ্গ, ফলাফল ও পুনঃপরীক্ষার ব্যবস্থা', en: 'Full service: slip, centre fee paid by us, escort at the centre, result handling and re-test arrangement'},
      upfront: {bn: 'এজেন্সি অ্যাকাউন্টে অগ্রিম', en: 'Prepaid on the agency account'},
      refund: {bn: 'Unfit হলে আমাদের অংশ ফেরত; সরকারি ও কেন্দ্রের ফি নয়', en: 'Unfit: our part refunded; official and centre fees are not'}}},
  {service: 'takamol', unit: 'passport', name: {bn: 'Takamol/SVP দক্ষতা পরীক্ষা', en: 'Takamol/SVP skills test'},
    public: {officialMinor: takamolOfficialMinor, officialLabel: {bn: 'সরকারি ফি USD ' + takamolOfficialUsd + ' (৳125 হারে)', en: 'Official fee USD ' + takamolOfficialUsd + ' at ৳125'},
      tiers: [tier('choice_slip', {bn: 'চয়েজ স্লিপ (শুধু বুকিং)', en: 'Choice slip (booking only)'}, takamolServiceFeeMinor.choice_slip, takamolOfficialMinor),
        tier('normal', {bn: 'নরমাল (প্রশিক্ষণ + মক টেস্ট)', en: 'Normal (training + mock test)'}, takamolServiceFeeMinor.normal, takamolOfficialMinor),
        tier('premium', {bn: 'প্রিমিয়াম (প্রশিক্ষণ + মক টেস্ট)', en: 'Premium (training + mock test)'}, takamolServiceFeeMinor.premium, takamolOfficialMinor)],
      upfront: {bn: 'সরকারি ফি আগে; সার্ভিস ফি বুকিংয়ের সময়', en: 'Official fee upfront; service fee at booking'},
      refund: {bn: 'Fail হলে সরকারি ফি ফেরতযোগ্য নয়; পুনঃপরীক্ষা আলাদা', en: 'Fail: the official fee is not refundable; a re-test is separate'}},
    internal: {totalMinor: 2_500_000, officialEstimateMinor: takamolOfficialMinor,
      includes: {bn: 'ফুল-সার্ভিস: প্রশিক্ষণ, মক টেস্ট, সরকারি ফি, সেন্টারে সঙ্গ, Fail হলে পুনঃপরীক্ষার বুকিং', en: 'Full service: training, mock test, official fee, escort, re-test booking on a fail'},
      upfront: {bn: 'এজেন্সি অ্যাকাউন্টে অগ্রিম', en: 'Prepaid on the agency account'},
      refund: {bn: 'সরকারি ফি ফেরতযোগ্য নয়', en: 'The official fee is not refundable'}}},
  {service: 'police_clearance', unit: 'passport', name: {bn: 'পুলিশ ক্লিয়ারেন্স', en: 'Police clearance'},
    public: {officialMinor: null, officialLabel: {bn: 'সরকারি ফি ২০২৬-এর তালিকা অনুযায়ী (যাচাই বাকি)', en: 'Official fee per the 2026 schedule (to be confirmed)'},
      tiers: [tier('standard', {bn: 'শুধু থানার সার্টিফিকেট', en: 'Police certificate only'}, policeClearanceServiceFeeMinor, null)],
      upfront: {bn: 'সরকারি ফি আগে; সার্ভিস ফি আবেদনের সময়', en: 'Official fee upfront; service fee at application'},
      refund: {bn: 'সরকারি ফি ফেরতযোগ্য নয়', en: 'The official fee is not refundable'}},
    internal: {totalMinor: 1_000_000, officialEstimateMinor: null,
      includes: {bn: 'Attested চেইন: থানার সার্টিফিকেট → MOFA সত্যায়ন → সৌদি দূতাবাস সত্যায়ন → কুরিয়ার', en: 'Attested chain: police certificate → MOFA attestation → Saudi Embassy attestation → courier'},
      upfront: {bn: 'এজেন্সি অ্যাকাউন্টে অগ্রিম', en: 'Prepaid on the agency account'},
      refund: {bn: 'সরকারি ফি ফেরতযোগ্য নয়', en: 'Official fees are not refundable'}}},
  {service: 'mofa_attestation', unit: 'document', name: {bn: 'MOFA সত্যায়ন', en: 'MOFA attestation'},
    public: {officialMinor: null, officialLabel: {bn: 'সরকারি ফি কাগজপ্রতি (যাচাই বাকি)', en: 'Official fee per document (to be confirmed)'},
      tiers: [tier('normal', normal, mofaAttestationServiceFeeMinor.normal, null), tier('premium', premium, mofaAttestationServiceFeeMinor.premium, null)],
      upfront: {bn: 'সরকারি ফি আগে; সার্ভিস ফি জমার সময়', en: 'Official fee upfront; service fee at submission'},
      refund: {bn: 'সরকারি ফি ফেরতযোগ্য নয়', en: 'The official fee is not refundable'}},
    internal: {totalMinor: 1_000_000, officialEstimateMinor: null,
      includes: {bn: 'কাগজপ্রতি: MOFA + সৌদি দূতাবাস সত্যায়ন (শিক্ষা, অভিজ্ঞতা, বিয়ে, ট্রেনিং সনদ)', en: 'Per document: MOFA + Saudi Embassy attestation (education, experience, marriage, training certificates)'},
      upfront: {bn: 'এজেন্সি অ্যাকাউন্টে অগ্রিম', en: 'Prepaid on the agency account'},
      refund: {bn: 'সরকারি ফি ফেরতযোগ্য নয়', en: 'Official fees are not refundable'}}},
  {service: 'pre_departure_pack', unit: 'passport', name: {bn: 'যাত্রার প্রস্তুতি প্যাক', en: 'Pre-departure pack'},
    public: {officialMinor: 0, officialLabel: {bn: 'সরকারি ফি নেই', en: 'No official fee'},
      tiers: [tier('standard', {bn: 'এক দাম, সবার জন্য', en: 'One price for everyone'}, preDeparturePackMinor, 0)],
      upfront: {bn: 'বুকিংয়ের সময়', en: 'At booking'},
      refund: {bn: 'সেশন শুরুর আগে বাতিলে পুরো ফেরত', en: 'Full refund if cancelled before the session starts'}},
    internal: {totalMinor: preDeparturePackMinor, officialEstimateMinor: 0,
      includes: {bn: 'ওরিয়েন্টেশন, সৌদি সিম ও Absher/Tawakkalna/Qiwa সেটআপ, চুক্তি ও অধিকার, কাগজের চেকলিস্ট, বিমানবন্দর ব্রিফিং', en: 'Orientation, Saudi SIM and Absher/Tawakkalna/Qiwa setup, contract and rights, document checklist, airport briefing'},
      upfront: {bn: 'এজেন্সি অ্যাকাউন্টে অগ্রিম', en: 'Prepaid on the agency account'},
      refund: {bn: 'সেশন শুরুর আগে বাতিলে পুরো ফেরত', en: 'Full refund if cancelled before the session starts'}}},
];

export function priceBookEntry(service: PriceBookService): PriceBookEntry {
  const entry = priceBook.find(item => item.service === service);
  if (!entry) throw new Error('Unknown price book service');
  return entry;
}
/** The internal/B2B all-inclusive price per unit. */
export function internalPriceMinor(service: PriceBookService): number {
  return priceBookEntry(service).internal.totalMinor;
}
/** PROBASH LINK's own part of an internal price, where the pass-through cost is fixed. */
export function internalServiceShareMinor(service: PriceBookService): number | null {
  const {totalMinor, officialEstimateMinor} = priceBookEntry(service).internal;
  return officialEstimateMinor === null ? null : totalMinor - officialEstimateMinor;
}
