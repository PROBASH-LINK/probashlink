// These links are used by HTML responses that bypass the App Router layout.
export const documentIconLinks = [
  '<link rel="icon" href="/brand/icons/favicon.ico">',
  '<link rel="icon" href="/brand/icons/favicon-32x32.png" type="image/png" sizes="32x32">',
  '<link rel="apple-touch-icon" href="/brand/icons/apple-touch-icon.png" sizes="180x180">',
  '<link rel="manifest" href="/manifest.json">',
].join('');

export const documentIconPaths: ReadonlySet<string> = new Set([
  '/favicon.ico',
  '/icon.png',
  '/icon1.png',
  '/apple-icon.png',
  '/apple-touch-icon.png',
  '/manifest.json',
  '/brand/icons/favicon.ico',
  '/brand/icons/favicon-32x32.png',
  '/brand/icons/apple-touch-icon.png',
  '/brand/icons/icon-192.png',
  '/brand/icons/icon-512.png',
  '/brand/icons/icon-maskable-512.png',
  '/branding/probash-link-global-emblem-footer.webp',
  '/icons/blue-emblem/favicon-32.png',
  '/icons/blue-emblem/android-chrome-192.png',
  '/icons/blue-emblem/android-chrome-512.png',
  '/icons/blue-emblem/android-chrome-maskable-512.png',
]);
