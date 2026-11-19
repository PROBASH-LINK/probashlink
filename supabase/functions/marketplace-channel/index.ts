import { createMarketplaceChannel } from './handler.ts';
declare const EdgeRuntime:{waitUntil(task:Promise<unknown>):void};
Deno.serve(createMarketplaceChannel(key=>Deno.env.get(key),task=>EdgeRuntime.waitUntil(task)));
