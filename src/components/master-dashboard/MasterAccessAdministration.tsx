'use client';

import Link from 'next/link';
import {useEffect, useState, type FormEvent, type ReactNode} from 'react';
import {pageSize, roleNames, type AgencyChange, type AgencyRow, type AuditRow, type Directory, type GrantChange,
  type GrantState, type UserAccess, type UserRow} from '@/lib/access-control/administration';
import {rolePermissionCeilings, roles, type PermissionKey, type TargetRole} from '@/lib/access-control/registry';
import {useMasterLanguage} from './MasterDashboardPreferences';
import {administrationText} from './master-access-copy';
import s from './master-access-administration.module.css';

const endpoint = '/api/master/administration';
const stateLabel: Record<GrantState, string> = {active: "Active", suspended: "Suspended", revoked: "Revoked", expired: "Expired"};
const errors: Record<string, string> = {
  MASTER_ACCESS_DENIED: "Verified Master Admin authority is required.",
  USER_NOT_FOUND: "Account not found.", AGENCY_NOT_FOUND: "Agency not found.",
  RETRY_GRANT: "Another change is in progress. Reload the current record before trying again.",
  STALE_VERSION: "This record has changed. Reload and review the current values.",
  AGENCY_LIMIT: "The agency limit for this role has been reached.",
  AGENCY_SUSPENDED: "Access to this agency is suspended.",
  FORBIDDEN: "You do not have authority to make this change.",
  ACCESS_DENIED: "You do not have permission for this action.", SIGN_IN_REQUIRED: "Sign in again.",
  ROLE_INACTIVE: "Activate the user’s role first.",
  LEGACY_MASTER_MANAGED: "This Master’s authority is managed by a verified legacy record.",
  PREVIEW_READ_ONLY: "Changes cannot be saved in this preview.",
  INVALID_GRANT: "The combination of account, expiry and permissions is invalid.",
  INVALID_INPUT: "Check the submitted values and try again.",
};
const unavailable = "Verified data is currently unavailable.";
function readableError(code: unknown) { return typeof code === 'string' ? errors[code] ?? unavailable : unavailable; }
function useAdministrationText() {
  const {language} = useMasterLanguage();
  const t = (english: string) => administrationText(language, english);
  function showExpiry(value: string | null) {
  return value ? new Date(value).toLocaleString(language === 'bn' ? 'bn-BD' : 'en-GB', {timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short'}) : t('No expiry');
  }
  return {t, showExpiry};
}

function useRead<T>(url: string | null, revision: number) {
  const key = url ? url + '#' + revision : null;
  const [result, setResult] = useState<{key: string; data?: T; error?: string} | null>(null);
  useEffect(() => {
    if (!url || !key) return;
    const abort = new AbortController();
    fetch(url, {cache: 'no-store', credentials: 'same-origin', signal: abort.signal})
      .then(async response => {
        const data = await response.json();
        if (abort.signal.aborted) return;
        setResult(response.ok ? {key, data} : {key, error: readableError(data?.error)});
      }).catch(() => { if (!abort.signal.aborted) setResult({key, error: unavailable}); });
    return () => abort.abort();
  }, [url, key]);
  return result?.key === key ? result : null;
}

function DirectoryPanel<T>({kind, title, placeholder, version, render}: {
  kind: 'users' | 'agencies' | 'activity'; title: string; placeholder?: string; version: number;
  render: (items: T[]) => ReactNode;
}) {
  const {t} = useAdministrationText();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const params = new URLSearchParams({view: kind, offset: String(offset)});
  if (query) params.set('q', query);
  const result = useRead<Directory<T>>(endpoint + '?' + params, version + retry);
  function submit(event: FormEvent) { event.preventDefault(); setOffset(0); setQuery(search.trim()); }
  return <section className={s.panel} aria-label={title}>
    <h3>{title}</h3>
    {placeholder && <form className={s.search} onSubmit={submit}>
      <label>{placeholder}<input type="search" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} /></label>
      <button type="submit">{t("Search")}</button>
    </form>}
    {!result ? <p role="status">{t("Loading…")}</p>
      : result.error || !result.data ? <p role="alert">{t(result.error ?? unavailable)} <button onClick={() => setRetry(retry + 1)}>{t("Retry")}</button></p>
      : <>
        {result.data.items.length ? render(result.data.items) : <p>{t("No records found.")}</p>}
        <nav className={s.pagination} aria-label={title + ' ' + t('pages')}>
          <button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))}>{t("Previous page")}</button>
          <span>{result.data.items.length ? `${offset + 1}–${offset + result.data.items.length} / ${result.data.total}` : `${t('Total')} ${result.data.total}`}</span>
          <button disabled={offset + pageSize >= result.data.total} onClick={() => setOffset(offset + pageSize)}>{t("Next page")}</button>
        </nav>
      </>}
  </section>;
}

function Confirmation({change, children, onCancel, onReload}: {
  change: AgencyChange | GrantChange; children: ReactNode; onCancel: () => void; onReload: (saved: boolean) => void;
}) {
  const {t} = useAdministrationText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  async function confirm() {
    if (busy || stale) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(endpoint, {method: 'POST', credentials: 'same-origin',
        headers: {'content-type': 'application/json'}, body: JSON.stringify({...change, confirmed: true})});
      const data = await response.json();
      if (response.ok && data.success === true) { onReload(true); return; }
      setStale(data.error === 'STALE_VERSION' || data.error === 'RETRY_GRANT');
      setError(readableError(data.error));
    } catch { setError("Reload the record to verify whether the change was saved."); setStale(true); }
    finally { setBusy(false); }
  }
  return <div className={s.review} aria-label={t("Confirm change")}>
    <h4>{t("Confirm change")}</h4>{children}
    {error && <p role="alert">{t(error)}</p>}
    <div className={s.actions}>
      <button disabled={busy || stale} onClick={confirm}>{busy ? t("Saving…") : t("Confirm change")}</button>
      {stale ? <button onClick={() => onReload(false)}>{t("Reload current record")}</button> : <button disabled={busy} onClick={onCancel}>{t("Cancel")}</button>}
    </div>
  </div>;
}

function AgencyDetails({row, updated}: {row: AgencyRow; updated: (saved: boolean) => void}) {
  const {t} = useAdministrationText();
  const [next, setNext] = useState<AgencyChange['state'] | null>(null);
  const state = row.configured ? t(stateLabel[row.state]) : t("Existing grants · no lifecycle decision");
  function reload(saved: boolean) { setNext(null); updated(saved); }
  return <article className={s.details}>
    <h4>{row.name}</h4>
    <dl><dt>{t("Agency ID")}</dt><dd>{row.id}</dd><dt>{t("Access")}</dt><dd>{state}</dd>
      <dt>{t("Inquiry routing")}</dt><dd>{row.routingApproved ? t("Approved") : t("Not approved")} · {row.receiving ? t("Receiving on") : t("Receiving off")}</dd></dl>
    {next ? <Confirmation change={{operation: 'agency', agencyId: row.id, expectedVersion: row.version, state: next}}
      onCancel={() => setNext(null)} onReload={reload}><p>{row.name} · {state} → {t(stateLabel[next])}</p>
      <p>{next === 'suspended' ? t("At the next authorization check, this agency’s workspace role grants will stop providing access.") : t("Existing active grants will provide workspace access for this agency.")}</p>
    </Confirmation> : <div className={s.actions}>
      {(!row.configured || row.state !== 'active') && <button onClick={() => setNext('active')}>{t("Activate")}</button>}
      {row.state !== 'suspended' && <button onClick={() => setNext('suspended')}>{t("Suspend access")}</button>}
      <Link href="/admin?section=approvals">{t("Review applications and approvals")}</Link>
    </div>}
  </article>;
}
export function MasterAgencyManagement() {
  const {t} = useAdministrationText();
  const [selected, setSelected] = useState('');
  const [version, setVersion] = useState(0);
  const [saved, setSaved] = useState(false);
  return <div className={s.stack}>{saved && <p role="status">{t("Agency access was saved.")}</p>}<DirectoryPanel<AgencyRow> kind="agencies" title={t("Agency directory")} placeholder={t("Agency name or ID")} version={version}
    render={rows => <><div className={s.list}>{rows.map(row =>
      <button className={s.item} key={row.id} aria-pressed={selected === row.id} onClick={() => setSelected(row.id)}>
        <strong>{row.name}</strong><span>{row.configured ? t(stateLabel[row.state]) : t("Existing grants · no lifecycle decision")}</span></button>)}</div>
      {rows.filter(a => a.id === selected).map(row => <AgencyDetails key={row.id + row.version} row={row} updated={didSave => { setSaved(didSave); setVersion(version + 1); }} />)}</>} /></div>;
}

function AccessInventory({detail}: {detail: UserAccess}) {
  const {t, showExpiry} = useAdministrationText();
  return <div className={s.details}>
    <h4>{t("Effective roles and agencies")}</h4>
    {(detail.master.legacy || detail.master.state !== null || detail.master.effective) && <details>
      <summary><strong>Master Admin</strong> · {detail.master.effective ? t("Effective") : t("Not effective")}</summary>
      <p>{detail.master.legacy ? t("Verified legacy authority") : t("Platform grant")}
        {detail.master.state && ` · ${t(stateLabel[detail.master.state])}`} · {showExpiry(detail.master.expiresAt)}</p>
      <h5>{t("Effective permissions")}</h5><KeyList keys={detail.master.effective ? rolePermissionCeilings.master_admin : []} />
    </details>}
    {!detail.roles.length && !detail.master.effective && <p>{t("No active role found.")}</p>}
    <ul>{detail.roles.map(r => <li key={r.role}>{roleNames[r.role]} · {t(stateLabel[r.state])} · {r.effective ? t("Effective") : t("Not effective")}</li>)}</ul>
    {(detail.roles.some(r => r.role === 'central_admin') || detail.grants.some(g => g.role === 'central_admin')) &&
      <p>{t("Central Admin active agencies")} <strong>{detail.grants.filter(g => g.role === 'central_admin' && g.effective).length} / 3</strong></p>}
    {detail.grants.map(g => <details key={g.role + ':' + g.agencyId}>
      <summary>{roleNames[g.role]} · {g.agencyId} · {g.effective ? t("Effective") : t("Not effective")}</summary>
      <p>{t(stateLabel[g.state])} · {showExpiry(g.expiresAt)}</p><p>{t("Effective permissions")}</p>
      <KeyList keys={g.effective ? g.permissions : []} />
    </details>)}
  </div>;
}

function KeyList({keys}: {keys: readonly string[]}) {
  const {t} = useAdministrationText();
  return keys.length ? <ul className={s.keys}>{keys.map(key => <li key={key}><code>{key}</code></li>)}</ul> : <p>{t("No permissions.")}</p>;
}
function GrantEditor({detail, role, agency, updated}: {detail: UserAccess; role: TargetRole; agency: AgencyRow | null; updated: (saved: boolean) => void}) {
  const {t, showExpiry} = useAdministrationText();
  const scoped = agency !== null;
  const grant = detail.grants.find(g => g.role === role && g.agencyId === agency?.id);
  const previous = role === 'master_admin' ? detail.master : scoped ? grant : detail.roles.find(r => r.role === role);
  const oldKeys = grant?.permissions ?? [];
  const [state, setState] = useState<GrantChange['state']>('active');
  const [keys, setKeys] = useState<PermissionKey[]>(oldKeys);
  const [review, setReview] = useState(false);
  const expiry = previous?.expiresAt ?? null;
  const initialTime = expiry ? new Date(Date.parse(expiry) + 6 * 3600_000).toISOString().slice(0, 16) : '';
  const [expiresAt, setExpiresAt] = useState(initialTime);
  const isActive = state === 'active';
  const after = scoped && isActive ? keys : [];
  const nextExpiry = !isActive || !expiresAt ? null : expiresAt === initialTime ? expiry : expiresAt + ':00+06:00';
  const validExpiry = !nextExpiry || Number.isFinite(Date.parse(nextExpiry));
  const roleRow = detail.roles.find(row => row.role === role);
  const inactiveRole = scoped && !!roleRow && !roleRow.effective;
  const inactiveAgency = scoped && agency.state === 'suspended';
  const fixed = role === 'master_admin' && (detail.master.legacy || !detail.canManagePlatformMaster);
  const unchanged = previous?.state === state && (expiry === nextExpiry || (!isActive && !expiry))
    && after.length === oldKeys.length && after.every(key => oldKeys.includes(key));
  const change: GrantChange = {operation: 'grant', userId: detail.user.id, role, agencyId: agency?.id ?? null,
    state, permissions: after, expiresAt: nextExpiry, expectedVersion: detail.version};
  function toggle(key: PermissionKey) { setKeys(old => old.includes(key) ? old.filter(k => k !== key) : [...old, key]); }
  function reload(saved: boolean) { setReview(false); updated(saved); }
  if (fixed) return <p>{detail.master.legacy ? t("This Master’s authority is managed by a verified legacy record.") : t("Only the verified original Master can manage platform Master grants.")}</p>;
  if (review) return <Confirmation change={change} onCancel={() => setReview(false)} onReload={reload}>
    <p><strong>{detail.user.label}</strong> · {roleNames[role]} · {agency?.name ?? t("Role")} </p>
    <p>{previous?.state ? t(stateLabel[previous.state]) : t("Unassigned")} → {t(stateLabel[state])}</p>
    {isActive && <p>{t("Expires ·")} {showExpiry(nextExpiry)}</p>}
    {scoped && <><h5>{t("Previous permissions")}</h5><KeyList keys={oldKeys} /><h5>{t("Permissions after change")}</h5><KeyList keys={after} /></>}
    {scoped && isActive && !roleRow && <p>{t("The user’s")} {roleNames[role]} {t("role will also be activated.")}</p>}
    {!scoped && !isActive && role !== 'master_admin' && <p>{t("This role’s agency assignments and permissions will be revoked.")}</p>}
  </Confirmation>;
  return <div className={s.editor}>
    <label>{t("Decision")}<select value={state} onChange={e => setState(e.target.value as GrantChange['state'])}>
      <option value="active">{t("Activate or update")}</option><option value="suspended">{t("Suspended")}</option><option value="revoked">{t("Revoke")}</option>
    </select></label>
    {isActive && <label>{t("Expiry in Dhaka time (optional)")}<input type="datetime-local" value={expiresAt} onChange={e => setExpiresAt(e.target.value)} /></label>}
    {scoped && isActive && <fieldset><legend>{t("Permissions for this agency")}</legend><div className={s.checks}>
      {rolePermissionCeilings[role].map(key => <label key={key}><input type="checkbox" checked={keys.includes(key)} onChange={() => toggle(key)} />{key}</label>)}
    </div></fieldset>}
    {isActive && inactiveRole && <p>{t("Activate the user’s role before assigning an agency.")}</p>}
    {isActive && inactiveAgency && <p>{t("Access to this agency is suspended.")}</p>}
    {!validExpiry && <p role="alert">{t("Enter a valid future time.")}</p>}
    <button disabled={isActive && (!detail.user.active || inactiveRole || inactiveAgency) || unchanged || !validExpiry || (!previous?.state && !isActive)} onClick={() => setReview(true)}>{t("Review change")}</button>
  </div>;
}

function UserEditor({detail, updated}: {detail: UserAccess; updated: (saved: boolean) => void}) {
  const {t} = useAdministrationText();
  const [role, setRole] = useState<TargetRole>('central_admin');
  const [mode, setMode] = useState<'role' | 'agency'>('role');
  const [agency, setAgency] = useState<AgencyRow | null>(null);
  const isAgency = mode === 'agency' && role !== 'master_admin';
  return <article className={s.panel}>
    <h3>{detail.user.label}</h3><p>{t("Account ·")} {detail.user.active ? t("Active") : t("Inactive")}</p>
    <AccessInventory detail={detail} />
    <h4>{t("Manage roles and permissions")}</h4>
    <div className={s.grid}>
      <label>{t("Role")}<select value={role} onChange={e => setRole(e.target.value as TargetRole)}>{roles.map(r => <option key={r} value={r}>{roleNames[r]}</option>)}</select></label>
      {role !== 'master_admin' && <label>{t("Change scope")}<select value={mode} onChange={e => setMode(e.target.value as 'role' | 'agency')}>
        <option value="role">{t("User role")}</option><option value="agency">{t("Agency assignment and permissions")}</option>
      </select></label>}
    </div>
    {isAgency && <DirectoryPanel<AgencyRow> kind="agencies" title={t("Select an agency")} placeholder={t("Agency name or ID")} version={0}
      render={rows => <div className={s.actions}>{rows.map(row => <button key={row.id} aria-pressed={agency?.id === row.id}
        onClick={() => setAgency(row)}>{row.name}</button>)}</div>} />}
    {isAgency && agency && <p>{t("Selected agency ·")} <strong>{agency.name}</strong></p>}
    {(!isAgency || agency) && <GrantEditor key={[detail.version, role, isAgency ? agency?.id : 'role'].join(':')}
      detail={detail} role={role} agency={isAgency ? agency : null} updated={updated} />}
  </article>;
}

export function MasterUserAccess() {
  const {t} = useAdministrationText();
  const [selected, setSelected] = useState('');
  const [userVersion, setUserVersion] = useState(0);
  const [saved, setSaved] = useState(false);
  const selectedUrl = selected ? endpoint + '?' + new URLSearchParams({view: 'user', id: selected}) : null;
  const result = useRead<UserAccess>(selectedUrl, userVersion);
  return <div className={s.stack}>{saved && <p role="status">{t("User access was saved.")}</p>}<DirectoryPanel<UserRow> kind="users" title={t("Find a user")} placeholder={t("Verified sign-in identity or user ID")} version={userVersion}
    render={items => <div className={s.list}>{items.map(u => <button key={u.id} className={s.item} aria-pressed={selected === u.id}
      onClick={() => { setSaved(false); setSelected(u.id); }}><strong>{u.label}</strong><span>{u.active ? t("Active") : t("Inactive")}</span></button>)}</div>} />
    {selected && (!result ? <p role="status">{t("Loading user access…")}</p>
      : result.error || !result.data ? <p role="alert">{t(result.error ?? unavailable)} <button onClick={() => setUserVersion(userVersion + 1)}>{t("Retry")}</button></p>
      : <UserEditor key={result.data.user.id + result.data.version} detail={result.data} updated={didSave => { setSaved(didSave); setUserVersion(userVersion + 1); }} />)}
  </div>;
}

export function MasterAuditOverview() {
  const {t, showExpiry} = useAdministrationText();
  return <DirectoryPanel<AuditRow> kind="activity" title={t("Recent administrative activity")} version={0}
    render={rows => <ol className={s.events}>{rows.map(row => <li key={row.id}>
      <strong>{row.action}</strong> · {row.outcome === 'allowed' ? t("Approved") : row.outcome === 'denied' ? t("Denied") : row.outcome}
      <dl><dt>{t("Time (Dhaka)")}</dt><dd>{showExpiry(row.at)}</dd><dt>{t("Actor")}</dt><dd>{row.actorId}</dd>
        {row.targetUserId && <><dt>{t("Affected user")}</dt><dd>{row.targetUserId}</dd></>}
        <dt>{t("Scope")}</dt><dd>{row.agencyId ?? t("Platform")}</dd>
        {row.role && <><dt>{t("Role")}</dt><dd>{roleNames[row.role as TargetRole] ?? row.role}</dd></>}</dl>
      {row.permissionsBefore && row.permissionsAfter && <details><summary>{t("Permission changes")}</summary><h5>{t("Before")}</h5><KeyList keys={row.permissionsBefore} /><h5>{t("After")}</h5><KeyList keys={row.permissionsAfter} /></details>}
    </li>)}</ol>} />;
}
