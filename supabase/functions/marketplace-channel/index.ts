import { createMarketplaceChannel } from './handler.ts';
import { routeCentralPage } from './official-page/reviewers.ts';
import { routeSetupOnly } from './official-page/setup-only.ts';
import { withInquiryTemplates } from './wa-inquiry-template.ts';

declare const EdgeRuntime: {waitUntil(task: Promise<unknown>): void};
const env = (key: string) => Deno.env.get(key);
const wait = (task: Promise<unknown>) => EdgeRuntime.waitUntil(task);
const channel = createMarketplaceChannel(env, wait);
const page = routeCentralPage(env, channel, wait);
Deno.serve(withInquiryTemplates(env, routeSetupOnly(env, page)));
