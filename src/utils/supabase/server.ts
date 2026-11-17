import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { authConfiguration } from '@/lib/security/auth-config';
import { previewIdentityFetch } from '@/lib/security/owner-pilot';

export async function createServerSupabase() {
  const jar=await cookies();
  const config=await authConfiguration();
  return createServerClient(config.url,config.key,{
    cookieOptions:config.cookieName?{name:config.cookieName,sameSite:'lax'}:undefined,
    cookies: {
      getAll:()=>jar.getAll(),
      setAll:values=>{for(const {name,value,options} of values){try{jar.set(name,value,{...options,secure:process.env.NODE_ENV==='production',sameSite:'lax'});}catch{/* Server Components cannot set cookies; proxy refreshes them. */}}},
    },
    global:{fetch:config.preview?previewIdentityFetch():(input,init)=>fetch(input,{...init,cache:'no-store'})},
  });
}
