"use client";

import { useState } from "react";
import { Building2, MapPin, ShieldCheck, Clock3, Search } from "lucide-react";
import {
  partnerEffectiveState,
  type PartnerProfile,
} from "@/lib/medical/partner-registry";
import { summarizePartnerCoverage } from "@/lib/medical/partner-coverage";
import { ProfileStatus } from "./PartnerStatus";
import { capabilityNames, stateNames } from "./partner-api";
import { districtName } from "./assignment-labels";
import { Review } from "./Manager";
import type { Update } from "./Dashboard";
import s from "./command-board.module.css";

export default function PartnerDirectory({
  profiles,
  now,
  busy,
  update,
  lang,
}: {
  profiles: PartnerProfile[];
  now: number;
  busy: boolean;
  update: Update;
  lang: "en" | "bn";
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [district, setDistrict] = useState("");
  const [pick, setPick] = useState("");
  const t = (en: string, bn: string) => (lang === "bn" ? bn : en);
  const n = (value: number) =>
    value.toLocaleString(lang === "bn" ? "bn-BD" : "en");
  const location = (name: string) =>
    lang === "bn" ? districtName(name) : name;
  const visible = profiles.filter(
    (p) =>
      (!status || partnerEffectiveState(p, now) === status) &&
      (!district || district === p.district) &&
      [
        p.institutionName,
        p.id,
        p.district,
        p.upazila,
        p.localArea,
        districtName(p.district),
      ].some((v) =>
        v.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
      ),
  );
  const selected = visible.find((p) => p.id === pick) ?? visible[0];
  const coverage = summarizePartnerCoverage(profiles, now);
  const units = [
    [Building2, t("Institutions", "প্রতিষ্ঠান"), profiles.length, "blue"],
    [
      ShieldCheck,
      t("Active partners", "সক্রিয় পার্টনার"),
      profiles.filter((p) => partnerEffectiveState(p, now) === "active").length,
      "green",
    ],
    [
      Clock3,
      t("Awaiting review", "পর্যালোচনাধীন"),
      profiles.filter((p) =>
        ["submitted", "under_review"].includes(partnerEffectiveState(p, now)),
      ).length,
      "amber",
    ],
    [
      MapPin,
      t("Districts with eligible partners", "যোগ্য পার্টনার আছে এমন জেলা"),
      coverage.filter((r) => r.availablePartners > 0).length,
      "violet",
    ],
  ] as const;
  return (
    <>
      <dl className={s.metrics}>
        {units.map(([Icon, label, value, tone]) => (
          <div key={label} data-tone={tone}>
            <Icon aria-hidden="true" />
            <dt>{label}</dt>
            <dd>{n(value)}</dd>
          </div>
        ))}
      </dl>
      <div className={s.grid}>
        <section className={s.panel}>
          <h3>
            <Building2 aria-hidden="true" />
            {t("Partner directory", "পার্টনার তালিকা")}
          </h3>
          <div className={s.filters}>
            <label>
              <span>{t("Search institutions", "প্রতিষ্ঠান খুঁজুন")}</span>
              <span className={s.search}>
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t(
                    "Name, location or reference",
                    "নাম, এলাকা বা রেফারেন্স",
                  )}
                />
              </span>
            </label>
            <label>
              {t("Status", "অবস্থা")}
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">{t("All statuses", "সব অবস্থা")}</option>
                {Object.entries(stateNames).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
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
                {[...new Set(profiles.map((p) => p.district))]
                  .sort()
                  .map((name) => (
                    <option value={name} key={name}>
                      {location(name)}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <div className={s.tableRegion}>
            <table>
              <thead>
                <tr>
                  <th>{t("Institution", "প্রতিষ্ঠান")}</th>
                  <th>{t("District", "জেলা")}</th>
                  <th>{t("Status", "অবস্থা")}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.id} data-selected={p.id === selected?.id}>
                    <td>
                      <button
                        aria-pressed={p.id === selected?.id}
                        onClick={() => setPick(p.id)}
                      >
                        {p.institutionName}
                      </button>
                    </td>
                    <td>{location(p.district)}</td>
                    <td>
                      <ProfileStatus state={partnerEffectiveState(p, now)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!visible.length && (
            <p role="status">
              {t(
                "No institutions match this selection.",
                "এই বাছাইয়ে কোনো প্রতিষ্ঠান পাওয়া যায়নি।",
              )}
            </p>
          )}
        </section>
        <section className={s.panel} aria-live="polite">
          <h3>
            <ShieldCheck aria-hidden="true" />
            {t("Partner details", "পার্টনারের বিবরণ")}
          </h3>
          {selected ? (
            <>
              <h4>{selected.institutionName}</h4>
              <ProfileStatus state={partnerEffectiveState(selected, now)} />
              <dl className={s.facts}>
                <div>
                  <dt>{t("Location", "অবস্থান")}</dt>
                  <dd>
                    {[
                      location(selected.district),
                      selected.upazila,
                      selected.localArea,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </dd>
                </div>
                <div>
                  <dt>{t("Authorized services", "অনুমোদিত সেবা")}</dt>
                  <dd>
                    {selected.capabilities
                      .map((c) => capabilityNames[c])
                      .join(", ") || "—"}
                  </dd>
                </div>
                <div>
                  <dt>{t("Declared coverage", "ঘোষিত কভারেজ")}</dt>
                  <dd>{selected.coverageDistricts.map(location).join(", ")}</dd>
                </div>
                <div>
                  <dt>{t("Reported availability", "ঘোষিত প্রাপ্যতা")}</dt>
                  <dd>
                    {selected.availability.available
                      ? t("Available", "প্রস্তুত")
                      : t("Unavailable", "অনুপলব্ধ")}
                  </dd>
                </div>
                <div>
                  <dt>{t("Declared capacity", "ঘোষিত সক্ষমতা")}</dt>
                  <dd>{n(selected.availability.capacity)}</dd>
                </div>
                <div>
                  <dt>{t("Assigned order references", "বরাদ্দকৃত অর্ডার")}</dt>
                  <dd>
                    {selected.tasks.map((task) => task.orderId).join(", ") ||
                      t("No recorded tasks", "কোনো কাজ নথিভুক্ত নেই")}
                  </dd>
                </div>
              </dl>
              <details className={s.review}>
                <summary>
                  {t(
                    "Verification, decisions and history",
                    "যাচাই, সিদ্ধান্ত ও ইতিহাস",
                  )}
                </summary>
                <Review
                  key={selected.id + "/" + selected.revision}
                  profile={selected}
                  {...{ now, busy, update }}
                />
              </details>
            </>
          ) : (
            <p>{t("No partner selected.", "কোনো পার্টনার নির্বাচিত নেই।")}</p>
          )}
        </section>
      </div>
    </>
  );
}
