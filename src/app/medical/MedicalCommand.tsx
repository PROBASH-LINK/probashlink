'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
import {
  Activity,
  Cross,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  Files,
  Headphones,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Shuffle,
  UsersRound,
  X,
} from 'lucide-react';
import { compactBrandArtwork } from '@/lib/branding/brand-assets';
import type { MedicalRole } from '@/lib/medical/foundation';
import {
  areas,
  personas,
  roles,
  medicalPath,
  type AreaId,
  type TextPair,
  type Order,
} from './medical-navigation';
import MedicalWorkspace from './MedicalWorkspace';
import {
  MedicalDisplayControls,
  useMedicalPreferences,
} from '@/components/medical-ui/MedicalPreferences';
import chrome from './command-toolbar.module.css';
import styles from './medical.module.css';

const icons = {
  overview: LayoutDashboard,
  customer: UsersRound,
  orders: ClipboardList,
  partners: Building2,
  assignment: Shuffle,
  appointments: CalendarDays,
  requirements: Files,
  verification: FileCheck2,
  results: Activity,
  complaints: Headphones,
};
const groups: TextPair[] = [
  ['Workspace', 'কর্মক্ষেত্র'],
  ['Coordination', 'সমন্বয়'],
  ['Review & support', 'পর্যালোচনা ও সহায়তা'],
];

type Props = {
  role: MedicalRole;
  area: AreaId;
  available: AreaId[];
  orders: Order[];
  selected?: string;
  children: ReactNode;
};
export default function MedicalCommand({
  role,
  area,
  available,
  orders,
  selected: initialSelection,
  children,
}: Props) {
  const { lang, theme } = useMedicalPreferences();
  const selected = useSearchParams().get('order') ?? initialSelection;
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState('');
  const drawer = useRef<HTMLDialogElement>(null);
  const finder = useRef<HTMLDialogElement>(null);
  const notification = useRef<HTMLDialogElement>(null);
  const txt = (en: string, bn: string) => (lang === 'bn' ? bn : en);
  const label = (pair: TextPair) => pair[lang === 'bn' ? 1 : 0];
  const href = (id: AreaId, order?: string) =>
    medicalPath(role, id, lang, order);
  const items = areas.filter((item) => available.includes(item.id));

  const normalized = search.trim().toLocaleLowerCase();
  const matches = items.filter((item) =>
    item.name.some((value) => value.toLocaleLowerCase().includes(normalized)),
  );
  const matchingOrders = orders.filter((order) =>
    order.id.toLowerCase().includes(normalized),
  );
  function openSearch() {
    setSearch('');
    finder.current?.showModal();
  }
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!document.querySelector('dialog[open]')) openSearch();
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  const navigation = (mobile: boolean) => (
    <>
      <div className={styles.brand + ' ' + chrome.brand}>
        <Image src={compactBrandArtwork.light} alt="" width={37} height={37} />
        <span>
          PROBASH LINK
          <small>{txt('Recruitment & Migration Platform', 'নিয়োগ ও অভিবাসন প্ল্যাটফর্ম')}</small>
        </span>
      </div>
      <div className={chrome.sector}><Cross size={23} aria-hidden="true" /><span>{txt('Medical sector', 'মেডিকেল বিভাগ')}</span></div>
      <nav
        aria-label={txt(
          'Medical sector navigation',
          'মেডিকেল বিভাগের নেভিগেশন',
        )}
      >
        {groups.map((group, index) => {
          const section = items.filter((item) => item.group === index);
          return (
            section.length > 0 && (
              <details key={index} open className={styles.navGroup}>
                <summary>
                  {label(group)}
                  <ChevronDown size={13} />
                </summary>
                {section.map((item) => {
                  const Icon = icons[item.id];
                  const text =
                    role === 'partner'
                      ? txt('Assigned collection', 'বরাদ্দকৃত কাজ')
                      : label(item.name);
                  return (
                    <Link
                      prefetch={false}
                      key={item.id}
                      href={href(item.id)}
                      className={chrome.routeLink}
                      aria-label={text}
                      title={text}
                      aria-current={area === item.id ? 'page' : undefined}
                      onClick={() => {
                        if (mobile) drawer.current?.close();
                      }}
                    >
                      <Icon size={18} />
                      <span>{text}</span>
                    </Link>
                  );
                })}
              </details>
            )
          );
        })}
      </nav>
      {available.includes('complaints') && (
        <div className={chrome.support}>
          <span className={chrome.supportIcon} aria-hidden="true">
            <Headphones size={24} />
          </span>
          <strong>{txt('Need help?', 'সহায়তা প্রয়োজন?')}</strong>
          <small>{txt('Medical support team', 'মেডিকেল সহায়তা টিম')}</small>
          <Link
            prefetch={false}
            href={href('complaints')}
            onClick={() => {
              if (mobile) drawer.current?.close();
            }}
          >
            {txt('Contact support', 'সহায়তায় যোগাযোগ')}
          </Link>
        </div>
      )}
      <Link
        className={styles.centralLink + ' ' + chrome.central}
        href="/admin"
        prefetch={false}
        aria-label={txt('Central dashboard', 'কেন্দ্রীয় ড্যাশবোর্ড')}
      >
        <ArrowUpRight size={18} />
        <span>{txt('Central dashboard', 'কেন্দ্রীয় ড্যাশবোর্ড')}</span>
      </Link>
    </>
  );
  return (
    <main
      className={styles.shell + ' ' + chrome.command}
      data-natural-case
      data-medical-ui
      data-medical-theme={theme}
      data-collapsed={collapsed}
      lang={lang}
    >
      <a className={styles.skipLink} href="#medical-content">
        {txt('Skip to workspace', 'কর্মক্ষেত্রে যান')}
      </a>
      <aside className={styles.rail + ' ' + chrome.rail}>{navigation(false)}</aside>
      <div className={styles.body}>
        <header className={styles.bar + ' ' + chrome.toolbar}>
          <button
            className={styles.mobileMenu}
            aria-label={txt('Open navigation', 'মেনু খুলুন')}
            onClick={() => drawer.current?.showModal()}
          >
            <Menu />
          </button>
          <button
            className={styles.desktopMenu}
            aria-label={txt('Toggle sidebar', 'সাইডবার পরিবর্তন করুন')}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? (
              <PanelLeftOpen size={20} />
            ) : (
              <PanelLeftClose size={20} />
            )}
          </button>
          <div className={chrome.workspaceTitle}>
            {txt('Medical Management', 'মেডিকেল ব্যবস্থাপনা')}
          </div>
          <button
            className={styles.search}
            onClick={openSearch}
            aria-label={txt('Search this workspace', 'এই কর্মক্ষেত্রে খুঁজুন')}
          >
            <Search size={17} />
            <span>{txt('Search workspace', 'কর্মক্ষেত্রে খুঁজুন')}</span>
            <kbd>⌘ K</kbd>
          </button>
          <button
            className={styles.iconButton}
            aria-label={txt('View notifications', 'বিজ্ঞপ্তি দেখুন')}
            onClick={() => notification.current?.showModal()}
          >
            <Bell size={19} />
          </button>
          <div className={chrome.display}>
            <MedicalDisplayControls compact />
          </div>
          <label className={chrome.persona}>
            <ShieldCheck size={18} aria-hidden="true" />
            <span className={chrome.roleText}>
              {txt('Demo persona', 'ডেমো ভূমিকা')}
            </span>
            <select
              aria-label={txt('Demo persona', 'ডেমো ভূমিকা')}
              value={role}
              onChange={(event) => {
                const next = event.target.value as MedicalRole;
                window.location.assign(
                  medicalPath(next, personas[next].home, lang),
                );
              }}
            >
              {roles.map((r) => (
                <option key={r} value={r}>
                  {label(personas[r].name)}
                </option>
              ))}
            </select>
          </label>
          <span className={chrome.preview}>
            {txt(
              'Local preview · Synthetic orders',
              'লোকাল প্রিভিউ · নমুনা অর্ডার',
            )}
          </span>
        </header>
        <div id="medical-content" className={styles.content + ' ' + chrome.content} tabIndex={-1}>
          <MedicalWorkspace {...{ role, area, lang, orders, selected }}>
            {children}
          </MedicalWorkspace>
        </div>
      </div>
      <dialog
        ref={drawer}
        className={styles.drawer}
        aria-label={txt('Medical navigation', 'মেডিকেল নেভিগেশন')}
        onClick={(e) => {
          if (e.target === drawer.current) drawer.current.close();
        }}
      >
        <div>
          <button
            className={styles.drawerClose}
            aria-label={txt('Close navigation', 'মেনু বন্ধ করুন')}
            onClick={() => drawer.current?.close()}
          >
            <X />
          </button>
          {navigation(true)}
        </div>
      </dialog>
      <dialog
        className={styles.dialog}
        ref={finder}
        aria-label={txt('Search workspace', 'কর্মক্ষেত্রে খুঁজুন')}
        onClick={(e) => {
          if (e.target === finder.current) finder.current.close();
        }}
      >
        <div className={styles.dialogHeader}>
          <Search size={20} />
          <input
            autoFocus
            placeholder={txt(
              'Search pages or order IDs',
              'বিভাগ বা অর্ডার আইডি খুঁজুন',
            )}
            aria-label={txt(
              'Search pages or order IDs',
              'বিভাগ বা অর্ডার আইডি খুঁজুন',
            )}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            aria-label={txt('Close', 'বন্ধ করুন')}
            onClick={() => finder.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <div className={styles.matches}>
          {matches.map((item) => (
            <Link
              key={item.id}
              prefetch={false}
              href={href(item.id)}
              onClick={() => finder.current?.close()}
            >
              {label(item.name)}
              <ChevronRight size={16} />
            </Link>
          ))}
          {matchingOrders.map((order) => (
            <Link
              key={order.id}
              prefetch={false}
              href={href('orders', order.id)}
              onClick={() => finder.current?.close()}
            >
              <span>{order.id}</span>
              <ClipboardList size={16} />
            </Link>
          ))}
          {!matches.length && !matchingOrders.length && (
            <p>
              {txt(
                'No matching pages or orders.',
                'কোনো বিভাগ বা অর্ডার পাওয়া যায়নি।',
              )}
            </p>
          )}
        </div>
      </dialog>
      <dialog
        ref={notification}
        className={styles.dialog}
        aria-label={txt('Notifications', 'বিজ্ঞপ্তি')}
      >
        <div className={styles.dialogHeader}>
          <Bell size={18} />
          <strong>{txt('Notifications', 'বিজ্ঞপ্তি')}</strong>
          <button
            aria-label={txt('Close', 'বন্ধ করুন')}
            onClick={() => notification.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <p className={styles.dialogText}>
          {txt(
            'There are no notifications in this local preview.',
            'এই লোকাল প্রিভিউতে কোনো বিজ্ঞপ্তি নেই।',
          )}
        </p>
      </dialog>
    </main>
  );
}
