import type { SupabaseClient } from '@supabase/supabase-js';

export type LeadChange = {
  name?: string;
  full_name?: string;
  assigned_to?: string | null;
  status?: string | null;
  created_at?: string;
};

export function subscribeToLeadChanges(
  client: SupabaseClient,
  handlers: { insert: (lead: LeadChange) => void; update: (lead: LeadChange) => void },
  enabled = true,
) {
  if (!enabled) return () => {};
  let active = true;
  // Supabase reuses a channel by topic. Every effect lifetime needs its own
  // topic while the previous lifetime's asynchronous unsubscribe finishes.
  const channel = client.channel(`management-leads:${crypto.randomUUID()}`)
    .on<LeadChange>('postgres_changes', { event: 'INSERT', schema: 'public', table: 'leads' }, payload => {
      if (active) handlers.insert(payload.new);
    })
    .on<LeadChange>('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'leads' }, payload => {
      if (active) handlers.update(payload.new);
    })
    .subscribe();

  return () => {
    if (!active) return;
    active = false;
    void client.removeChannel(channel);
  };
}
