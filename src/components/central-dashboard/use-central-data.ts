'use client';

import {useEffect, useState} from 'react';

type Result = {key: string; status: number; data: unknown};
export type DenialHandler = (status: number, key: string) => void;

/** Each response belongs to one URL and authority check. A changed selection
 * immediately hides the prior result, even before React runs the new effect. */
export function useCentralData(url: string | null, revision: number, onDenial?: DenialHandler, onData?: (data:unknown)=>void) {
  const key = url ? url + '#' + revision : null;
  const [result,setResult] = useState<Result | null>(null);
  useEffect(() => {
    if (!url || !key) return;
    const controller = new AbortController();
    void fetch(url, {signal: controller.signal, cache:'no-store', credentials:'same-origin'}).then(async res => {
      const data: unknown = await res.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (res.ok) onData?.(data);
      if (res.status === 401 || res.status === 403 || res.status === 409) onDenial?.(res.status,url);
      setResult({key, status:res.status, data});
    }).catch(() => {
      if (!controller.signal.aborted) setResult({key,status:503,data:null});
    });
    return () => controller.abort();
  }, [url, key, onDenial, onData]);
  return key && result?.key === key ? result : null;
}
