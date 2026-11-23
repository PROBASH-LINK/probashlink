import {workspaceOrigin} from './workspace-origin';

const workspacePages = /^\/(?:(?:admin|central|agency-admin|staff-dashboard|marketing-dashboard|agency-invitations)(?:\/|$)|management(?:\/|$)|(?:ksa|agent|remote)\/(?:dashboard(?:\/|$)|login$)|login$|smart-tracking$|workspace$)/;

/** Navigation only. Every destination retains its existing actor/company authorization. */
export function workspaceNavigation(request: Request): {location: string; status: 307} | {customerUnavailable: true} | null {
  const url = new URL(request.url);
  const host = request.headers.get('host');
  if (host !== null && host.toLowerCase() !== url.host) return null;
  if (!['GET','HEAD'].includes(request.method)) return null;
  const canonical = url.origin === workspaceOrigin;
  const www = url.origin === 'https://www.probashlink.com';
  if (www) return {location: `${workspaceOrigin}${url.pathname}${url.search}`, status: 307};
  if (canonical) {
    // Installed staff apps keep their workspace entry point on the shared domain.
    const shell = /(?:^|\s)ProbashLinkShell\/\d+(?:\s|$)/.test(request.headers.get('user-agent') || '');
    if (url.pathname === '/' && shell) return {location: `${workspaceOrigin}/admin${url.search}`, status: 307};
    if (/^\/account(?:\/|$)/.test(url.pathname)) return {customerUnavailable: true};
    // Existing company-site links (for example /mahmuda) remain valid on the
    // workspace host. The retired customer portal is the separate /account entry.
    return null;
  }
  // Installed Shell/1 builds identify only the old host as a native business surface.
  // Keep their pages working until updated; APIs and old auth/reset callbacks never redirect.
  const oldShell = /(?:^|\s)ProbashLinkShell\/1(?:\s|$)/.test(request.headers.get('user-agent') || '');
  if (['https://alislahint.com','https://www.alislahint.com'].includes(url.origin) && workspacePages.test(url.pathname) && !oldShell) {
    return {location: `${workspaceOrigin}${url.pathname}${url.search}`, status: 307};
  }
  return null;
}

export const customerUnavailableHtml = `<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Customer services · PROBASHLINK</title><link rel="stylesheet" href="/project-fonts.css"><style>body{margin:0;background:#f4f7f7;color:#152a2a;font:17px/1.7 var(--font-project-sans);display:grid;min-height:100vh;place-items:center}main{max-width:520px;padding:32px;margin:20px;background:#fff;border:1px solid #dce5e5;border-radius:20px}a{display:inline-block;color:#fff;background:#087b67;padding:10px 18px;border-radius:9px;text-decoration:none}p{color:#526766}</style><main><strong>PROBASHLINK</strong><h1>Customer services-এর নতুন ঠিকানা প্রস্তুত হচ্ছে</h1><p>এই ডোমেইনটি এখন অফিসের PROBASHLINK-এর জন্য ব্যবহৃত হচ্ছে। Customer services-এর নতুন ঠিকানা ঘোষণা করা হলে সেখানে প্রবেশ করা যাবে।</p><a href="/admin">অফিসের অ্যাকাউন্টে প্রবেশ করুন</a></main></html>`;
