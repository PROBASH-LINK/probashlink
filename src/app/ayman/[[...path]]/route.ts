import { agencyFooterBrand } from '@/lib/branding/agency-footer-brand';
import { documentIconLinks } from '@/lib/branding/document-icons';
import pages from '@/content/ayman-site/pages.json';

// Complete company HTML avoids the shared dashboard layout and global widgets.
// Internal links deliberately retain /ayman so the shared host also works.
export async function GET(_request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await context.params;
  const key = path.join('/');
  if (!Object.prototype.hasOwnProperty.call(pages, key)) {
    return new Response(`<!doctype html><html lang="bn"><meta charset="utf-8">${documentIconLinks}<title>পেজ পাওয়া যায়নি</title><link rel="stylesheet" href="/ayman-site/assets/fonts.css"><style>body{font-family:"Hind Siliguri","Plus Jakarta Sans",sans-serif}</style><p>পেজটি পাওয়া যায়নি। <a href="/ayman">আয়মান ট্যুরস অ্যান্ড ট্রাভেলসের হোমপেজ</a></p></html>`, {
      status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  const html = pages[key as keyof typeof pages].replace('</head>', documentIconLinks + '</head>')
    .replace('</footer>', agencyFooterBrand + '</footer>');
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
