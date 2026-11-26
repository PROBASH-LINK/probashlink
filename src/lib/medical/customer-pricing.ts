import 'server-only';
import {getCustomerOffer, type CustomerPriceConfiguration} from './customer-order';

// Use the existing customer catalogue and quote contract. The opt-in local
// launcher can supply a versioned package without rewriting accepted prices.
export function localCustomerPriceConfiguration(): CustomerPriceConfiguration | undefined {
  const text = process.env.PL_MEDICAL_LOCAL_PRICE;
  if (!text || process.env.NODE_ENV !== 'development' || process.env.PL_MEDICAL_LOCAL_PREVIEW !== '1' ||
      process.env.APP_ENV !== 'localqa' || process.env.PROBASHLINK_LOCAL_READ_ONLY !== 'true') return;
  const price: unknown = JSON.parse(text);
  if (!price || typeof price !== 'object' || Object.keys(price).length !== 4 ||
      !['version', 'serviceFeeMinor', 'estimatedMedicalMinor', 'estimatedAppointmentMinor'].every(key => Object.hasOwn(price, key))) {
    throw new Error('Invalid medical price configuration');
  }
  const candidate = price as CustomerPriceConfiguration;
  getCustomerOffer(candidate);
  return candidate;
}

export function getLocalCustomerOffer() {
  return getCustomerOffer(localCustomerPriceConfiguration());
}
