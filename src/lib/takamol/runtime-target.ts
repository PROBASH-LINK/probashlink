import 'server-only';
import {AccessError} from '@/lib/security/access';
/** Explicit deployment target: a preview must never use production upload credentials. */
export function takamolStorageOrigin(env:NodeJS.ProcessEnv=process.env){
 const url=env.NEXT_PUBLIC_SUPABASE_URL;
 if(url==='https://kgpkcnnmiuehdhpawdkb.supabase.co'&&env.APP_ENV==='staging')return url;
 if(url==='https://qxuxaymcsrjpzjserwzd.supabase.co'&&env.VERCEL_ENV==='production'&&env.APP_ENV==='production'&&env.TAKAMOL_PRODUCTION_ENABLED==='true')return url;
 throw new AccessError(503,'TAKAMOL_TARGET_NOT_CONFIGURED');
}
