import {fixedUsdToBdtMinor} from '@/lib/medical/customer-order';

// Public price list of the Saudi Pre-Departure Hub (owner decisions, 26–27 Nov 2026). Integer poisha. Official fees
// are passed through at the fixed ৳125 per dollar; PROBASH LINK's own fee is the service fee. The Medical service keeps
// its own configuration (src/lib/medical/customer-order.ts); the internal/B2B price book is a separate, later item.
export const takamolOfficialUsd = 85; // Takamol/SVP skills assessment, since 9 Sep 2026
export const takamolOfficialMinor = takamolOfficialUsd * fixedUsdToBdtMinor; // ৳10,625
export const takamolServiceFeeMinor = {choice_slip: 300_000, normal: 800_000, premium: 1_400_000} as const; // normal/premium include training + mock test
export const policeClearanceServiceFeeMinor = 100_000; // on top of the official fee (owner to confirm the 2026 schedule)
export const mofaAttestationServiceFeeMinor = {normal: 300_000, premium: 500_000} as const; // per document, on top of the official fee
export const preDeparturePackMinor = 1_000_000; // one price for everyone

/** The lowest public total of each service that has a fixed total; the others depend on an official fee. */
export const saudiHubFromMinor = {
  takamol: takamolOfficialMinor + takamolServiceFeeMinor.choice_slip, // ৳13,625
  pre_departure_pack: preDeparturePackMinor,
} as const;
