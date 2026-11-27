"use client";

import Portal from "./partners/Portal";
import styles from "./partners/partners.module.css";
import board from "./partners/command-board.module.css";

export default function MedicalPartnerWorkspace({
  area,
  lang,
}: {
  area: "partners" | "assignment";
  lang: "en" | "bn";
}) {
  return (
    <div className={styles.shell + " " + board.embedded}>
      <Portal
        key={area}
        view="manager"
        title=""
        embeddedLanguage={lang}
        panel={area === "assignment" ? "assignments" : undefined}
      />
    </div>
  );
}
