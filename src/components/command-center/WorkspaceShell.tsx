'use client';
import NotificationBell from '@/components/notifications/NotificationCenter';
import {isCompanyId} from '@/lib/companies/catalog';
import Link from 'next/link';
import {DashboardScope} from './DashboardScope';
import Image from 'next/image';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject, type ComponentType } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowUpRight, Bot, ChevronDown, ChevronRight, FileText, FolderClosed, LayoutDashboard, LogOut, Menu, MessageCircle, Moon, PanelLeftClose, PanelLeftOpen, Search, Settings2, ShieldCheck, Star, Sun, Users, Wallet, X } from 'lucide-react';
import { previewDataEvent } from '@/lib/security/preview-data-transport';
import ManagementNavigation, { type ManagementProfile } from './ManagementNavigation';
import NavigationSettings from './NavigationSettings';
import { moduleHref, visibleModules, activeModule, navigationGroups } from './modules';
import { createNavigationStore, maxPinned, parseNavigationPreferences, type NavigationPreferences } from './navigation-preferences';
import { useTheme } from '@/components/theme/ThemeProvider';
import styles from './command-center.module.css';
import nav from './navigation.module.css';
import type {NavigationCounts} from './ManagementNavigation';

function subscribeMobile(callback: () => void) {
  const media = window.matchMedia('(max-width: 800px)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
function ModuleIcon({ suffix }: { suffix: string }) {
  const Icon = suffix === '' ? LayoutDashboard : suffix.includes('ai-center') ? Bot : suffix.includes('whatsapp') ? MessageCircle
    : /lead|staff|profile|follow/.test(suffix) ? Users : /expense|receipt|commission|money/.test(suffix) ? Wallet
      : /passport|visa|report/.test(suffix) ? FileText : FolderClosed;
  return <Icon size={18} aria-hidden="true" />;
}

export type WorkspaceShellAdapter = {
  key: string;
  themeClassName?: string;
  brand: string;
  logo: string;
  homeHref: string;
  publicSiteHref?: string;
  profileHref: string | null;
  alertsHref: string;
  footer: ReactNode;
  organizationCrumb: ReactNode;
  verificationLabel: string;
  connectionEvent: string;
  initialConnection: 'checking' | 'connected';
  currentModule: ReturnType<typeof activeModule>;
  available: ReturnType<typeof visibleModules>;
  groups: typeof navigationGroups;
  href: typeof moduleHref;
  overview: boolean;
  Navigation: ComponentType<{currentUser: ManagementProfile; closeSidebar: () => void; compact?: boolean; counts?: NavigationCounts}>;
};
export default function WorkspaceShell({ profile, onSignOut, children, counts, workspace }: { profile: ManagementProfile; onSignOut: () => void; children: ReactNode; counts: NavigationCounts; workspace?: WorkspaceShellAdapter }) {
  const pathname = usePathname(), router = useRouter(), searchParams = useSearchParams();
  const { theme, setPreference } = useTheme();
  const mobile = useSyncExternalStore(subscribeMobile, () => window.matchMedia('(max-width: 800px)').matches, () => false);
  const preferenceKey = workspace ? `${workspace.key}:${profile.id}` : profile.id;
  const store = useMemo(() => createNavigationStore(preferenceKey), [preferenceKey]);
  const rawPreferences = useSyncExternalStore(store.subscribe, store.read, store.server);
  const preferences = useMemo(() => parseNavigationPreferences(rawPreferences), [rawPreferences]);
  const available = useMemo(() => workspace?.available ?? visibleModules(profile), [profile, workspace?.available]);
  const pinned = preferences.pinned.flatMap(suffix => available.filter(item => item[1] === suffix));
  const [drawer, setDrawer] = useState(false), [search, setSearch] = useState(''), [profileOpen, setProfileOpen] = useState(false);
  const [connection, setConnection] = useState<'checking' | 'connected' | 'error'>(workspace?.initialConnection ?? 'checking');
  const searchDialog = useRef<HTMLDialogElement>(null), settingsDialog = useRef<HTMLDialogElement>(null);
  const results = useRef<HTMLDivElement>(null), sidebar = useRef<HTMLElement>(null), account = useRef<HTMLDivElement>(null);
  const profileButton = useRef<HTMLButtonElement>(null);
  const currentModule = workspace?.currentModule ?? activeModule(pathname, searchParams.get('view'));
  const href = workspace?.href ?? moduleHref;
  const Navigation = workspace?.Navigation ?? ManagementNavigation;
  const currentGroup = (workspace?.groups ?? navigationGroups).find(group=>group.paths.some(path=>path===currentModule?.[1]));
  const current = currentModule?.[0] || 'Business operations';
  const drawerOpen = mobile && drawer;
  const matches = available.filter(item => item.join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const savePreferences = (value: NavigationPreferences) => store.write(value);
  const toggleTheme = () => setPreference(theme === 'dark' ? 'light' : 'dark');
  const closeNavigation = () => { setDrawer(false); setProfileOpen(false); };
  const openDialog = (dialog: RefObject<HTMLDialogElement | null>) => {
    closeNavigation();
    if (!dialog.current?.open) dialog.current?.showModal();
  };
  const togglePin = (suffix: string) => {
    const next = pinned.map(item => item[1]);
    if (next.includes(suffix as typeof next[number])) savePreferences({ ...preferences, pinned: next.filter(item => item !== suffix) });
    else if (next.length < maxPinned) savePreferences({ ...preferences, pinned: [...next, suffix] });
  };
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        settingsDialog.current?.close();
        setDrawer(false); setProfileOpen(false);
        if (searchDialog.current?.open) searchDialog.current.close(); else searchDialog.current?.showModal();
      }
      if (event.key === 'Escape') { setDrawer(false); setProfileOpen(false); }
    };
    const resized = () => { if (window.innerWidth > 800) setDrawer(false); };
    window.addEventListener('keydown', listener); window.addEventListener('resize', resized);
    return () => { window.removeEventListener('keydown', listener); window.removeEventListener('resize', resized); };
  }, []);
  useEffect(() => {
    const listener = (event: Event) => { const state = (event as CustomEvent<{ state: string }>).detail?.state; if (state === 'connected' || state === 'error') setConnection(state); };
    const name = workspace?.connectionEvent ?? previewDataEvent;
    window.addEventListener(name, listener); return () => window.removeEventListener(name, listener);
  }, [workspace?.connectionEvent]);
  useEffect(() => {
    if (!profileOpen) return;
    const outside = (event: PointerEvent) => { if (!account.current?.contains(event.target as Node)) setProfileOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') profileButton.current?.focus(); };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [profileOpen]);
  useEffect(() => {
    if (!drawerOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sidebar.current?.querySelector<HTMLButtonElement>('[data-nav-close]')?.focus();
    return () => { document.body.style.overflow = previousOverflow; previousFocus?.focus(); };
  }, [drawerOpen]);
  const activateResult = () => { searchDialog.current?.close(); closeNavigation(); };

  return <div className={`${styles.shell} ${nav.workspace} ${workspace?.themeClassName??''}`} data-theme={theme} data-sidebar={preferences.sidebar} data-company={workspace?.key}>
    <a className={styles.skipLink} href="#command-main">মূল কনটেন্টে যান</a>
    {drawerOpen && <button className={styles.scrim} tabIndex={-1} aria-label="Close navigation" onClick={() => setDrawer(false)} />}
    <aside ref={sidebar} id="management-navigation" className={`${styles.sidebar} ${nav.sidePanel} ${drawerOpen ? styles.sidebarOpen : ''}`} aria-label="Management navigation" role={drawerOpen ? 'dialog' : undefined} aria-modal={drawerOpen || undefined} inert={mobile && !drawer} onKeyDown={event => {
      if (!drawerOpen || event.key !== 'Tab') return;
      const focusable = [...(sidebar.current?.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),summary,input') || [])].filter(element => element.getClientRects().length > 0);
      const first = focusable[0], last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
      <Link href={workspace?.homeHref ?? "/"} className={`${styles.brand} ${nav.fullBrand}`}><Image src={workspace?.logo ?? "/images/logo.png"} alt={workspace?.brand ?? "AL ISLAH"} width={140} height={50} priority />{workspace?.key==='srp'&&<span>SRP INT</span>}{workspace?.key==='mahmuda'&&<span>Mahmuda<br/>Global</span>}{workspace?.key==='ayman'&&<span>AYMAN<br/>TOURS &amp; TRAVELS</span>}</Link>
      <Link href={href('')} className={nav.miniBrand} aria-label={`${workspace?.brand ?? 'AL ISLAH'} Dashboard`}><Image src={workspace?.logo ?? "/images/logo.png"} alt={workspace?.brand ?? "AL ISLAH"} width={48} height={28} /></Link>
      <button data-nav-close className={styles.mobileClose} aria-label="Close navigation" onClick={() => setDrawer(false)}><X size={19} /></button>
      <Navigation currentUser={profile} closeSidebar={closeNavigation} compact={!mobile && preferences.sidebar==='compact'} counts={counts}/>
      <button className={nav.sidebarSettings} onClick={() => openDialog(settingsDialog)} aria-label="Customize navigation"><Settings2 size={17} /><span>Navigation সাজান</span></button>
      <div className={`${styles.sidebarFoot} ${nav.sideFooter}`}><ShieldCheck size={17} /><span>Verified workspace<small>{workspace?.verificationLabel ?? 'Supabase Auth · MFA'}</small></span><button aria-label="Sign out" onClick={onSignOut}><LogOut size={17} /></button></div>
    </aside>
    <div className={styles.body} inert={drawerOpen}>
      <div className={nav.headerStack}>
        <header className={`${styles.topbar} ${nav.topRow}`}>
          <div className={styles.breadcrumb}>
            <button className={styles.mobileMenu} aria-label="Open navigation" aria-expanded={drawerOpen} aria-controls="management-navigation" onClick={() => setDrawer(true)}><Menu size={20} /></button>
            <button className={`${styles.iconButton} ${nav.desktopToggle}`} aria-label={preferences.sidebar === 'compact' ? 'Expand sidebar' : 'Compact sidebar'} title={preferences.sidebar === 'compact' ? 'পুরো মেনু দেখুন' : 'Sidebar ছোট করুন'} onClick={() => savePreferences({ ...preferences, sidebar: preferences.sidebar === 'compact' ? 'expanded' : 'compact' })}>{preferences.sidebar === 'compact' ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}</button>
            {workspace?.key==='mahmuda'?<div className={styles.mahmudaPageTitle}><strong>{current}</strong><small>মাহমুদা গ্লোবাল · অফিস পরিচালনা</small></div>:workspace?.key==='ayman'?<div className={styles.aymanPageTitle}><strong>{current}</strong><small>আয়মান ট্যুরস অ্যান্ড ট্রাভেলস · অফিস পরিচালনা</small></div>:<>{workspace?.organizationCrumb ?? <Link className={nav.organizationCrumb} href="/management/dashboard">AL ISLAH</Link>}<ChevronRight size={13} className={nav.crumbArrow} /><span className={nav.groupCrumb}>{currentGroup?.label}<ChevronRight size={13}/></span><strong>{current}</strong></>}
          </div>
          <div className={styles.topActions}>
            {workspace?.publicSiteHref && <Link className={styles.iconButton} href={workspace.publicSiteHref} target="_blank" rel="noopener noreferrer" aria-label={`Open ${workspace.brand} website`} title={`${workspace.brand} ওয়েবসাইট`}><ArrowUpRight size={18}/></Link>}
            <button className={styles.searchTrigger} onClick={() => openDialog(searchDialog)} aria-label="Search all modules"><Search size={16} /><span>Search menus…</span><kbd>⌘ K</kbd></button>
            {preferences.showConnection && <span className={styles.liveStatus} data-state={connection} role="status"><i /><span>{connection === 'connected' ? 'Data connected' : connection === 'error' ? 'Check connection' : 'Checking data'}</span></span>}
            {preferences.showAlerts && <NotificationBell company={isCompanyId(workspace?.key)?workspace.key:'alislah'} identity={`${profile.id}:${profile.username??''}:${profile.role??''}`} className={styles.iconButton}/>}
            <button className={styles.iconButton} onClick={() => openDialog(settingsDialog)} aria-label="Top bar and navigation settings" title="Top Bar ও Navigation সাজান"><Settings2 size={19} /></button>
            <button className={`${styles.iconButton} ${nav.themeButton}`} onClick={toggleTheme} aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} title="Theme বদলান">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            <div ref={account} className={nav.account}>
              <button ref={profileButton} className={`${styles.profile} ${nav.profileButton}`} aria-label="Account menu" aria-expanded={profileOpen} aria-controls="account-actions" onClick={() => setProfileOpen(value => !value)}><span>{profile.name?.charAt(0) || 'M'}</span><div><strong>{profile.name}</strong><small>{profile.role}</small></div><ChevronDown size={13} /></button>
              {profileOpen && <div id="account-actions" className={nav.accountMenu}><div><strong>{profile.name}</strong><small>{profile.role}</small></div>{workspace?.profileHref !== null && <Link href={workspace?.profileHref ?? "/management/dashboard/profile"} onClick={closeNavigation}><Users size={16} />My profile</Link>}<button onClick={() => openDialog(settingsDialog)}><Settings2 size={16} />Navigation সাজান</button><button onClick={toggleTheme}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}{theme === 'dark' ? 'Light theme' : 'Dark theme'}</button><button onClick={() => setPreference('system')}>ডিভাইসের theme অনুসরণ</button><button onClick={() => { setProfileOpen(false); onSignOut(); }}><LogOut size={16} />Sign out</button></div>}
            </div>
          </div>
        </header>
        {preferences.showPinnedBar && <nav className={nav.pinnedBar} aria-label="Pinned shortcuts"><Star size={14} aria-hidden="true" /><div>{pinned.map(([label, suffix]) => {
          const count=suffix==='/whatsapp-chat'?counts.total:null;
          const countLabel='pending items';
          return <Link key={suffix} href={href(suffix)} aria-current={currentModule?.[1] === suffix ? 'page' : undefined}><ModuleIcon suffix={suffix} />{label}{count!==null&&count>0&&<small className={nav.shortcutCount} style={suffix==='/whatsapp-chat'?{background:'#dc2626',color:'#fff'}:undefined} aria-label={`${count} ${countLabel}`}>{count.toLocaleString()}</small>}</Link>;
        })}{!pinned.length && <button onClick={() => openDialog(settingsDialog)}>পছন্দের মেনু pin করুন</button>}</div><button className={nav.editPins} onClick={() => openDialog(settingsDialog)} aria-label="Edit pinned shortcuts" title="Shortcuts সাজান"><Settings2 size={16} /></button></nav>}
      </div>
      <main id="command-main" className={`${styles.main} ${(workspace?.overview ?? (pathname === '/management/dashboard')) ? styles.overviewMain : styles.legacyMain}`}><DashboardScope identity={`${workspace?.key??'alislah'}:${profile.id}:${profile.username??''}:${profile.role??''}`}>{children}</DashboardScope></main>
      <footer className={styles.footer}><span>{workspace?.footer ?? <>AL ISLAH International <i>·</i> RL-1628</>}</span><span>One connected workspace</span></footer>
    </div>
    <dialog ref={searchDialog} className={styles.searchDialog} aria-labelledby="module-search-title">
      <div className={styles.dialogHeader}><div><span className={styles.eyebrow}>WORKSPACE SEARCH</span><h2 id="module-search-title">কোন মেনু খুলবেন?</h2></div><button className={styles.iconButton} aria-label="Close search" onClick={() => searchDialog.current?.close()}><X size={19} /></button></div>
      <form onSubmit={event => { event.preventDefault(); if (matches[0]) { router.push(href(matches[0][1])); activateResult(); } }}><label className={styles.dialogSearch}><Search size={18} /><input autoFocus value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); results.current?.querySelector<HTMLAnchorElement>('a')?.focus(); } }} placeholder="Leads, passport, accounts…" aria-label="Find an existing module" /></label></form>
      <div ref={results} className={`${styles.searchResults} ${nav.moduleResults}`} onKeyDown={event => {
        if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        const links = [...(results.current?.querySelectorAll('a') || [])];
        const index = links.indexOf(event.target as HTMLAnchorElement);
        if (index < 0 || !links.length) return;
        event.preventDefault(); links[(index + (event.key === 'ArrowDown' ? 1 : links.length - 1)) % links.length].focus();
      }}>{matches.map(([label, suffix, detail]) => <div key={suffix}><Link href={href(suffix)} onClick={activateResult}><ModuleIcon suffix={suffix} /><span><strong>{label}</strong><small>{detail}</small></span><ArrowUpRight size={16} /></Link><button className={styles.iconButton} aria-label={`${pinned.some(item => item[1] === suffix) ? 'Unpin' : 'Pin'} ${label}`} aria-pressed={pinned.some(item => item[1] === suffix)} disabled={!pinned.some(item => item[1] === suffix) && pinned.length >= maxPinned} onClick={() => togglePin(suffix)}><Star size={17} fill={pinned.some(item => item[1] === suffix) ? 'currentColor' : 'none'} /></button></div>)}{!matches.length && <p className={styles.empty}>কোনো মেনু পাওয়া যায়নি। অন্য নাম দিয়ে খুঁজুন।</p>}</div>
      <p className={styles.searchHint}>Enter খুলুন · ↑ ↓ নির্বাচন · Esc বন্ধ · Ctrl / ⌘ K Search · ★ pin করুন</p>
    </dialog>
    <NavigationSettings dialogRef={settingsDialog} value={preferences} available={available} onChange={savePreferences} />
  </div>;
}
