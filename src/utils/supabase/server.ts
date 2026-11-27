import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { authConfiguration } from '@/lib/security/auth-config';
import { previewIdentityFetch } from '@/lib/security/owner-pilot';
import { exactFinanceResponse } from '@/lib/company-finance/exact-response';

export async function createServerSupabase() {
  const jar=await cookies();
  const config=await authConfiguration();
  const transport = config.preview ? previewIdentityFetch() : (input:RequestInfo|URL,init?:RequestInit)=>fetch(input,{...init,cache:'no-store'});
  return createServerClient(config.url,config.key,{
    cookieOptions:config.cookieName?{name:config.cookieName,sameSite:'lax'}:undefined,
    cookies: {
      getAll:()=>jar.getAll(),
      setAll:values=>{for(const {name,value,options} of values){try{jar.set(name,value,{...options,secure:process.env.NODE_ENV==='production',sameSite:'lax'});}catch{/* Server Components cannot set cookies; proxy refreshes them. */}}},
    },
    global:{fetch:async(input,init)=>exactFinanceResponse(input,init,await transport(input,init))},
  });
}
