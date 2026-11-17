import { readFile } from 'node:fs/promises';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import OwnerAuthPilot from '@/components/auth/OwnerAuthPilot';
import { validPilotConfig } from '@/lib/security/owner-pilot';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'AL ISLAH · Owner verification', robots: { index: false, follow: false } };

export default async function OwnerSetupPage() {
  const host = (await headers()).get('host') || '';
  if (process.env.NODE_ENV !== 'development' || process.env.APP_ENV !== 'isolated' ||
      !/^127\.0\.0\.1:\d{4,5}$/.test(host) || !process.env.OWNER_AUTH_CONFIG) notFound();
  let config: unknown;
  try { config = JSON.parse(await readFile(process.env.OWNER_AUTH_CONFIG, 'utf8')); }
  catch { notFound(); }
  if (!validPilotConfig(config)) notFound();
  return <OwnerAuthPilot publishableKey={config.publishableKey} />;
}
