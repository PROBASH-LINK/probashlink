"use client";

import { useState } from "react";
import {
  ClipboardList,
  Clock3,
  Handshake,
  ShieldAlert,
  Workflow,
  MapPinned,
  SlidersHorizontal,
  Building2,
  FileText,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import type { ManagerAssignment } from "@/lib/medical/assignment-types";
import type { PartnerProfile } from "@/lib/medical/partner-registry";
import {
  assignmentLabel,
  districtLabel,
  serviceLabel,
} from "./assignment-labels";
import { CandidateEvidence, OrderRow } from "./AssignmentCenter";
import type { Update } from "./Dashboard";
import core from "./partners.module.css";
import s from "./command-board.module.css";

type Props = {
  onRefresh: () => void;
  rows: ManagerAssignment[];
  profiles: PartnerProfile[];
  busy: boolean;
  update: Update;
  lang: "en" | "bn";
};

export default function AssignmentBoard({
  onRefresh,
  rows,
  profiles,
  busy,
  update,
  lang,
}: Props) {
  const [state, setState] = useState("");
  const [district, setDistrict] = useState("");
  const [query, setQuery] = useState("");
  const [pick, setPick] = useState("");
  const t = (en: string, bn: string) => (lang === "bn" ? bn : en);
  const n = (value: number) =>
    value.toLocaleString(lang === "bn" ? "bn-BD" : "en-GB");
  const names = new Map(
    profiles.flatMap((p) =>
      p.partnerId ? [[p.partnerId, p.institutionName] as const] : [],
    ),
  );
  const districts = [...new Set(rows.map((row) => row.district))].sort();
  const states = [...new Set(rows.map((row) => row.state))].sort();
  const filtered = rows.filter(
    (row) =>
      (!state || row.state === state) &&
      (!district || row.district === district) &&
      row.orderId.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const selected = filtered.find((row) => row.orderId === pick) ?? filtered[0];
  const cards = [
    [ClipboardList, t("Order queue", "অর্ডারের সারি"), rows.length, "blue"],
    [
      Clock3,
      t("Awaiting confirmation", "নিশ্চিতকরণের অপেক্ষায়"),
      rows.filter((r) =>
        ["partner_offered", "awaiting_confirmation"].includes(r.state),
      ).length,
      "amber",
    ],
    [
      Handshake,
      t("Confirmed or in progress", "নিশ্চিত ও চলমান"),
      rows.filter((r) => ["confirmed", "in_progress"].includes(r.state)).length,
      "green",
    ],
    [
      ShieldAlert,
      t("Manager review", "ম্যানেজারের পর্যালোচনায়"),
      rows.filter((r) => r.state === "manager_review_required").length,
      "violet",
    ],
  ] as const;
  return (
    <>
      <dl className={s.metrics}>
        {cards.map(([Icon, label, value, tone]) => (
          <div key={label} data-tone={tone}>
            <dt>
              <Icon aria-hidden="true" />
              {label}
            </dt>
            <dd>{n(value)}</dd>
          </div>
        ))}
      </dl>
      <div className={s.grid + " " + s.assignment}>
        <section className={s.panel}>
          <div className={s.panelTitle}>
            <h3>
              <ClipboardList aria-hidden="true" />
              {t("Assignment queue", "বরাদ্দের সারি")}
            </h3>
            <button
              type="button"
              onClick={onRefresh}
              disabled={busy}
              aria-label={t("Refresh assignments", "সর্বশেষ বরাদ্দ দেখুন")}
            >
              <RefreshCw size={18} aria-hidden="true" />
            </button>
          </div>
          <button
            className={core.primary}
            disabled={busy}
            onClick={() =>
              update(
                { action: "run" },
                t(
                  "Sample orders, offers and deadlines have been checked.",
                  "নমুনা অর্ডার, প্রস্তাব ও সময়সীমা পরীক্ষা করা হয়েছে।",
                ),
              )
            }
          >
            {t("Check orders and deadlines", "বরাদ্দ ও সময়সীমা পরীক্ষা করুন")}
          </button>

          {filtered.length ? (
            <ul className={s.queue}>
              {filtered.map((row) => (
                <li key={row.orderId}>
                  <button
                    aria-pressed={row.orderId === selected?.orderId}
                    onClick={() => setPick(row.orderId)}
                  >
                    <FileText className={s.queueIcon} aria-hidden="true" />
                    <bdi>{row.orderId}</bdi>
                    <ChevronRight
                      className={s.queueArrow}
                      size={16}
                      aria-hidden="true"
                    />
                    <small>
                      {districtLabel(row.district, lang)} ·{" "}
                      {assignmentLabel(row.state, lang)}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status">
              {t("No orders in this selection.", "এই বাছাইয়ে কোনো অর্ডার নেই।")}
            </p>
          )}
        </section>
        <section className={s.panel}>
          <h3>
            <MapPinned aria-hidden="true" />
            {t("Eligible partner comparison", "অনুসন্ধান ও যোগ্য পার্টনার")}
          </h3>
          {selected ? (
            <CandidateEvidence row={selected} names={names} />
          ) : (
            <p>
              {t(
                "Select an order to compare eligible partners.",
                "যোগ্য পার্টনার তুলনা করতে অর্ডার বাছুন।",
              )}
            </p>
          )}
        </section>
        <aside className={s.inspector}>
          <section className={s.panel}>
            <h3>
              <SlidersHorizontal aria-hidden="true" />
              {t("Queue filters", "সারি বাছাই")}
            </h3>
            <details className={s.review} open>
              <summary>{t("Filter orders", "অর্ডার বাছাই করুন")}</summary>
              <div className={s.filters}>
                <label>
                  {t("Order reference", "অর্ডার রেফারেন্স")}
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <label>
                  {t("State", "অবস্থা")}
                  <select
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                  >
                    <option value="">{t("All states", "সব অবস্থা")}</option>
                    {states.map((id) => (
                      <option value={id} key={id}>
                        {assignmentLabel(id, lang)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("District", "জেলা")}
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                  >
                    <option value="">{t("All districts", "সব জেলা")}</option>
                    {districts.map((name) => (
                      <option value={name} key={name}>
                        {districtLabel(name, lang)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </details>
          </section>
          <section className={s.panel}>
            <h3>
              <Building2 aria-hidden="true" />
              {t("Capacity at matching", "বরাদ্দের সময় ধারণক্ষমতা")}
            </h3>
            {selected?.candidates.length ? (
              <ul className={s.capacity}>
                {selected.candidates.map((c) => (
                  <li key={c.partnerId}>
                    <span>{names.get(c.partnerId) ?? c.partnerId}</span>
                    <strong>
                      {n(c.availableSlots)} {t("free", "খালি")}
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                {t(
                  "No recorded candidate capacity.",
                  "প্রার্থীর সক্ষমতা নথিভুক্ত নেই।",
                )}
              </p>
            )}
          </section>
        </aside>
        <section className={s.panel + " " + s.decision}>
          <h3>
            <Workflow aria-hidden="true" />
            {t("Selected assignment", "নির্বাচিত বরাদ্দ")}
          </h3>
          {selected ? (
            <>
              <p>
                <strong>{serviceLabel(selected.service, lang)}</strong> ·{" "}
                {districtLabel(selected.district, lang)}
              </p>
              <OrderRow
                key={selected.orderId}
                row={selected}
                names={names}
                busy={busy}
                update={update}
                expanded
                hideCandidates
              />
            </>
          ) : (
            <p>{t("No order selected.", "কোনো অর্ডার নির্বাচিত নেই।")}</p>
          )}
        </section>
      </div>
    </>
  );
}
