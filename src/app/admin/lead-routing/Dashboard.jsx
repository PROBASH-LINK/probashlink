"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { companyLabels } from "@/lib/companies/catalog";
import panel from "@/components/master-dashboard/master-control-center.module.css";
import s from "./routing.module.css";

function Table({ headings, rows, empty }) {
  if (!rows.length) return <p className={panel.empty}>{empty}</p>;
  return (
    <div className={s.scroll}>
      <table>
        <thead>
          <tr>
            {headings.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const name = (id) => companyLabels[id] || "—";
const time = (n) =>
  new Date(n).toLocaleTimeString("en-GB", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function Dashboard({
  embedded = false,
  fixtures = false,
  scope = "all",
}) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [view, setView] = useState("Assignments");
  const [selected, setSelected] = useState("");
  const request = useCallback(
    async (action) => {
      const headers =
        embedded && !fixtures
          ? { "x-routing-context": "master-dashboard" }
          : {
              ...(embedded ? { "x-routing-context": "master-dashboard" } : {}),
              "x-routing-session":
                sessionStorage.getItem("routing-owner-session") || "",
            };
      const response = await fetch(
        "/admin/lead-routing/api" + (fixtures ? "?fixtures=1" : ""),
        {
          method: action ? "POST" : "GET",
          cache: "no-store",
          credentials: fixtures ? "omit" : "same-origin",
          headers: { ...headers, "Content-Type": "application/json" },
          body: action ? JSON.stringify(action) : undefined,
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw Error(result.error || "Routing authority unavailable");
      return result;
    },
    [embedded, fixtures],
  );
  const [reload, setReload] = useState(0);
  const revision = useRef(0);
  const draftReply = useRef(null);
  useEffect(() => {
    if (fixtures && location.hash) {
      sessionStorage.setItem("routing-owner-session", location.hash.slice(1));
      history.replaceState(null, "", location.pathname + location.search);
    }
    let active = true;
    async function refresh() {
      const ticket = ++revision.current;
      try {
        const result = await request();
        if (active && ticket === revision.current) {
          setData(result);
          setError("");
        }
      } catch (e) {
        if (active && ticket === revision.current) {
          setError(e.message);
          setData(null);
        }
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [fixtures, request, reload]);
  async function act(action) {
    ++revision.current;
    try {
      const result = await request(action);
      ++revision.current;
      setData(result);
      setError("");
      return true;
    } catch (e) {
      ++revision.current;
      setData(null);
      setError(e.message);
      return false;
    }
  }
  async function inbox(id) {
    const w = window.open("about:blank", "_blank");
    if (!w) return setError("Allow the local inbox tab to open.");
    w.opener = null;
    try {
      const { token } = await request({ type: "session", staff: id });
      w.location = "/admin/lead-routing/inbox#" + token;
    } catch (e) {
      w.close();
      setError(e.message);
    }
  }
  const allAgencies = scope === "all";
  const leads = (data?.leads || []).filter(
      (l) => allAgencies || l.agency === scope,
    ),
    unassigned = leads.filter((l) => !l.owner);
  const lead = leads.find((l) => l.id === selected);
  const tabs = embedded
    ? [
        "Assignments",
        ...(allAgencies ? ["Unassigned"] : []),
        "Agencies & staff",
        "History",
        ...(allAgencies ? ["Processing"] : []),
      ]
    : ["Assignments"];
  return (
    <section className={panel.panel} aria-label="WhatsApp lead routing">
      <div className={panel.panelHeading}>
        <div>
          <h2>
            {embedded ? "WhatsApp lead routing" : "Assigned WhatsApp inbox"}
          </h2>
          <p>
            +880 1321-586501 ·{" "}
            {fixtures
              ? "Isolated acceptance fixtures"
              : "Local routing authority"}
            {data && !embedded && " · " + data.actor}
          </p>
        </div>
      </div>
      {!data && !error && (
        <p role="status" className={s.note}>
          Loading assignments…
        </p>
      )}
      {error && (
        <p className={s.note} role="alert">
          {error}{" "}
          <button
            onClick={() => {
              setError("");
              setReload((value) => value + 1);
            }}
          >
            Retry
          </button>
        </p>
      )}
      {data && (
        <>
          <div className={s.tabs} aria-label="Routing views">
            {tabs.map((tab) => (
              <button
                key={tab}
                aria-pressed={view === tab}
                onClick={() => {
                  setView(tab);
                  setSelected("");
                }}
              >
                {tab}
              </button>
            ))}
          </div>
          {["Assignments", "Unassigned"].includes(view) && (
            <>
              <p className={s.note}>
                {leads.length} new WhatsApp leads ·{" "}
                {leads.length - unassigned.length} assigned ·{" "}
                {unassigned.length} unassigned
              </p>
              <Table
                headings={["Lead", "Agency owner", "Staff owner", "Status"]}
                rows={(view === "Unassigned" ? unassigned : leads).map((l) => [
                  <button key={l.id} onClick={() => setSelected(l.id)}>
                    {l.id}
                  </button>,
                  name(l.agency),
                  l.owner || "—",
                  l.owner
                    ? l.syncPending
                      ? "Assigned · delivery pending"
                      : "Assigned"
                    : "Unassigned",
                ])}
                empty={
                  view === "Unassigned"
                    ? "No leads awaiting assignment."
                    : "No WhatsApp leads in this local authority."
                }
              />
              {lead && (
                <div className={s.detail}>
                  <h3>
                    {lead.id} · {name(lead.agency)} ·{" "}
                    {lead.owner || "Unassigned"}
                  </h3>
                  {lead.reason && <p>{lead.reason}</p>}
                  {lead.messages.map((m, i) => (
                    <p key={i}>
                      <b>{m.from}</b> · {m.text}
                    </p>
                  ))}
                  {embedded &&
                    (fixtures || !lead.owner) &&
                    (lead.owner ? (
                      <button onClick={() => inbox(lead.owner)}>
                        Open assigned inbox
                      </button>
                    ) : (
                      <button
                        onClick={() => act({ type: "retry", lead: lead.id })}
                      >
                        Retry assignment
                      </button>
                    ))}
                  {!embedded && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const text = new FormData(form).get("text");
                        if (
                          draftReply.current?.lead !== lead.id ||
                          draftReply.current.text !== text
                        ) {
                          draftReply.current = {
                            lead: lead.id,
                            text,
                            requestId: crypto.randomUUID(),
                          };
                        }
                        if (
                          await act({
                            type: "reply",
                            lead: lead.id,
                            version: lead.version,
                            requestId: draftReply.current.requestId,
                            text,
                          })
                        ) {
                          draftReply.current = null;
                          form.reset();
                        }
                      }}
                    >
                      <label>
                        Local reply{" "}
                        <input name="text" required maxLength={500} />
                      </label>{" "}
                      <button>Save reply locally</button>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
          {view === "Agencies & staff" && (
            <Table
              headings={[
                "Agency",
                "Receiving",
                "Connection",
                "Staff · ADS / Duty",
              ]}
              rows={data.teams
                .filter((t) => allAgencies || t.id === scope)
                .map((t) => [
                  name(t.id),
                  t.receiving ? "ON" : "OFF",
                  t.connected && t.authorized ? "Ready" : "Unverified",
                  t.staff
                    .map(
                      (p) =>
                        p.id +
                        " · " +
                        (p.ads ? "ON" : "OFF") +
                        " / " +
                        (p.onDuty ? "On duty" : "Off duty"),
                    )
                    .join(", ") || "No verified staff",
                ])}
              empty="No eligible agencies."
            />
          )}
          {view === "History" && (
            <Table
              headings={[
                "Lead",
                "Agency / staff",
                "Method",
                "Outcome",
                "Dhaka",
              ]}
              rows={data.activity
                .filter((e) => allAgencies || e.agency === scope)
                .map((e) => [
                  e.lead,
                  name(e.agency) + " / " + (e.owner || "—"),
                  e.method,
                  e.detail || e.status,
                  time(e.at),
                ])}
              empty="No routing decisions."
            />
          )}
          {view === "Processing" && (
            <>
              <p className={s.note}>
                {data.pendingSync} pending agency updates
              </p>
              <Table
                headings={["Item", "Processing issue"]}
                rows={[
                  ...data.errors.map((e) => ["WhatsApp intake", e.code]),
                  ...unassigned.map((l) => [l.id, l.reason]),
                ]}
                empty="No recorded local processing errors."
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
