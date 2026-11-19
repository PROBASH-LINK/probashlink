const refs: Record<string, string> = {
  alislah: "qxuxaymcsrjpzjserwzd",
  srp: "ubeopzisaiymwguqchvm",
  thawabet: "yuiwevtkskpnadgxshoz",
  mahmuda: "pkvklrqjievifymscozs",
  ayman: "xwrkcgiqbeksczvwqgux",
};

export function routingTarget(agency: string, env: (name:string)=>string|undefined) {
  if (!Object.hasOwn(refs,agency)) throw Error("UNKNOWN_DESTINATION");
  const keys = Object.keys(refs).map(id=>env("LEAD_ROUTING_"+id.toUpperCase()+"_WORKER_KEY"));
  if (keys.some(key=>!key || /\s/.test(key)) || new Set(keys).size!==keys.length)
    throw Error("DESTINATION_NOT_CONFIGURED");
  return {ref:refs[agency],key:env("LEAD_ROUTING_"+agency.toUpperCase()+"_WORKER_KEY")!};
}
