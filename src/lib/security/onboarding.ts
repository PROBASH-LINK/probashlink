import type {SupabaseClient} from '@supabase/supabase-js';

export class OnboardingReadError extends Error {
 constructor(public status:401|503){super(status===401?'SIGN_IN_REQUIRED':'ACCOUNT_SETUP_UNAVAILABLE');}
}

// This RPC is session-bound and reads private state. Never accept a browser completion flag.
export async function employeeOnboardingStatus(client:Pick<SupabaseClient,'rpc'>){
 const {data,error}=await client.rpc('app_employee_onboarding_status');
 if(error||!['ready','pending'].includes(data)){const status=error?.code==='42501'&&error.message==='SIGN_IN_REQUIRED'?401:503;console.error('[account-setup-read]',{code:error?.code||'INVALID_RESULT',status});throw new OnboardingReadError(status);}
 return data as 'ready'|'pending';
}
