'use client';
import {useSyncExternalStore} from 'react';
import type {ThemePreference} from '@/components/theme/ThemeProvider';

// Public pages now share the same dark-only identity. Keep a stable hook
// signature for callers; the stored legacy light/system cookie is ignored.
function subscribe(){return ()=>{};}
function dark(){return 'dark' as const;}
export function usePublicTheme(_initial:ThemePreference){void _initial;return useSyncExternalStore(subscribe,dark,dark);}
export function MarketThemeControl(_props:{value:ThemePreference}){void _props;return null;}
