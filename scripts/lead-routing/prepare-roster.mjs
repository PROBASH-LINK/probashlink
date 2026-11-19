// Offline provisioning port. Caller must be a trusted operator with a separately approved
// checksum of a complete reviewed bundle. This CLI opens no database and prints totals only.
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {projectRefs} from "../../src/lib/lead-routing/project-refs.mjs";

const bool=(v)=>typeof v==="boolean";
const uuid=(v)=>typeof v==="string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
const position=(v)=>Number.isSafeInteger(v)&&v>=0&&v<=2147483647;
const digest=raw=>createHash("sha256").update(raw).digest("hex");
const check=(valid,code)=>{if(!valid)throw Error(code);};
function fresh(proof,now){
  return proof && /^[a-f0-9]{64}$/.test(proof.evidenceSha256||"") &&
    Date.parse(proof.checkedAt)<=now && now<Date.parse(proof.validUntil);
}
// Optional policy changes require a fresh, reviewed declaration tied to this exact
// identity. An older bundle without this field preserves already installed limits.
function allocationPolicy(s, now) {
  const policy = s.allocationPolicy;
  if (policy === undefined) return null;
  check(policy && fresh(policy, now) && policy.company === s.company && policy.subject === s.subject &&
    (policy.maxOpenInquiries === null || position(policy.maxOpenInquiries)), "ALLOCATION_POLICY_UNVERIFIED");
  let workingWindow = null;
  let insideWindow = true;
  if (policy.workingWindow !== null) {
    const {from, until} = policy.workingWindow ?? {};
    const zoned = value => typeof value === "string" && /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
    check(zoned(from) && zoned(until) && Date.parse(from) < Date.parse(until), "INVALID_WORKING_WINDOW");
    insideWindow = Date.parse(from) <= now && now < Date.parse(until);
    workingWindow = `[${new Date(from).toISOString()},${new Date(until).toISOString()})`;
  }
  return {maxOpenInquiries:policy.maxOpenInquiries, workingWindow, insideWindow, validUntil:policy.validUntil};
}
export function verifyRoster(raw,approvedDigest,now=Date.now()){
  check(digest(raw)===approvedDigest && /^[a-f0-9]{64}$/.test(approvedDigest),"UNAPPROVED_ROSTER_DIGEST");
  const input=JSON.parse(raw);
  check(input.complete===true && input.schema===1 && fresh(input.proof,now),"INCOMPLETE_OR_EXPIRED_SNAPSHOT");
  const list=input.agencies;
  check(Array.isArray(list) && list.length===Object.keys(projectRefs).length &&
    new Set(list.map(a=>a.company)).size===list.length && new Set(list.map(a=>a.position)).size===list.length,"FIVE_AGENCY_REGISTRY_REQUIRED");
  const result=[];
  for(const a of list){
    check(Object.hasOwn(projectRefs,a.company) && a.projectRef===projectRefs[a.company] && position(a.position) &&
      bool(a.receiving) && bool(a.approved) && fresh(a.registryProof,now),"REGISTRY_BINDING_UNVERIFIED");
    check(Array.isArray(a.staff) && new Set(a.staff.map(s=>s.id)).size===a.staff.length &&
      new Set(a.staff.map(s=>s.subject)).size===a.staff.length && new Set(a.staff.map(s=>s.position)).size===a.staff.length,"AMBIGUOUS_ROSTER");
    const connected=fresh(a.connection,now) && a.connection?.projectRef===a.projectRef && a.connection?.verified===true;
    const staff=a.staff.map(s=>{
      check(typeof s.id==="string" && /^[1-9]\d{0,17}$/.test(s.id) && uuid(s.subject) && position(s.position) &&
        s.company===a.company && s.destinationSubject===s.subject,"AMBIGUOUS_STAFF_CROSSWALK");
      const policy = allocationPolicy(s, now);
      const membership=fresh(s.membership,now) && s.membership?.verified===true && s.role==="Staff" && s.active===true &&
        s.leadPermission===true && s.suspended===false && s.deleted===false && s.transferred===false;
      const destMember=fresh(s.destinationMembership,now) && s.destinationMembership?.verified===true &&
        s.destinationMembership?.projectRef===a.projectRef;
      const member=Boolean(membership && destMember);
      const ads=member && s.on_ad===true && s.readiness?.effective_ads_enabled===true &&
        s.readiness?.identity_verified===true && s.readiness?.access_verified===true && s.readiness?.assignment_ready===true;
      const onDuty=fresh(s.duty,now) && s.duty?.onDuty===true && s.duty?.subject===s.subject && s.duty?.company===a.company &&
        typeof s.duty?.authority==="string" && s.duty.authority.trim().length>0;
      const earliest=(...proofs)=>new Date(Math.min(...proofs.map(p=>Date.parse(p.validUntil)))).toISOString();
      return {id:s.id,subject:s.subject,position:s.position,member,ads,policy,
        membershipUntil:member?earliest(input.proof,s.membership,s.destinationMembership):null,
        dutyUntil:onDuty?earliest(input.proof,s.duty,...(policy ? [policy] : [])):null,onLeave:s.onLeave!==false,available:s.available===true,
        eligible:Boolean(connected && a.approved && a.receiving && member && ads && onDuty && s.onLeave===false && s.available===true &&
          (!policy || (policy.insideWindow && policy.maxOpenInquiries !== 0)))};
    });
    result.push({company:a.company,projectRef:a.projectRef,position:a.position,approved:a.approved,receiving:a.receiving,
      connectedUntil:connected?new Date(Math.min(...[a.connection,input.proof,a.registryProof].map(p=>Date.parse(p.validUntil)))).toISOString():null,staff});
  }
  return result;
}
// Apply only to explicitly supplied databases, after digest review. First close access centrally.
// Destination grants must commit before the corresponding central authorization can reopen.
// The caller serializes provisioning runs. Refuse to change an established staff identity or order.
const running=new WeakSet();
export async function applyReviewedRoster(central,destinationFor,raw,approvedDigest){
  const plan=verifyRoster(raw,approvedDigest);
  // Requires a dedicated session, e.g. a single local PGlite connection. A pooled
  // connection may release a session-level lock on the wrong PostgreSQL backend.
  check(!running.has(central),"PROVISIONING_IN_PROGRESS");
  running.add(central);
  let locked=false;
  try {
    const result=await central.query("select pg_try_advisory_lock(71064304) as acquired");
    locked=result.rows[0].acquired;
    check(locked,"PROVISIONING_IN_PROGRESS");
    // Commit the fence BEFORE any destination write. A later timeout leaves all five
    // channels closed while incumbents retain their assigned ownership for recovery.
    await central.transaction(async tx=>{
      await tx.query("update lead_routing.agency set approved=false,receiving=false,connection_verified_until=null where id=any($1::text[])", [Object.keys(projectRefs)]);
    });
    await central.transaction(async tx=>{
    for(const a of plan){
      const target=destinationFor(a.company);
      check(target.ref===a.projectRef,"INVALID_DESTINATION");
      const bound=(await target.database.query("select agency,project_ref from lead_inbox.installation")).rows;
      check(bound.length===1 && bound[0].agency===a.company && bound[0].project_ref===a.projectRef,"DESTINATION_BINDING_UNVERIFIED");
      await tx.query(`insert into lead_routing.agency(id,position,approved,receiving,connection_verified_until)
        values($1,$2,$3,$4,$5) on conflict(id) do update set approved=excluded.approved,
        receiving=excluded.receiving,connection_verified_until=excluded.connection_verified_until`,
        [a.company,a.position,a.approved,a.receiving,a.connectedUntil]);
      const registry=await tx.query("select position from lead_routing.agency where id=$1",[a.company]);
      check(registry.rows[0].position===a.position,"REVIEW_AGENCY_ORDER_CHANGE");
      await tx.query("update lead_routing.staff set active=false,lead_permission=false,available=false,effective_ads=false,duty_until=null where agency=$1",[a.company]);
      await target.database.transaction(async dx=>{
        await dx.query("update lead_inbox.staff set enabled=false where agency=$1",[a.company]);
        for(const s of a.staff){
          const prior=await dx.query("select central_subject from lead_inbox.staff where agency=$1 and id=$2",[a.company,s.id]);
          check(!prior.rows.length||prior.rows[0].central_subject===s.subject,"DESTINATION_STAFF_IDENTITY_CONFLICT");
          await dx.query(`insert into lead_inbox.staff(agency,id,central_subject,access_until,enabled)
            values($1,$2,$3,coalesce($4::timestamptz,now()),$5) on conflict(agency,id) do update
            set access_until=excluded.access_until,enabled=excluded.enabled`,[a.company,s.id,s.subject,s.membershipUntil,s.member]);
          const existing=await tx.query("select position,auth_user_id from lead_routing.staff where agency=$1 and id=$2",[a.company,s.id]);
          check(!existing.rows.length||existing.rows[0].position===s.position && existing.rows[0].auth_user_id===s.subject,"CENTRAL_STAFF_IDENTITY_OR_ORDER_CONFLICT");
          await tx.query(`insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,
            effective_ads,available,duty_until,staff_role,active,lead_permission,suspended,on_leave)
            values($1,$2,$3,$4,$5,$6,$7,$8,'Staff',$9,$9,not $9,$10) on conflict(agency,id) do update
            set membership_verified_until=excluded.membership_verified_until,effective_ads=excluded.effective_ads,
            available=excluded.available,duty_until=excluded.duty_until,staff_role=excluded.staff_role,
            active=excluded.active,lead_permission=excluded.lead_permission,suspended=excluded.suspended,on_leave=excluded.on_leave`,
            [a.company,s.id,s.position,s.subject,s.membershipUntil,s.ads,s.available,s.dutyUntil,s.member,s.onLeave]);
          if (s.policy) {
            await tx.query(`update lead_routing.staff set max_open_inquiries=$3,working_window=$4::tstzrange,allocation_policy_until=$5
              where agency=$1 and id=$2`, [a.company,s.id,s.policy.maxOpenInquiries,s.policy.workingWindow,s.policy.validUntil]);
          }
        }
      });
    }
    });
  }finally{
    try {if(locked)await central.query("select pg_advisory_unlock(71064304)");}
    finally{running.delete(central);}
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length!==4)throw Error("Supply a reviewed bundle path and its independently approved SHA-256");
  const plan=verifyRoster(await readFile(process.argv[2]),process.argv[3]);
  console.log(JSON.stringify(plan.map(a=>({agency:a.company,staff:a.staff.length,eligible:a.staff.filter(s=>s.eligible).length}))));
}
