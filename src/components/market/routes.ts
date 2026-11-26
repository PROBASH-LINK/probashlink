export function isMarketPath(path: string) {
  return path === '/' || /^\/(?:countries|jobs|agencies|agency-join|how-it-works|about|privacy|terms|help|contact|medical-booking|saudi-hub)(?:\/|$)/.test(path);
}

// Some company domains serve their existing landing component at the same root URL.
export function isCompanyHome(host: string, path: string) {
  return path === '/' && /^(?:www\.)?(?:alislahint\.com|mahmudaglobal\.com|flyayman\.com|thawabetra\.com|srprl33\.com)(?::\d+)?$/i.test(host);
}
