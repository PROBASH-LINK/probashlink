import {normalizeManagementRole} from './management-access';
import {readJsonWithRetry} from '@/lib/dashboard/read-json';
import { createClient } from '@/utils/supabase/client';
import {clearStoredDrafts,draftClearEvent} from '@/lib/live-chat/draft-store';

export async function loadVerifiedProfile(portal: string, options: { workspace?: boolean; signal?:AbortSignal } = {}) {
  // Dashboard navigation unloads the login page. Initialize the dedicated Auth
  // client here too, keeping its refresh/visibility handling alive on this page.
  // The server verifies its own session, so client setup need not delay this read.
  // Still require both to succeed before publishing any profile to the UI.
  const [,profile]=await Promise.all([
    createClient(),
    readJsonWithRetry(`/api/auth/profile?portal=${encodeURIComponent(portal)}${options.workspace ? '&view=workspace' : ''}`,options.signal),
  ]);
  if(options.signal?.aborted)throw new DOMException('Aborted','AbortError');
  // Compatibility display cache only. Server and database never trust this value.
  const { id, name, username, role, organizationId } = profile;
  if(portal==='management'&&!normalizeManagementRole(role))throw Error('ACCESS_DENIED');
  try{localStorage.setItem(portal==='ksa'?'ksaUser':'currentUser',JSON.stringify({ id, name, username, role, organizationId }));}catch{/* Display cache availability does not determine server authorization. */}
  return profile;
}

export async function signOut() {
  const client=await createClient();
  const {error}=await client.auth.signOut({scope:'local'});
  if(error)throw Error('SIGN_OUT_FAILED');
  try{clearStoredDrafts(localStorage);}catch{/* An unavailable device store must not block a verified sign-out. */}
  window.dispatchEvent(new Event(draftClearEvent));
  for(const key of ['currentUser','ksaUser','escalatedLeads'])localStorage.removeItem(key);
  if('caches' in window){for(const key of await caches.keys()){if(/^(workbox|next-pwa|alislah-private)/i.test(key))await caches.delete(key);}}
  window.location.assign('/login');
}
