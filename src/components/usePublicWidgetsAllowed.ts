'use client';
import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const serverSnapshot = () => false;
const clientSnapshot = () => !['srprl33.com', 'www.srprl33.com'].includes(window.location.hostname.toLowerCase());

/** Delay optional global widgets until hydration; SRP never inherits AL ISLAH's contact widget. */
export function usePublicWidgetsAllowed() {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
}
