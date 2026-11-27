export function isMarketPath(path: string) {
  return path === '/' || /^\/(?:countries|jobs|agencies|agency-join|how-it-works|about|privacy|terms|help|contact|medical-booking|saudi-hub)(?:\/|$)/.test(path);
}

// Some company domains serve their existing landing component at the same root URL.
export function isCompanyHome(host: string, path: string) {
  return path === '/' && /^(?:www\.)?(?:alislahint\.com|mahmudaglobal\.com|flyayman\.com|thawabetra\.com|srprl33\.com)(?::\d+)?$/i.test(host);
}

// Public site navigation is deliberately opt-in. Token links and private tools have their own layouts.
export function hasPlatformNavbar(path:string) {
  return isMarketPath(path) || /^\/(?:apply|workspace|app-download|privacy-policy|khilkhet|paltan|agent\/register)\/?$/.test(path)
    || /^\/(?:services|visa|companies|company)(?:\/|$)/.test(path)
    || /^\/ksa(?:\/(?:visa|jajo|exit))?\/?$/.test(path);
}
