import { ArrowDown, ArrowUp, PanelLeft, PanelLeftClose, RotateCcw, Star, X } from 'lucide-react';
import type { RefObject } from 'react';
import { modules } from './modules';
import { maxPinned, navigationDefaults, type NavigationPreferences } from './navigation-preferences';
import styles from './command-center.module.css';
import nav from './navigation.module.css';

export default function NavigationSettings({ dialogRef, value, available, onChange }: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  value: NavigationPreferences;
  available: readonly (typeof modules)[number][];
  onChange: (value: NavigationPreferences) => void;
}) {
  const pins = value.pinned.filter(suffix => available.some(item => item[1] === suffix));
  const move = (index: number, direction: number) => {
    const next = [...pins];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    onChange({ ...value, pinned: next });
  };
  return <dialog ref={dialogRef} className={`${styles.searchDialog} ${nav.settingsDialog}`} aria-labelledby="navigation-settings-title">
    <div className={styles.dialogHeader}>
      <div><h2 id="navigation-settings-title">Navigation সাজান</h2><p className={nav.subtle}>নিজের কাজের সুবিধামতো মেনু ও Top Bar সাজিয়ে নিন।</p></div>
      <button className={styles.iconButton} aria-label="Close navigation settings" onClick={() => dialogRef.current?.close()}><X size={20} /></button>
    </div>
    <fieldset className={nav.settingSection}><legend>Sidebar-এর ধরন</legend><div className={nav.layoutChoices}>
      {(['expanded', 'compact'] as const).map(mode => <label key={mode} data-selected={value.sidebar === mode}>
        <input type="radio" name="sidebar-layout" checked={value.sidebar === mode} onChange={() => onChange({ ...value, sidebar: mode })} />
        {mode === 'expanded' ? <PanelLeft size={23} /> : <PanelLeftClose size={23} />}
        <span><strong>{mode === 'expanded' ? 'পুরো মেনু' : 'ছোট sidebar'}</strong><small>{mode === 'expanded' ? 'নাম ও আগের মেনু group' : 'আইকন; কাজের জন্য বেশি জায়গা'}</small></span>
      </label>)}
    </div></fieldset>
    <fieldset className={nav.settingSection}><legend>Top Bar-এ দেখান</legend>
      {([
        ['showPinnedBar', 'Pin করা মেনুর shortcuts'],
        ['showConnection', 'ডাটা সংযোগের অবস্থা'],
        ['showAlerts', 'জরুরি কাজের বাটন'],
      ] as const).map(([key, label]) => <label className={nav.settingToggle} key={key}><span>{label}</span><input type="checkbox" checked={value[key]} onChange={event => onChange({ ...value, [key]: event.target.checked })} /></label>)}
    </fieldset>
    <section className={nav.settingSection} aria-labelledby="pinned-navigation-title">
      <h3 id="pinned-navigation-title"><Star size={16} /> পছন্দের মেনু <span>{pins.length}/{maxPinned}</span></h3>
      <p className={nav.subtle}>সর্বোচ্চ ৬টি মেনু pin করতে পারবেন। তীর দিয়ে ক্রম বদলান।</p>
      {pins.length > 0 && <ol className={nav.orderedPins}>{pins.map((suffix, index) => <li key={suffix}>
        <span>{available.find(item => item[1] === suffix)?.[0]}</span>
        <button className={styles.iconButton} aria-label={`Move ${available.find(item => item[1] === suffix)?.[0]} up`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={16} /></button>
        <button className={styles.iconButton} aria-label={`Move ${available.find(item => item[1] === suffix)?.[0]} down`} disabled={index === pins.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} /></button>
        <button className={styles.iconButton} aria-label={`Unpin ${available.find(item => item[1] === suffix)?.[0]}`} onClick={() => onChange({ ...value, pinned: pins.filter(item => item !== suffix) })}><X size={15} /></button>
      </li>)}</ol>}
      <div className={nav.pinChoices}>{available.map(([label, suffix]) => <label key={suffix}>
        <input type="checkbox" checked={pins.includes(suffix)} disabled={!pins.includes(suffix) && pins.length >= maxPinned} onChange={event => onChange({ ...value, pinned: event.target.checked ? [...pins, suffix] : pins.filter(item => item !== suffix) })} />
        <span>{label}</span>
      </label>)}</div>
    </section>
    <footer className={nav.settingsFooter}><small>পছন্দগুলো এই browser-এ সংরক্ষিত থাকবে। আগের মেনু বাদ যাবে না।</small><button className={styles.secondaryButton} onClick={() => onChange({ ...navigationDefaults, pinned: navigationDefaults.pinned.filter(suffix => available.some(item => item[1] === suffix)) })}><RotateCcw size={15} />Reset layout</button></footer>
  </dialog>;
}
