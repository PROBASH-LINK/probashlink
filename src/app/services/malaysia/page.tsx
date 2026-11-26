import { redirect } from 'next/navigation';

// Owner decision (26 Nov 2026): only approved destinations are shown, so the Malaysia booking landing (with its
// payment link) is hidden. Its component is kept unrouted in MalaysiaLanding.tsx; /services/malaysia/apply is left
// as it is because /remote/apply re-exports it.
export default function MalaysiaServicePage() {
  redirect('/countries');
}
