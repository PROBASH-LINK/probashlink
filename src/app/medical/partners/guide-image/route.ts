import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { medicalPreviewEnabled } from '@/lib/medical/foundation';
import { privateHeaders } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (process.env.APP_ENV !== 'localqa' || !medicalPreviewEnabled(request.headers.get('host') ?? '')) {
    return new Response(null, { status: 404, headers: privateHeaders });
  }
  const bytes = await readFile(join(process.cwd(), 'src/lib/medical/assets/guided-pose.webp'));
  return new Response(new Uint8Array(bytes), {
    headers: { ...privateHeaders, 'Content-Type': 'image/webp' },
  });
}
