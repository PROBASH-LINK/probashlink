'use client';

import Link from 'next/link';
import {useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode} from 'react';
import {ChevronsLeft, ChevronsRight, LogOut, Menu, RefreshCw, X} from 'lucide-react';
import EnterpriseBrand from './EnterpriseBrand';
import {useCachedDisplayUser} from '@/components/session/useCachedDisplayUser';
import {EnterpriseDisplayControls, useEnterpriseDisplay} from './EnterprisePreferences';
import {railCollapsedOnServer, readRailCollapsed, subscribeRail, writeRailCollapsed} from '@/lib/enterprise-ui/display-store';
import s from './shell.module.css';

export type ShellLink = {href: string; label: string; icon?: ReactNode; current?: boolean};
export type ShellProduct = 'master' | 'central' | 'agency' | 'staff' | 'marketing' | 'audit' | 'workflow' | 'access';

type Props = {
  product: ShellProduct;
  /** Page heading (the `<h1>`); dashboards keep their section `<h2>` in the content. */
  title: string;
  /** Short workspace caption under the brand, e.g. "Central workspace". */
  caption?: string;
  /** Section navigation: a desktop rail, a horizontal strip on small screens. */
  navigation?: ReactNode;
  /** Cross-workspace links (approvals, audit, my workspaces). */
  links?: ShellLink[];
  /** Agency, role or scope selection shown in the context bar under the header. */
  context?: ReactNode;
  /** Extra header actions (links, buttons). */
  actions?: ReactNode;
  /** Alerts and status notices shown above the content. */
  notice?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  onSignOut?: () => void;
  signingOut?: boolean;
  /** The account label when the legacy display cache has none. */
  accountFallback?: string;
  children: ReactNode;
};

/**
 * The shared application shell for the enterprise dashboards. It owns layout,
 * brand, navigation placement, language and theme controls, refresh and sign-out.
 * Authorization, data loading and section logic stay inside each dashboard.
 */
export default function EnterpriseShell({product, title, caption, navigation, links = [], context, actions, notice,
  onRefresh, refreshing = false, onSignOut, signingOut = false, accountFallback, children}: Props) {
  const {language, theme, resolvedTheme, t} = useEnterpriseDisplay();
  const display = useCachedDisplayUser();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const collapsed = useSyncExternalStore(subscribeRail, readRailCollapsed, railCollapsedOnServer);
  const drawer = useRef<HTMLDialogElement>(null);
  const id = useId();
  const accountName = display.user?.name?.trim() || display.user?.username?.trim() || accountFallback || t('Signed in', 'সাইন ইন করা');
  const initial = Array.from(accountName)[0]?.toUpperCase() || 'P';

  useEffect(() => {
    const dialog = drawer.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) dialog.showModal();
    else if (!drawerOpen && dialog.open) dialog.close();
  }, [drawerOpen]);
  useEffect(() => {
    if (!drawerOpen) return;
    const media = window.matchMedia('(min-width: 1024px)');
    const close = () => { if (media.matches) setDrawerOpen(false); };
    media.addEventListener('change', close);
    return () => media.removeEventListener('change', close);
  }, [drawerOpen]);

  function toggleRail() { writeRailCollapsed(!collapsed); }

  const linkList = links.length > 0 && <nav className={s.links} aria-label={t('Related workspaces', 'সংশ্লিষ্ট কর্মক্ষেত্র')}>
    {links.map(link => <a key={link.href} href={link.href} aria-current={link.current ? 'page' : undefined}>
      {link.icon}<span>{link.label}</span></a>)}
  </nav>;
  const account = <div className={s.account}>
    <span className={s.avatar} aria-hidden="true">{initial}</span>
    <span className={s.accountName}><strong>{accountName}</strong><small>{caption}</small></span>
    {onSignOut && <button type="button" className={s.iconButton} disabled={signingOut} onClick={onSignOut}
      aria-label={t('Sign out', 'সাইন আউট')} title={t('Sign out', 'সাইন আউট')}><LogOut size={17} aria-hidden="true"/></button>}
  </div>;

  return <div className={s.shell} data-enterprise-ui="" data-enterprise-theme={theme} data-product={product}
    data-rail={collapsed ? 'collapsed' : 'open'} data-natural-case="" lang={language}>
    <a className={s.skip} href={`#${id}-content`}>{t('Skip to content', 'মূল কনটেন্টে যান')}</a>
    <aside className={s.rail} aria-label={t('Workspace navigation', 'কর্মক্ষেত্র নেভিগেশন')}>
      <div className={s.brandRow}>
        <Link href="/" className={s.brand} aria-label="PROBASH LINK"><EnterpriseBrand on="dark" width={168} decorative/></Link>
        <span className={s.brandMark} aria-hidden="true"><EnterpriseBrand on="dark" mode="icon" width={40} decorative/></span>
        <button type="button" className={`${s.iconButton} ${s.railToggle}`} onClick={toggleRail} aria-pressed={collapsed}
          aria-label={collapsed ? t('Expand navigation', 'নেভিগেশন বড় করুন') : t('Collapse navigation', 'নেভিগেশন ছোট করুন')}>
          {collapsed ? <ChevronsRight size={18} aria-hidden="true"/> : <ChevronsLeft size={18} aria-hidden="true"/>}
        </button>
      </div>
      {caption && <p className={s.caption}>{caption}</p>}
      <div className={s.navSlot}>{navigation}</div>
      <div className={s.railLinks}>{linkList}</div>
      <div className={s.railFoot}>{account}</div>
    </aside>
    <div className={s.workspace}>
      <header className={s.topbar}>
        <div className={s.topLead}>
          <button type="button" className={`${s.iconButton} ${s.menuButton}`} aria-expanded={drawerOpen} aria-controls={`${id}-drawer`}
            onClick={() => setDrawerOpen(true)} aria-label={t('Open menu', 'মেনু খুলুন')}><Menu size={20} aria-hidden="true"/></button>
          <span className={s.topBrand}><EnterpriseBrand on={resolvedTheme} width={132} decorative className={s.brandWide}/>
            <EnterpriseBrand on={resolvedTheme} mode="icon" width={34} decorative className={s.brandNarrow}/></span>
          <div className={s.heading}><span className={s.crumb}>Probash Link</span><h1>{title}</h1></div>
        </div>
        <div className={s.topTools}>
          {actions && <div className={s.actions}>{actions}</div>}
          <EnterpriseDisplayControls compact show="language" className={s.languageControls}/>
          <EnterpriseDisplayControls compact show="theme" className={s.desktopControls}/>
          {onRefresh && <button type="button" className={s.toolButton} onClick={onRefresh} disabled={refreshing} aria-busy={refreshing || undefined}
            aria-label={t('Refresh', 'রিফ্রেশ')} title={t('Refresh', 'রিফ্রেশ')}>
            <RefreshCw size={16} aria-hidden="true" className={refreshing ? s.spin : undefined}/><span>{t('Refresh', 'রিফ্রেশ')}</span></button>}
        </div>
      </header>
      {context && <div className={s.contextBar}>{context}</div>}
      {notice && <div className={s.notices}>{notice}</div>}
      <main id={`${id}-content`} className={s.main} tabIndex={-1}>{children}</main>
    </div>
    <dialog id={`${id}-drawer`} ref={drawer} className={s.drawer} aria-label={t('Workspace menu', 'কর্মক্ষেত্র মেনু')}
      onCancel={() => setDrawerOpen(false)} onClose={() => setDrawerOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) setDrawerOpen(false); }}>
      <div className={s.drawerInner} data-enterprise-ui="" data-enterprise-theme={theme} lang={language}>
        <div className={s.drawerHead}><EnterpriseBrand on={resolvedTheme} width={150} decorative/>
          <button type="button" className={s.iconButton} onClick={() => setDrawerOpen(false)} aria-label={t('Close menu', 'মেনু বন্ধ করুন')}><X size={20} aria-hidden="true"/></button></div>
        {caption && <p className={s.drawerCaption}>{caption}</p>}
        <EnterpriseDisplayControls show="theme"/>
        {linkList}
        <div className={s.drawerFoot}>{account}
          {onSignOut && <button type="button" className={s.toolButton} disabled={signingOut} onClick={onSignOut} aria-label={t('Sign out', 'সাইন আউট')}><LogOut size={16} aria-hidden="true"/><span>{t('Sign out', 'সাইন আউট')}</span></button>}</div>
      </div>
    </dialog>
  </div>;
}
