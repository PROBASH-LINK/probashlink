'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { previewDataEvent,applyPreviewReport,type PreviewReport } from '@/lib/security/preview-data-transport';
import styles from '@/components/command-center/command-center.module.css';

export default function PreviewDataStatus() {
  const pathname = usePathname();
  return pathname === '/management/dashboard' ? null : <Notice key={pathname} />;
}

function Notice() {
  const [failures, setFailures] = useState<Record<string,string>>({});
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<PreviewReport>).detail;
      if(!detail)return;
      setFailures(previous=>applyPreviewReport(previous,detail));
    };
    window.addEventListener(previewDataEvent, listener);
    return () => window.removeEventListener(previewDataEvent, listener);
  }, []);
  // Clear only the resource that recovered; unrelated successful reads must not
  // hide a genuine failure in another table.
  const message=Object.values(failures).join(' ');
  if (!message) return null;
  return <aside className={styles.previewNotice}>
    <p role="alert" className={styles.previewMessage}>{message}</p>
  </aside>;
}
