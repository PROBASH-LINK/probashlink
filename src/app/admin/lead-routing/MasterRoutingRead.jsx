"use client";
import { useEffect, useState } from "react";
import { companyLabels } from "@/lib/companies/catalog";
import panel from "@/components/master-dashboard/master-control-center.module.css";
import CommunicationMonitor from "./CommunicationMonitor";
import s from "./routing.module.css";
const views = {
  assignments: "Assignments",
  unassigned: "Unassigned",
  history: "History",
  processing: "Processing",
};
export default function MasterRoutingRead({ scope, central = false, canEdit = false }) {
  const [filter, setFilter] = useState(scope);
  const [agencies, setAgencies] = useState([]);
  useEffect(() => {
    if (!central) return;
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch('/api/admin/marketplace-agencies', {cache:'no-store',signal:controller.signal});
        if (!response.ok) return;
        const data = await response.json();
        if (Array.isArray(data.agencies) && !controller.signal.aborted) setAgencies(data.agencies);
      } catch { /* Existing scope still works while the directory is unavailable. */ }
    }
    void refresh();
    window.addEventListener('marketplace-agency-registered',refresh);
    return () => { window.removeEventListener('marketplace-agency-registered',refresh); controller.abort(); };
  }, [central]);
  const [view, setView] = useState("assignments"),
    [cursor, setCursor] = useState(null),
    [revision, setRevision] = useState(0),
    [result, setResult] = useState(null);
  const params = new URLSearchParams({ scope: central ? filter : scope, view });
  if (cursor) params.set("before", cursor);
  const query = params.toString(),
    key = query + "#" + revision;
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const response = await fetch("/api/admin/lead-routing?" + query, {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok)
          throw Error(
            response.status === 403
              ? "Routing access denied"
              : "Routing data unavailable",
          );
        const value = await response.json();
        if (!controller.signal.aborted) setResult({ key, value });
      } catch (e) {
        if (!controller.signal.aborted) setResult({ key, error: e.message });
      }
    }
    void read();
    return () => controller.abort();
  }, [query, key]);
  const current = result?.key === key ? result : null,
    data = current?.value;
  return (
    <section className={panel.panel} aria-label={central ? "Central communication" : "WhatsApp lead routing"}>
      <div className={panel.panelHeading}>
        <div>
          <h2>{central ? 'Customer communication and lead routing' : 'WhatsApp lead routing'}</h2>
          {!central && <p>+880 1321-586501</p>}
        </div>
      </div>
      <div className={s.tabs}>
        {central && agencies.length > 0 && <label>Agency <select value={filter} onChange={event => {
          setFilter(event.target.value); setCursor(null); setView('assignments');
        }}><option value="all">All agencies</option>{agencies.map(a => <option key={a.id} value={a.id}>{a.name || a.id}</option>)}</select></label>}
        {Object.entries(views)
          .filter(([v]) => v !== "unassigned" || (central ? filter : scope) === "all")
          .map(([v, label]) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => {
                setView(v);
                setCursor(null);
              }}
            >
              {label}
            </button>
          ))}
      </div>
      {central && <CommunicationMonitor key={filter} agency={filter} canEdit={canEdit}/> }
      {!current && (
        <p role="status" className={s.note}>
          Loading assignments…
        </p>
      )}
      {current?.error && (
        <p role="alert" className={s.note}>
          {current.error}{" "}
          <button onClick={() => setRevision((v) => v + 1)}>Retry</button>
        </p>
      )}
      {data && (
        <>
          <p className={s.note}>
            {data.counts.total} open {central ? 'inquiries' : 'WhatsApp leads'} · {data.counts.assigned}{" "}
            assigned · {data.counts.unassigned} unassigned
            {view === "unassigned" && data.counts.clarifications > 0 &&
              ` · ${data.counts.clarifications} awaiting clarification`}
          </p>
          {data.rows.length ? (
            <div className={s.scroll}>
              <table>
                <thead>
                  <tr>
                    {[
                      "Lead",
                      "Agency owner",
                      "Staff owner",
                      "Status",
                      ...(view === "history" ? ["Time · Dhaka"] : []),
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row, index) => (
                    <tr key={index}>
                      <td>{row.lead}</td>
                      <td>{agencies.find(a => a.id === row.agency)?.name || companyLabels[row.agency] || row.agency || "—"}</td>
                      <td>{row.staff || "—"}</td>
                      <td>{row.state.replaceAll("_", " ")}{row.owner_needs_followup && " · manager follow-up"}</td>
                      {view === "history" && (
                        <td>
                          {new Date(row.occurred).toLocaleString("en-GB", {
                            timeZone: "Asia/Dhaka",
                          })}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={panel.empty}>No records for this view.</p>
          )}
          <div className={s.tabs}>
            {cursor && <button onClick={() => setCursor(null)}>Latest</button>}
            {data.next && (
              <button onClick={() => setCursor(data.next)}>
                Older records
              </button>
            )}
            <button onClick={() => setRevision((v) => v + 1)}>Refresh</button>
          </div>
        </>
      )}
    </section>
  );
}
