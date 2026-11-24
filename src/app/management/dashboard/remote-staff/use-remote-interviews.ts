import { useEffect, useState } from 'react';
import { loadVerifiedProfile } from '@/lib/security/browser-session';
import { supabase } from '@/lib/supabase';
import { readRemoteInterviews, type InterviewView } from './interview-reader';
import type { InterviewCandidate } from './remote-types';

export function useRemoteInterviews(view: InterviewView) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    revision: number; rows: InterviewCandidate[]; canAct: boolean; unavailable: boolean;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    async function load() {
      try {
        const profile = await loadVerifiedProfile('management', {signal});
        const list = await readRemoteInterviews(supabase, profile, view, signal);
        if (!signal.aborted) setResult({...list, revision, unavailable: false});
      } catch {
        if (!signal.aborted) setResult({revision, rows: [], canAct: false, unavailable: true});
      }
    }
    void load();
    return () => controller.abort();
  }, [view, revision]);

  const current = result?.revision === revision ? result : null;
  return {rows: current?.rows ?? [], canAct: current?.canAct ?? false, unavailable: current?.unavailable ?? false,
    loading: current === null, refresh: () => setRevision(n => n + 1)};
}
