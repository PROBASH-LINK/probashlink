import { redirect } from 'next/navigation';
import { legacyLeadInboxHref } from '@/lib/leads/navigation';

// Existing assignment alerts and bookmarks continue to open the same lead.
export default async function MyLeadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  redirect(legacyLeadInboxHref(await searchParams));
}
