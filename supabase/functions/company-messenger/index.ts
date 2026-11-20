import { routeMarketplacePage } from './marketplace-page-bridge.ts';
import { handleCompanyRequest } from './source/index.ts';

Deno.serve(request => routeMarketplacePage(request, key => Deno.env.get(key), handleCompanyRequest));
