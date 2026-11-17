import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// ImageResponse renders outside the browser CSS tree. Embed the reference font.
let fontData: Promise<Awaited<ReturnType<typeof loadFonts>>> | undefined;
async function loadFonts() {
  const [regular, bold] = await Promise.all([
    readFile(join(process.cwd(), 'public/mahmuda-site/assets/eff4a411c6e1.ttf')),
    readFile(join(process.cwd(), 'public/mahmuda-site/assets/10371d0a26ad.ttf')),
  ]);
  return [
    { name: 'Hind Siliguri', data: regular, weight: 400 as const, style: 'normal' as const },
    { name: 'Hind Siliguri', data: bold, weight: 700 as const, style: 'normal' as const },
  ];
}

export function projectReportFonts() {
  return fontData ??= loadFonts();
}
