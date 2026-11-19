import {companyOperationsRoute} from '@/lib/companies/operations-route';
export const dynamic='force-dynamic';
export const maxDuration=120;
function handle(request:Request) { return companyOperationsRoute('mahmuda',request); }
export const GET=handle,POST=handle;
