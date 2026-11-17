// Transport money as decimal strings. Never round historical floating values silently.
export function toMinorUnits(value: string): bigint {
  if (!/^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/.test(value)) throw new Error('INVALID_MONEY');
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}
export function fromMinorUnits(value: bigint): string {
  const sign = value < 0n ? '-' : '';
  const positive = value < 0n ? -value : value;
  return `${sign}${positive / 100n}.${String(positive % 100n).padStart(2, '0')}`;
}
export function netAmount(gross: string, charge: string): string {
  const net = toMinorUnits(gross) - toMinorUnits(charge);
  if (net <= 0n) throw new Error('INVALID_NET_AMOUNT');
  return fromMinorUnits(net);
}
