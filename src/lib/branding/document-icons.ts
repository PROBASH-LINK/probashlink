// These links are used by HTML responses that bypass the App Router layout.
export const documentIconLinks = [
  '<link rel="icon" href="/favicon.ico?v=blue-emblem">',
  '<link rel="icon" href="/icons/blue-emblem/favicon-32.png" type="image/png" sizes="32x32">',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=blue-emblem" sizes="180x180">',
  '<link rel="manifest" href="/manifest.json">',
].join('');

export const documentIconPaths: ReadonlySet<string> = new Set([
  '/favicon.ico',
  '/icon.png',
  '/icon1.png',
  '/apple-icon.png',
  '/apple-touch-icon.png',
  '/manifest.json',
  '/icons/blue-emblem/favicon-32.png',
  '/icons/blue-emblem/android-chrome-192.png',
  '/icons/blue-emblem/android-chrome-512.png',
  '/icons/blue-emblem/android-chrome-maskable-512.png',
]);
