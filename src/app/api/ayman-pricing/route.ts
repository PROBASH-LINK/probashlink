import {publicAymanPrices} from '@/lib/ayman-finance/public-pricing';

export async function GET() {
  try {
    const prices = await publicAymanPrices();
    if (prices) return Response.json(prices, {headers: {'Cache-Control': 'public, max-age=30, s-maxage=30'}});
  } catch {
    // Never expose database details or configuration through the public endpoint.
  }
  return Response.json({error: 'PRICING_UNAVAILABLE'}, {status: 503, headers: {'Cache-Control': 'no-store'}});
}
