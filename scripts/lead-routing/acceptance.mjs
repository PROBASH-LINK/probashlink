import { createHmac, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import {
  openAuthority,
  operate,
  snapshot,
} from "../../src/lib/lead-routing/store.mjs";
import {
  account,
  ingestLocalEnvelope,
} from "../../src/lib/lead-routing/intake.mjs";

const secret = randomBytes(32).toString("hex");
export const binding = {
  channel: "whatsapp",
  account_id: account,
  enabled: true,
  verified_at: "fixture",
  webhook_verified_at: "fixture",
};
export function envelope(id, peer) {
  const raw = Buffer.from(
    JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          id: "1388377416316756",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: { phone_number_id: account },
                messages: [
                  {
                    id: "wamid.fixture-" + id,
                    from: peer,
                    type: "text",
                    text: { body: "Local acceptance message " + id },
                    timestamp: String(Math.floor(Date.now() / 1000)),
                  },
                ],
              },
            },
          ],
        },
      ],
    }),
  );
  return {
    raw,
    signature:
      "sha256=" + createHmac("sha256", secret).update(raw).digest("hex"),
  };
}
export function deliver(db, id, peer, invalid = false) {
  const { raw, signature } = envelope(id, peer);
  return ingestLocalEnvelope(
    db,
    raw,
    invalid ? null : signature,
    binding,
    secret,
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const db = openAuthority(undefined, true);
  try {
    for (const agency of ["mahmuda", "ayman"])
      operate(db, "Master", { type: "agency", agency, on: false });
    for (let i = 1; i <= 4; i++) await deliver(db, i, "1555000000" + i);
    operate(db, "Master", { type: "reconcile" });
    console.table(
      snapshot(db, "Master")
        .leads.map(({ id, agency, owner }) => ({ id, agency, owner }))
        .reverse(),
    );
  } finally {
    db.close();
  }
}
