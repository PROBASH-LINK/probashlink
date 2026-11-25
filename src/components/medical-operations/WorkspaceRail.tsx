'use client';

import {useId, useRef, useState, type ReactNode} from 'react';
import {List, PanelLeftClose, PanelLeftOpen, X} from 'lucide-react';
import {useMedicalText} from '@/components/medical-ui/MedicalPreferences';
import styles from './workspace-panels.module.css';

export default function WorkspaceRail({label, children}: {label: string; children: ReactNode}) {
  const t = useMedicalText();
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const drawerTrigger = useRef<HTMLButtonElement>(null);
  const linksId = useId();
  const titleId = useId();
  const ToggleIcon = compact ? PanelLeftOpen : PanelLeftClose;

  function openDrawer() {
    setOpen(true);
    dialog.current?.showModal();
  }
  function closeDrawer() {
    dialog.current?.close();
  }
  return <div className={styles.railShell} data-compact={compact}>
    <button type="button" className={styles.desktopToggle} aria-expanded={!compact}
      aria-controls={linksId} aria-label={compact?t('Expand menu','মেনু প্রসারিত করুন'):t('Collapse menu','মেনু ছোট করুন')}
      onClick={()=>setCompact(!compact)}>
      <ToggleIcon size={19} aria-hidden="true"/><span>{t('Menu','মেনু')}</span>
    </button>
    <button type="button" ref={drawerTrigger} className={styles.mobileToggle}
      aria-haspopup="dialog" aria-expanded={open} onClick={openDrawer}>
      <List size={18} aria-hidden="true"/><span>{t('Sections','বিভাগসমূহ')}</span>
    </button>
    {!open && <nav id={linksId} className={styles.rail} aria-label={label}>{children}</nav>}
    <dialog ref={dialog} className={styles.drawer} aria-labelledby={titleId}
      onClose={()=>{setOpen(false);drawerTrigger.current?.focus();}}>
      <div className={styles.drawerHeading}><strong id={titleId}>{label}</strong>
        <button type="button" aria-label={t('Close menu','মেনু বন্ধ করুন')} onClick={closeDrawer}><X size={19}/></button>
      </div>
      {open && <nav className={styles.rail} aria-label={label}>{children}</nav>}
    </dialog>
  </div>;
}
