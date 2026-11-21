import {retiredCustomerResponse} from '../_shared/customer-communication-retirement.ts';

// Keep the historical endpoint closed even if an old caller retries directly.
Deno.serve(retiredCustomerResponse);
