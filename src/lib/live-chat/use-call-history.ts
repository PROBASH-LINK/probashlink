'use client';

import {useEffect, useRef, useState, type RefObject} from 'react';
import {callEnded, type VoiceCall} from './calling';
import {callingEndpoint, type CallingCompany} from './calling-company';

type Result = {key: string; calls: VoiceCall[]; error: string; truncated: boolean};
type HistoryResponse = {history?: boolean; scope?: string; limit?: number; truncated?: boolean; calls: VoiceCall[]};

/** Refresh completed calls only while history is open; active calls use their own snapshot. */
export function useCallHistory({opened, enabled, company, conversation, device, activeSignature, readCall}: {
  opened: boolean; enabled: boolean; company: CallingCompany; conversation: string | null;
  device: RefObject<string>; activeSignature: string; readCall: (url: string) => Promise<HistoryResponse>;
}) {
  const [result, setResult] = useState<Result>({key: '', calls: [], error: '', truncated: false});
  const inFlight = useRef(false);
  const pending = useRef<(() => void) | null>(null);
  const refresh = useRef<(() => void) | null>(null);
  const lastSignature = useRef(activeSignature);
  const scopedConversation = company === 'alislah' ? null : conversation;
  const scope = company === 'alislah' ? 'authorized' : scopedConversation;
  // Refresh triggers must not change the identity of the displayed history.
  const key = JSON.stringify([company, scope]);
  const canRead = opened && enabled && Boolean(scope);
  const context = JSON.stringify([key, canRead]);
  const [resultContext, setResultContext] = useState(context);
  if (resultContext !== context) {
    setResultContext(context);
    setResult({key: '', calls: [], error: '', truncated: false});
  }
  useEffect(() => {
    if (!canRead) return;
    let active = true;
    const query = new URLSearchParams({device: device.current});
    if (company === 'alislah') query.set('history', '1');
    else query.set('conversation', scopedConversation!);
    const load = () => {
      if (!active || document.visibilityState !== 'visible') return;
      if (inFlight.current) {
        pending.current = load;
        return;
      }
      inFlight.current = true;
      void readCall(`${callingEndpoint(company)}?${query}`).then(data => {
        // An old backend's active-call snapshot is not completed-call history.
        if (!Array.isArray(data.calls) || (company === 'alislah' &&
          (data.history !== true || data.scope !== 'authorized_terminal_calls' || data.limit !== 100))) {
          throw Error('HISTORY_UNAVAILABLE');
        }
        const unique = new Map<string, VoiceCall>();
        for (const call of data.calls) {
          if (!callEnded(call.state) || (company !== 'alislah' && call.conversation !== scopedConversation)) continue;
          unique.set(call.id, {...call, claimed: false, mine: false, remote_sdp: null});
        }
        if (active) setResult({key, calls: [...unique.values()].slice(0, 100), error: '', truncated: data.truncated === true});
      }).catch(() => {
        // Do not retain previously authorized records after a failed permission check.
        if (active) setResult({key, calls: [], error: 'কলের ইতিহাস লোড হয়নি। আবার চেষ্টা করুন।', truncated: false});
      }).finally(() => {
        inFlight.current = false;
        const next = pending.current;
        pending.current = null;
        next?.();
      });
    };
    refresh.current = load;
    load();
    // A short call on another device can begin and end between active snapshots.
    const timer = window.setInterval(load, 30_000);
    document.addEventListener('visibilitychange', load);
    window.addEventListener('focus', load);
    return () => {
      active = false;
      refresh.current = null;
      pending.current = null;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
      window.removeEventListener('focus', load);
    };
  }, [canRead, key, company, scopedConversation, device, readCall]);
  useEffect(() => {
    if (lastSignature.current === activeSignature) return;
    lastSignature.current = activeSignature;
    refresh.current?.();
  }, [activeSignature]);
  const current = canRead && result.key === key;
  return {
    calls: current ? result.calls : [],
    loading: canRead && !current,
    error: current ? result.error : '',
    truncated: current && result.truncated,
    scopeLabel: company === 'alislah' ? 'সাম্প্রতিক ১০০টি পর্যন্ত কল' : conversation ? 'এই চ্যাটের সাম্প্রতিক কল' : 'ইতিহাস দেখতে একটি চ্যাট খুলুন',
    retry: () => refresh.current?.(),
  };
}
