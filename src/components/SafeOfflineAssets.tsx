'use client';
import { useEffect } from 'react';

export default function SafeOfflineAssets() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // Offline assets are optional; never claim business data has synced.
    });
  }, []);
  return null;
}
