'use client';

import {useCallback, useEffect, useId, useRef, useState} from 'react';
import {ArrowDownRight, Search, X} from 'lucide-react';
import styles from './workspace-menu.module.css';
import {useMedicalText} from './MedicalPreferences';

const locations = {
  customer: ['Customer portal', 'গ্রাহক পোর্টাল'],
  partner: ['Partner activity', 'পার্টনার কার্যক্রম'],
  finance: ['Medical finance', 'মেডিকেল অর্থ বিভাগ'],
  operations: ['Medical management', 'মেডিকেল ব্যবস্থাপনা'],
  master: ['Executive overview', 'নির্বাহী সারসংক্ষেপ'],
  marketing: ['Medical marketing', 'মেডিকেল মার্কেটিং'],
} as const;

type Section = {title: string; element: HTMLElement};

export default function MedicalWorkspaceMenu({context}: {context: keyof typeof locations}) {
  const t = useMedicalText();
  const [placeEn, placeBn] = locations[context];
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const label = useId();
  const [query, setQuery] = useState('');
  const [sections, setSections] = useState<Section[]>([]);
  const open = useCallback(() => {
    const scope = button.current?.closest('main');
    if (!scope || !dialog.current || dialog.current.open) return;
    const headings = Array.from(scope.querySelectorAll<HTMLElement>('h1,h2,h3,legend'));
    setSections(headings.filter(el => !el.closest('dialog') && el.checkVisibility() && el.innerText.trim())
      .map(element => ({element, title: element.innerText.trim()})));
    setQuery('');
    dialog.current.showModal();
    input.current?.focus();
  }, []);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        open();
      }
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [open]);

  useEffect(() => {
    const scope = button.current?.closest('main');
    if (!scope || !dialog.current?.open || !sections.length) return;
    const observer = new MutationObserver(() => {
      if (sections.some(({element, title}) => !element.isConnected || !element.checkVisibility() || element.innerText.trim() !== title)) {
        dialog.current?.close();
      }
    });
    observer.observe(scope, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'open', 'class']});
    return () => observer.disconnect();
  }, [sections]);

  function jump({element}: Section) {
    dialog.current?.close();
    if (!element.isConnected || !element.checkVisibility()) return;
    const temporaryTabIndex = !element.hasAttribute('tabindex');
    if (temporaryTabIndex) {
      element.tabIndex = -1;
      element.addEventListener('blur', () => element.removeAttribute('tabindex'), {once: true});
    }
    element.focus({preventScroll: true});
    element.scrollIntoView({block: 'center'});
  }
  const matches = sections.filter(section => section.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <>
    <button ref={button} className={styles.trigger} type="button" onClick={open} aria-haspopup="dialog"
      aria-keyshortcuts="Control+k Meta+k"><Search size={18} aria-hidden="true"/>{t('Find a section', 'বিভাগ খুঁজুন')}</button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={label} onClose={() => setSections([])}>
      <div className={styles.bar}><strong id={label}>{t(placeEn, placeBn)} · {t('Find a section', 'বিভাগ খুঁজুন')}</strong>
        <button type="button" aria-label={t('Close', 'বন্ধ করুন')} onClick={() => dialog.current?.close()}><X size={20}/></button></div>
      <label className={styles.field}><Search aria-hidden="true" size={19}/>
        <input ref={input} type="search" value={query} onChange={event => setQuery(event.target.value)}
          aria-label={t('Section name', 'বিভাগের নাম')} placeholder={t('Type a section name', 'বিভাগের নাম লিখুন')}/></label>
      <ul className={styles.list}>{matches.map(({title, element}, index) =>
        <li key={index}><button type="button" onClick={() => jump({title, element})}>{title}<ArrowDownRight size={16} aria-hidden="true"/></button></li>
      )}</ul>
      {!matches.length && <p role="status" className={styles.empty}>{t('No matching section on this page.', 'এই পৃষ্ঠায় এমন কোনো বিভাগ পাওয়া যায়নি।')}</p>}
    </dialog>
  </>;
}
