import {publicMahmudaPrices} from '@/lib/mahmuda-finance/public-pricing';

export async function GET() {
  try {
    const prices = await publicMahmudaPrices();
    if (prices) return Response.json(prices, {headers: {'Cache-Control': 'public, max-age=30, s-maxage=30'}});
  } catch {
    // Public responses never expose database diagnostics or configuration.
  }
  return Response.json({error: 'PRICING_UNAVAILABLE'}, {status: 503, headers: {'Cache-Control': 'no-store'}});
}
