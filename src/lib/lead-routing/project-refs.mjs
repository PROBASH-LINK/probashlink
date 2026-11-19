// Same project identity is used for the background worker and the authorized inbox broker.
export const projectRefs = Object.freeze({
  alislah: "qxuxaymcsrjpzjserwzd",
  srp: "ubeopzisaiymwguqchvm",
  thawabet: "yuiwevtkskpnadgxshoz",
  mahmuda: "pkvklrqjievifymscozs",
  ayman: "xwrkcgiqbeksczvwqgux",
});
export function workerCredentials(env) {
  const keys = new Map();
  for (const agency of Object.keys(projectRefs)) {
    const value = env["LEAD_ROUTING_" + agency.toUpperCase() + "_WORKER_KEY"];
    if (
      typeof value !== "string" ||
      !value.trim() ||
      value !== value.trim() ||
      /\s/.test(value)
    )
      throw Error("WORKER_CONFIGURATION_INCOMPLETE");
    keys.set(agency, value);
  }
  if (new Set(keys.values()).size !== keys.size)
    throw Error("WORKER_CREDENTIAL_OVERLAP");
  return keys;
}

export function serviceHeaders(key) {
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
  return headers;
}
