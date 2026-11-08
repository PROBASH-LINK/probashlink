'use client';

import {useEffect, useState, type RefObject} from 'react';
import {callEnded, type VoiceCall} from './calling';
import {callingEndpoint, type CallingCompany} from './calling-company';

type Result = {key: string; calls: VoiceCall[]; error: string; truncated: boolean};
type HistoryResponse = {history?: boolean; scope?: string; limit?: number; truncated?: boolean; calls: VoiceCall[]};

/** Only loads on open or a call lifecycle change, never on the idle polling tick. */
export function useCallHistory({opened, enabled, company, conversation, device, activeSignature, readCall}: {
  opened: boolean; enabled: boolean; company: CallingCompany; conversation: string | null;
  device: RefObject<string>; activeSignature: string; readCall: (url: string) => Promise<HistoryResponse>;
}) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Result>({key: '', calls: [], error: '', truncated: false});
  const scopedConversation = company === 'alislah' ? null : conversation;
  const scope = company === 'alislah' ? 'authorized' : scopedConversation;
  const key = JSON.stringify([company, scope, activeSignature, revision]);
  const canRead = opened && enabled && Boolean(scope);
  useEffect(() => {
    if (!canRead) return;
    let active = true;
    const query = new URLSearchParams({device: device.current});
    if (company === 'alislah') query.set('history', '1');
    else query.set('conversation', scopedConversation!);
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
      if (active) setResult({key, calls: [], error: 'কলের ইতিহাস লোড হয়নি। আবার চেষ্টা করুন।', truncated: false});
    });
    return () => {active = false;};
  }, [canRead, key, company, scopedConversation, device, readCall]);
  const current = canRead && result.key === key;
  return {
    calls: current ? result.calls : [],
    loading: canRead && !current,
    error: current ? result.error : '',
    truncated: current && result.truncated,
    scopeLabel: company === 'alislah' ? 'সাম্প্রতিক ১০০টি পর্যন্ত কল' : conversation ? 'এই চ্যাটের সাম্প্রতিক কল' : 'ইতিহাস দেখতে একটি চ্যাট খুলুন',
    retry: () => setRevision(value => value + 1),
  };
}
