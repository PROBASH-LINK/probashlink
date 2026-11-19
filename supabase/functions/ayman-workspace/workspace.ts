import { destinationRuntimeKey, workspaceDestination, workspaceTransport, splitWorkspaceAccess } from '../_shared/agency-gateway.ts';
// Assigned document reads use the user's JWT. The service key is used only after the SQL ownership check.
function operationObjectPath(value: unknown): string {
 if (typeof value !== 'string' || value.length > 1024 || !value.split('/').every(
   part => part.length > 0 && part !== '.' && part !== '..' && /^[A-Za-z0-9._-]+$/.test(part)
 )) throw new Error('DOCUMENT_UNAVAILABLE');
 return value;
}

function signedOperationUrl(origin: string, relative: unknown, expectedPath: string): string {
 if (typeof relative !== 'string') throw new Error('DOCUMENT_UNAVAILABLE');
 const url = new URL(origin + '/storage/v1' + relative);
 if (url.origin !== origin || url.pathname !== '/storage/v1' + expectedPath ||
     url.hash || url.username || url.password || url.searchParams.size !== 1 ||
     !url.searchParams.get('token')) throw new Error('DOCUMENT_UNAVAILABLE');
 return url.href;
}

async function handleOperationsDocument(request:Request,config:{centralUrl:string;centralPublicKey:string;databaseUrl:string;serviceKey:string;destinationPublicKey?:string},transport:typeof fetch=fetch){
 const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization'}});
 if(request.method!=='GET')return reply({error:'METHOD_NOT_ALLOWED'},405);
 const q=new URL(request.url).searchParams,id=q.get('id'),field=q.get('field'),authorization=request.headers.get('authorization')||'';
 if([...q.keys()].some(k=>!['view','id','field'].includes(k)||q.getAll(k).length!==1)||q.get('view')!=='operations-document'||!id||!/^[1-9]\d{0,15}$/.test(id)||!Number.isSafeInteger(Number(id))||!['passport_scan','person_photo'].includes(field||''))return reply({error:'INVALID_DOCUMENT'},400);
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(authorization)||authorization.length>10000)return reply({error:'SIGN_IN_REQUIRED'},401);
 const origin='https://qxuxaymcsrjpzjserwzd.supabase.co',company='ayman',uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
 if(config.centralUrl!==origin||!isAymanDatabase(config.databaseUrl)||!config.centralPublicKey||!config.serviceKey)return reply({error:'SERVICE_UNAVAILABLE'},503);
 try{
  const resolved=await transport(`${origin}/rest/v1/rpc/app_operations_document`,{method:'POST',headers:{apikey:config.centralPublicKey,Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify({p_company:company,p_id:id,p_field:field}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!resolved.ok)return reply({error:'DOCUMENT_ACCESS_DENIED'},resolved.status===401?401:resolved.status===403?403:503);
  const document=await resolved.json(),bucket=`${company}-operations`;
  if(!['srp','mahmuda','ayman'].includes(company)||document?.bucket!==bucket||typeof document.path!=='string'||!new RegExp(`^${uuid}/${uuid}$`).test(document.path))return reply({error:'DOCUMENT_UNAVAILABLE'},503);
  // In split mode both authorization domains must resolve the same assignment.
  if (config.databaseUrl !== origin) {
   const target = await transport(`${config.databaseUrl}/rest/v1/rpc/app_operations_document`, {
    method: 'POST', headers: {apikey: config.destinationPublicKey || '', Authorization: authorization, 'Content-Type': 'application/json'},
    body: JSON.stringify({p_company: company, p_id: id, p_field: field}), redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000)
   });
   if (!target.ok) return reply({error:'DOCUMENT_ACCESS_DENIED'}, target.status === 401 || target.status === 403 ? target.status : 503);
   const targetDocument = await target.json();
   if (targetDocument?.bucket !== bucket || targetDocument.path !== document.path) return reply({error:'DOCUMENT_ACCESS_DENIED'},403);
  }
  const objectPath=`/object/sign/${bucket}/${operationObjectPath(document.path)}`;
  const signed=await transport(`${config.databaseUrl}/storage/v1${objectPath}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:300}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!signed.ok)return reply({error:'DOCUMENT_UNAVAILABLE'},503);
  const result=await signed.json();if(typeof result?.signedURL!=='string')return reply({error:'DOCUMENT_UNAVAILABLE'},503);
  const url=new URL(config.databaseUrl+'/storage/v1'+result.signedURL);
  if(url.origin!==config.databaseUrl||url.pathname!=='/storage/v1'+objectPath||url.username||url.password||url.hash||[...url.searchParams.keys()].some(k=>k!=='token')||url.searchParams.getAll('token').length!==1||!url.searchParams.get('token'))return reply({error:'DOCUMENT_UNAVAILABLE'},503);
  return reply({url:url.href});
 }catch{return reply({error:'DOCUMENT_UNAVAILABLE'},503);}
}

// AYMAN worker prepared from verified current source. Project transport credentials stay server-only.
// Provider activation and credentials come exclusively from AYMAN-scoped database configuration.
const centralOrigin = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const agencyOrigin = 'https://xwrkcgiqbeksczvwqgux.supabase.co';

function isAymanDatabase(url: string) {
  return url === centralOrigin || url === agencyOrigin;
}

function loadAymanConfig(read: (name: string) => string | undefined = name => Deno.env.get(name)) {
  const databaseUrl = read('SUPABASE_URL') || '';
  const centralUrl = read('AYMAN_CENTRAL_AUTH_URL') ?? centralOrigin;
  const centralOnly = databaseUrl === centralOrigin && read('PROBASHLINK_DATABASE_MODE') === 'central';
  const destinationPublicKey = databaseUrl === agencyOrigin || centralOnly ? destinationRuntimeKey(read,'public') : read('SUPABASE_ANON_KEY') || '';
  const centralPublicKey = centralOnly ? destinationPublicKey : read('AYMAN_CENTRAL_PUBLIC_KEY') ??
    (databaseUrl === centralOrigin ? destinationPublicKey : '');
  const serviceKey = databaseUrl === agencyOrigin || centralOnly ? destinationRuntimeKey(read,'secret') : read('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!isAymanDatabase(databaseUrl) || centralUrl !== centralOrigin ||
      !destinationPublicKey || !centralPublicKey || !serviceKey ||
      centralPublicKey === serviceKey || destinationPublicKey === serviceKey ||
      (databaseUrl === agencyOrigin && centralPublicKey === destinationPublicKey)) return null;
  return {centralUrl, centralPublicKey, databaseUrl, serviceKey, destinationPublicKey,
    allowInternalReactions: read('AYMAN_CHAT_INTERNAL_REACTIONS_ENABLED') !== 'false',
    allowWrites: databaseUrl === agencyOrigin ? read('AYMAN_WORKSPACE_WRITES_ENABLED') === 'true' :
      read('AYMAN_WORKSPACE_WRITES_ENABLED') !== 'false'};
}

// deployments/ayman/supabase/functions/ayman-workspace/handler.ts
var headers = { "Content-Type": "application/json", "Cache-Control": "private, no-store" };
async function handleCompanyOverview(request: Request, config: Config, transport = fetch) {
  const reply = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers });
  if (request.method !== "GET") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  const authorization = request.headers.get("authorization") || "";
  if (!/^Bearer [A-Za-z0-9._-]+$/.test(authorization) || authorization.length > 1e4) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
  if (config.centralUrl !== "https://qxuxaymcsrjpzjserwzd.supabase.co" || !isAymanDatabase(config.databaseUrl) || !config.centralPublicKey || !config.serviceKey) return reply({ error: "SERVICE_UNAVAILABLE" }, 503);
  try {
    const centralHeaders = { apikey: config.centralPublicKey, Authorization: authorization };
    const identity = await transport(`${config.centralUrl}/auth/v1/user`, { headers: centralHeaders, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8e3) });
    if (!identity.ok) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
    const user = await identity.json();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(user?.id) || !user.email_confirmed_at) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
    const membership = await transport(`${config.centralUrl}/rest/v1/rpc/app_my_ayman_access`, { method: "POST", headers: { ...centralHeaders, "Content-Type": "application/json" }, body: "{}", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8e3) });
  // Ordinary company identities keep their existing membership path. A separate
  // delegated Master can enter only with the caller JWT's explicit database grant.
  if(!membership.ok&&membership.status!==403)return reply({error:'ACCESS_DENIED'},403);
  let member=membership.ok?await membership.json():null;
  let delegatedProfile;
  if(member===null){
   const masterResponse=await transport(`${config.centralUrl}/rest/v1/rpc/app_master_company_access`,{method:'POST',headers:{...centralHeaders,'Content-Type':'application/json'},body:JSON.stringify({p_company:'ayman'}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!masterResponse.ok)return reply({error:'ACCESS_DENIED'},403);
   const grant=await masterResponse.json();
   if(grant?.company!=='ayman'||grant.master!==true||grant.role!=='owner'||grant.identityScope!=='management'||grant.authUserId!==user.id||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(grant.organizationId)||!Number.isSafeInteger(grant.staffId)||grant.staffId<=0||grant.staffId===7||typeof grant.name!=='string'||!grant.name.trim()||typeof grant.username!=='string'||!grant.username.trim())return reply({error:'ACCESS_DENIED'},403);
   member={company:'ayman',role:'owner'};
   // No company staff ID is invented: this is the verified central staff identity.
   delegatedProfile={staffId:grant.staffId,name:grant.name,username:grant.username,authUserId:user.id,organizationId:grant.organizationId,identityScope:'management',master:true};
  }
  if(member?.company!=='ayman'||!['owner','admin','hr','staff','operations'].includes(member.role))return reply({error:'ACCESS_DENIED'},403);
  // Operations authenticates here without calling company-wide overview/report RPCs.
  if(member.role==='operations'){
   if(typeof member.username!=='string'||!member.username.trim()||typeof member.name!=='string'||!member.name.trim())return reply({error:'ACCESS_DENIED'},403);
   const q=new URL(request.url).searchParams,view=q.get('view');
   if(q.has('module')||q.has('report')||q.getAll('view').length!==1||q.getAll('section').length>1||!['lead-inbox','chat','group','chat-inbox','chat-receipts','chat-context','conversation-reactions','group-reactions','customer','followup','lead-chat','lead-center','lead-update'].includes(view||'')||(view==='lead-center'&&q.has('section')&&q.get('section')!=='followups'))return reply({error:'ACCESS_DENIED'},403);
   return reply({company:'ayman',role:'operations',profile:{id:member.id,name:member.name,username:member.username,authUserId:user.id}});
  }
    const data = await transport(`${config.databaseUrl}/rest/v1/rpc/ayman_company_workspace_overview`, { method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_auth_user_id: user.id }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8e3) });
    if (!data.ok) return reply({ error: data.status === 403 ? "ACCESS_DENIED" : "DATA_UNAVAILABLE" }, data.status === 403 ? 403 : 503);
    const value = await data.json();
    if (value?.company !== "ayman" || !["owner", "admin", "hr", "staff"].includes(value.role) || !Number.isSafeInteger(value.leads) || value.leads < 0 || !Number.isSafeInteger(value.newLeads) || value.newLeads < 0 || value.newLeads > value.leads) return reply({ error: "DATA_UNAVAILABLE" }, 503);
    if(value.role!==member.role)return reply({error:'ACCESS_DENIED'},403);
    return reply({ company: "ayman", role: value.role, leads: value.leads, newLeads: value.newLeads, profile: delegatedProfile || { id: member.id, name: member.name, username: member.username, authUserId: user.id } });
  } catch {
    return reply({ error: "SERVICE_UNAVAILABLE" }, 503);
  }
}

// deployments/ayman/supabase/functions/ayman-workspace/operations.ts
async function handleOperations(request: Request, config: Config, transport = fetch) {
  const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
  try {
    const auth = await handleCompanyOverview(new Request(config.centralUrl, { headers: { authorization: request.headers.get("authorization") || "" } }), config, transport);
    if (!auth.ok) return auth;
    const actor = (await auth.json()).profile.authUserId;
    const headers3 = { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" };
    const rpc = async (name: string, input: Record<string, unknown>) => {
      const r = await transport(`${config.databaseUrl}/rest/v1/rpc/${name}`, { method: "POST", headers: headers3, body: JSON.stringify(input), redirect: "error", signal: AbortSignal.timeout(2e4) });
      const v = await r.json();
      if (!r.ok) throw { code: v.code, error: typeof v.message === "string" ? v.message : "SERVICE_UNAVAILABLE" };
      return v;
    };
    const sign = async (ref: unknown) => {
      if (typeof ref !== "string" || !ref.startsWith("aymandoc:")) return ref;
      const document = await rpc("ayman_company_operations_context", { p_auth_user_id: actor, p_view: "document", p_search: ref.slice("aymandoc:".length) });
      const r = await transport(`${config.databaseUrl}/storage/v1/object/sign/ayman-operations/${operationObjectPath(document.path)}`, { method: "POST", headers: headers3, body: JSON.stringify({ expiresIn: 300 }), redirect: "error", signal: AbortSignal.timeout(1e4) });
      if (!r.ok) throw { error: "DOCUMENT_UNAVAILABLE" };
      const value = await r.json();
      return signedOperationUrl(config.databaseUrl, value.signedURL, '/object/sign/ayman-operations/' + document.path);
    };
    if (request.method === "GET") {
      const q = new URL(request.url).searchParams, view = q.get("resource") || "config";
      const value = await rpc("ayman_company_operations_context", { p_auth_user_id: actor, p_view: view, p_id: q.get("id") ? Number(q.get("id")) : null, p_search: q.get("search") || "", p_page: Number(q.get("page") || 0) });
      if (value.passport) {
        value.passport.scanRef = value.passport.passport_scan;
        value.passport.passport_scan = await sign(value.passport.passport_scan);
        for (const d of value.passport.documents || []) d.url = await sign("aymandoc:" + d.id);
      }
      if (view === "receipts") for (const row of value.rows) row.attachment_url = await sign(row.attachment_url);
      return reply(value);
    }
    if (request.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
    if (!config.allowWrites) return reply({ error: "WRITES_NOT_ENABLED" }, 403);
    const key = request.headers.get("Idempotency-Key") || "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) return reply({ error: "INVALID_INPUT" }, 400);
    if (request.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const form = await request.formData(), file = form.get("file"), purpose = String(form.get("purpose") || ""), id = form.get("id") ? Number(form.get("id")) : null;
      if (!(file instanceof File) || file.size === 0 || file.size > 5242880 || !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type)) return reply({ error: "INVALID_DOCUMENT" }, 400);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const signature = file.type === "application/pdf" ? bytes.slice(0, 5).every((b, i) => b === [37, 80, 68, 70, 45][i]) : file.type === "image/png" ? bytes.slice(0, 8).every((b, i) => b === [137, 80, 78, 71, 13, 10, 26, 10][i]) : file.type === "image/jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 : new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP";
      if (!signature) return reply({ error: "INVALID_DOCUMENT" }, 400);
      const reserve = await rpc("ayman_company_operations_save", { p_auth_user_id: actor, p_request_id: key, p_action: "file-reserve", p_input: { id, purpose, mime: file.type, size: file.size } });
      const upload = await transport(`${config.databaseUrl}/storage/v1/object/ayman-operations/${operationObjectPath(reserve.path)}`, { method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": file.type, "x-upsert": "false" }, body: bytes, redirect: "error", signal: AbortSignal.timeout(3e4) });
      if (!upload.ok) return reply({ error: "DOCUMENT_UPLOAD_NOT_CONFIRMED" }, 503);
      return reply(await rpc("ayman_company_operations_save", { p_auth_user_id: actor, p_request_id: crypto.randomUUID(), p_action: "file-ready", p_input: { fileId: reserve.id } }));
    }
    const text = await request.text();
    if (text.length > 16e3) return reply({ error: "INVALID_INPUT" }, 400);
    const payload = JSON.parse(text);
    if (payload.action === "document-ticket") {
      const reserve = await rpc("ayman_company_operations_save", { p_auth_user_id: actor, p_request_id: key, p_action: "file-reserve", p_input: payload.input });
      const response = await transport(`${config.databaseUrl}/storage/v1/object/upload/sign/ayman-operations/${operationObjectPath(reserve.path)}`, { method: "POST", headers: headers3, body: "{}", redirect: "error", signal: AbortSignal.timeout(1e4) });
      if (!response.ok) return reply({ error: "DOCUMENT_UNAVAILABLE" }, 503);
      const ticket = await response.json();
      const uploadUrl = signedOperationUrl(config.databaseUrl, ticket.url, '/object/upload/sign/ayman-operations/' + reserve.path);
      return reply({ ...reserve, uploadUrl });
    }
    if (payload.action === "document-finish") {
      const document = await rpc("ayman_company_operations_context", { p_auth_user_id: actor, p_view: "upload", p_search: String(payload.input?.fileId || "") });
      const content = await transport(`${config.databaseUrl}/storage/v1/object/ayman-operations/${operationObjectPath(document.path)}`, { headers: { ...headers3, Range: "bytes=0-15" }, redirect: "error", signal: AbortSignal.timeout(1e4) });
      if (!content.ok || content.headers.get("Content-Type")?.split(";")[0] !== document.mime) return reply({ error: "INVALID_DOCUMENT" }, 400);
      const total = Number(content.headers.get("Content-Range")?.split("/")[1] || content.headers.get("Content-Length"));
      if (total !== document.size) return reply({ error: "INVALID_DOCUMENT" }, 400);
      const reader = content.body?.getReader();
      if (!reader) return reply({ error: "INVALID_DOCUMENT" }, 400);
      const bytes = new Uint8Array(16);
      let used = 0;
      try {
        while (used < 16) {
          const chunk = await reader.read();
          if (chunk.done) break;
          const part = chunk.value.slice(0, 16 - used);
          bytes.set(part, used);
          used += part.length;
        }
      } finally {
        await reader.cancel();
      }
      const prefix = bytes.slice(0, used);
      const valid = document.mime === "application/pdf" ? new TextDecoder().decode(prefix.slice(0, 5)) === "%PDF-" : document.mime === "image/png" ? prefix.slice(0, 8).every((b, i) => b === [137, 80, 78, 71, 13, 10, 26, 10][i]) && prefix.length >= 8 : document.mime === "image/jpeg" ? prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255 : new TextDecoder().decode(prefix.slice(0, 4)) === "RIFF" && new TextDecoder().decode(prefix.slice(8, 12)) === "WEBP";
      if (!valid) return reply({ error: "INVALID_DOCUMENT" }, 400);
      return reply(await rpc("ayman_company_operations_save", { p_auth_user_id: actor, p_request_id: key, p_action: "file-ready", p_input: { fileId: document.id } }));
    }
    if (!["passport-create", "passport-scan", "workflow", "cost", "receipt-create", "receipt-approve", "receipt-reject"].includes(payload.action)) return reply({ error: "INVALID_OPERATION" }, 400);
    return reply(await rpc("ayman_company_operations_save", { p_auth_user_id: actor, p_request_id: key, p_action: payload.action, p_input: payload.input }));
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    const detail = error && typeof error === "object" && "error" in error ? error.error : undefined;
    const message = typeof detail === "string" && /^[A-Z_]+$/.test(detail) ? detail : "SERVICE_UNAVAILABLE";
    return reply({ error: code === "23505" ? "DUPLICATE_RECORD" : message }, code === "42501" ? 403 : code === "40001" ? 409 : code === "23505" || code === "22023" || code === "P0002" ? 400 : 503);
  }
}

// deployments/ayman/supabase/functions/ayman-workspace/lead-center.ts
async function handleLeadCenter(request: Request, config: Config, transport = fetch) {
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!["GET", "POST"].includes(request.method)) return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (request.method === "POST" && !config.allowWrites) return reply({ error: "WRITES_NOT_ENABLED" }, 403);
  try {
    const authorization = request.headers.get("authorization") || "";
    const access = await handleCompanyOverview(new Request(request.url, { headers: { Authorization: authorization } }), config, transport);
    if (!access.ok) return access;
    const actor = await access.json();
    const identity = await transport(`${config.centralUrl}/auth/v1/user`, { headers: { apikey: config.centralPublicKey, Authorization: authorization }, redirect: "error", signal: AbortSignal.timeout(8e3) });
    if (!identity.ok) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
    const user = await identity.json();
    const query = new URL(request.url).searchParams;
    let rpc;
    let args: Record<string, unknown> = { p_auth_user_id: user.id };
    if (request.method === "GET") {
      const section = query.get("section");
      if (section === "followups") {
        rpc = "ayman_company_followup_list";
        args.p_filters = Object.fromEntries(["period", "page", "search", "country"].filter((k) => query.has(k)).map((k) => [k, query.get(k)]));
      } else if (section === "report") {
        rpc = "ayman_company_lead_center_report";
        Object.assign(args, { p_from: query.get("from"), p_to: query.get("to"), p_staff: query.get("staff") || null, p_source: query.get("source") || null });
      } else if (section === "health") {
        rpc = "ayman_company_assignment_health";
      } else if (section === "controls") {
        rpc = "ayman_company_chat_controls";
        args.p_action = "eligible";
      } else return reply({ error: "INVALID_FILTER" }, 400);
    } else {
      if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return reply({ error: "INVALID_INPUT" }, 400);
      const raw = await request.text();
      if (raw.length > 8e3) return reply({ error: "INVALID_INPUT" }, 400);
      const value = JSON.parse(raw);
      if(actor.role==='operations'&&value?.action!=='call-outcome')return reply({error:'ACCESS_DENIED'},403);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.requestId) || !value.data || typeof value.data !== "object" || Array.isArray(value.data)) return reply({ error: "INVALID_INPUT" }, 400);
      args = { ...args, p_request_id: value.requestId, p_data: value.data };
      if (value.action === "call-outcome") rpc = "ayman_company_lead_call_outcome";
      else if (["takeover", "reassign"].includes(value.action)) {
        rpc = "ayman_company_chat_controls";
        args.p_action = value.action;
      } else return reply({ error: "INVALID_ACTION" }, 400);
    }
    const response = await transport(`${config.databaseUrl}/rest/v1/rpc/${rpc}`, { method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" }, body: JSON.stringify(args), redirect: "error", signal: AbortSignal.timeout(18e3) });
    const result = await response.json();
    if (!response.ok) {
      const known = ["42501", "40001", "22023", "22007", "22008", "22P02"];
      return reply({ error: known.includes(result.code) ? result.message : "SERVICE_UNAVAILABLE" }, result.code === "42501" ? 403 : result.code === "40001" ? 409 : known.includes(result.code) ? 400 : 503);
    }
    if (result.company !== "ayman") return reply({ error: "INVALID_COMPANY_RESPONSE" }, 503);
    return reply(result);
  } catch {
    return reply({ error: "SERVICE_UNAVAILABLE" }, 503);
  }
}

// deployments/ayman/supabase/functions/ayman-workspace/customer.ts
async function handleCustomer(request: Request, config: Config, transport = fetch) {
  const reply = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!["GET", "POST"].includes(request.method)) return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (request.method === "POST" && !config.allowWrites) return reply({ error: "WRITES_NOT_ENABLED" }, 403);
  try {
    const authorization = request.headers.get("authorization") || "";
    const access = await handleCompanyOverview(new Request(request.url, { headers: { Authorization: authorization } }), config, transport);
    if (!access.ok) return access;
    await access.json();
    const identity = await transport(`${config.centralUrl}/auth/v1/user`, { headers: { apikey: config.centralPublicKey, Authorization: authorization }, redirect: "error", signal: AbortSignal.timeout(8e3) });
    if (!identity.ok) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
    const user = await identity.json();
    const leadChat = new URL(request.url).searchParams.get("view") === "lead-chat";
    const followup = new URL(request.url).searchParams.get("view") === "followup";
    let rpc = "ayman_company_customer_context", args: Record<string, unknown> = { p_auth_user_id: user.id, p_conversation_id: new URL(request.url).searchParams.get("id") };
    if (leadChat) {
      rpc = "ayman_company_lead_conversation";
      args = { p_auth_user_id: user.id, p_lead_id: Number(new URL(request.url).searchParams.get("id")), p_create: false };
    }
    if (followup) {
      rpc = "ayman_company_followup_conversation";
      args = { p_auth_user_id: user.id, p_lead_id: Number(new URL(request.url).searchParams.get("id")) };
    }
    if (request.method === "POST") {
      const raw = await request.text();
      if (raw.length > 1e4) return reply({ error: "INVALID_INPUT" }, 400);
      const input = JSON.parse(raw);
      rpc = "ayman_company_customer_update";
      args = { p_auth_user_id: user.id, p_request_id: input.data?.request_id, p_action: input.action, p_data: input.data };
      if (leadChat) {
        rpc = "ayman_company_lead_conversation";
        args = { p_auth_user_id: user.id, p_lead_id: input.lead_id, p_create: true };
      }
      if (followup) {
        rpc = "ayman_company_followup_save";
        args = { p_auth_user_id: user.id, p_request_id: input.request_id, p_data: input };
      }
    }
    const response = await transport(`${config.databaseUrl}/rest/v1/rpc/${rpc}`, { method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" }, body: JSON.stringify(args), redirect: "error", signal: AbortSignal.timeout(15e3) });
    const data = await response.json();
    if (!response.ok) return reply({ error: ["40001", "22023", "42501"].includes(data.code) ? data.message : "SAVE_NOT_CONFIRMED" }, data.code === "40001" ? 409 : data.code === "42501" ? 403 : 400);
    if (data?.company !== "ayman") return reply({ error: "INVALID_COMPANY_RESPONSE" }, 503);
    return reply(data);
  } catch {
    return reply({ error: "SERVICE_UNAVAILABLE" }, 503);
  }
}

// deployments/ayman/supabase/functions/ayman-workspace/reactions.ts
async function handleGroupReactions(request: Request, config: Config, transport = fetch) {
  const fail = (error: string, status: number) => Response.json({ error }, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!["GET", "POST"].includes(request.method)) return fail("METHOD_NOT_ALLOWED", 405);
  try {
    const authorization = request.headers.get("authorization") || "";
    const access = await handleCompanyOverview(new Request(request.url, { headers: { Authorization: authorization } }), config, transport);
    if (!access.ok) return access;
    await access.json();
    const uuid = (v: unknown) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
    let args;
    if (request.method === "GET") {
      const ids = (new URL(request.url).searchParams.get("ids") || "").split(",").filter(Boolean);
      if (ids.length > 200 || !ids.every(uuid)) return fail("INVALID_INPUT", 400);
      args = { p_action: "read", p_ids: ids };
    } else {
      const raw = await request.text();
      if (raw.length > 1e3) return fail("INVALID_INPUT", 400);
      const data = JSON.parse(raw);
      if (!uuid(data.id) || !(data.emoji === null || ["\u{1F44D}", "\u2764\uFE0F", "\u{1F602}", "\u{1F62E}", "\u{1F622}", "\u{1F64F}", "\u2705"].includes(data.emoji))) return fail("INVALID_INPUT", 400);
      args = { p_action: "react", p_message_id: data.id, p_emoji: data.emoji };
    }
    const identity = await transport(`${config.centralUrl}/auth/v1/user`, { headers: { apikey: config.centralPublicKey, Authorization: authorization }, redirect: "error", signal: AbortSignal.timeout(8e3) });
    if (!identity.ok) return fail("SIGN_IN_REQUIRED", 401);
    const user = await identity.json();
    const result = await transport(`${config.databaseUrl}/rest/v1/rpc/ayman_company_group_reactions`, { method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ ...args, p_auth_user_id: user.id }), redirect: "error", signal: AbortSignal.timeout(1e4) });
    if (!result.ok) return fail("REACTION_UNAVAILABLE", 503);
    return Response.json(await result.json(), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return fail("REACTION_UNAVAILABLE", 503);
  }
}

// deployments/ayman/supabase/functions/ayman-workspace/group.ts
async function handleCompanyGroup(request: Request, config: Config, transport = fetch) {
  const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
  if (request.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return reply({ error: "INVALID_INPUT" }, 400);
  const access = await handleCompanyOverview(new Request(request.url, { headers: { Authorization: request.headers.get("authorization") || "" } }), config, transport);
  if (!access.ok) return access;
  await access.json();
  try {
    const raw = await request.text();
    if (raw.length > 18e3) return reply({ error: "INVALID_INPUT" }, 400);
    const data = JSON.parse(raw);
    const uuid = (v: unknown) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
    if (!["send", "read", "chat_read"].includes(data.action) || data.action === "send" && (!uuid(data.requestId) || typeof data.body !== "string" || !data.body.trim() || data.body.trim().length > 4e3) || data.action === "read" && !uuid(data.messageId) || data.action === "chat_read" && (!uuid(data.conversationId) || typeof data.through !== "string" || !Number.isFinite(Date.parse(data.through)))) return reply({ error: "INVALID_INPUT" }, 400);
    const identity = await transport(`${config.centralUrl}/auth/v1/user`, { headers: { apikey: config.centralPublicKey, Authorization: request.headers.get("authorization") || "" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8e3) });
    if (!identity.ok) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
    const user = await identity.json();
    const response = await transport(`${config.databaseUrl}/rest/v1/rpc/${data.action === "chat_read" ? "ayman_company_chat_read" : "ayman_company_staff_group_write"}`, { method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" }, body: JSON.stringify(data.action === "chat_read" ? { p_auth_user_id: user.id, p_conversation_id: data.conversationId, p_through: data.through } : { p_auth_user_id: user.id, p_action: data.action, p_request_id: data.action === "send" ? data.requestId : null, p_body: data.action === "send" ? data.body : null, p_message_id: data.action === "read" ? data.messageId : null }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12e3) });
    if (!response.ok) return reply({ error: "SAVE_NOT_CONFIRMED" }, 503);
    const value = await response.json();
    if (value.company !== "ayman") return reply({ error: "SAVE_NOT_CONFIRMED" }, 503);
    return reply(value);
  } catch {
    return reply({ error: "SAVE_NOT_CONFIRMED" }, 503);
  }
}

// deployments/ayman/supabase/functions/ayman-workspace/read-models.ts
async function handleCompanyReadModel(request: Request, config: Config, transport = fetch) {
  const access = await handleCompanyOverview(request, config, transport);
  if (!access.ok) return access;
  const headers3 = { "Content-Type": "application/json", "Cache-Control": "private, no-store" };
  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: headers3 });
  await access.json();
  const q = new URL(request.url).searchParams, view = q.get("view");
  if (!["group", "chat", "readiness", "passports", "workflow", "work-center", "debt", "lead-inbox", "passport-document", "operations"].includes(view || "")) return reply({ error: "INVALID_FILTER" }, 400);
  try {
    const identity = await transport(`${config.centralUrl}/auth/v1/user`, { headers: { apikey: config.centralPublicKey, Authorization: request.headers.get("authorization") || "" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8e3) });
    if (!identity.ok) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
    const user = await identity.json();
    const args: Record<string, unknown> = { p_auth_user_id: user.id };
    let rpc = "";
    if (view === "group") {
      rpc = "ayman_company_staff_group_read";
      if (q.has("before")) {
        const before = q.get("before") || "";
        if (!/^[1-9][0-9]{0,14}$/.test(before)) return reply({ error: "INVALID_FILTER" }, 400);
        args.p_before = Number(before);
      }
    } else if (view === "chat" || view === "readiness") {
      rpc = view === "chat" ? "ayman_company_chat_snapshot" : "ayman_company_messaging_readiness";
      if (view === "chat" && q.has("conversation")) {
        const id = q.get("conversation") || "";
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return reply({ error: "INVALID_FILTER" }, 400);
        args.p_conversation_id = id;
      }
      if (view === "chat") {
        if (q.has("before")) {
          if (Number.isNaN(Date.parse(q.get("before") || "")) || !/^[0-9a-f-]{36}$/i.test(q.get("before_id") || "")) return reply({ error: "INVALID_FILTER" }, 400);
          args.p_before = q.get("before");
          args.p_before_id = q.get("before_id");
        }
      }
    } else if (view === "work-center" || view === "debt") {
      rpc = view === "debt" ? "ayman_company_debt_read" : "ayman_company_work_center_read";
      const page = q.get("page") ?? (view === "debt" ? "0" : "1");
      if (!/^\d{1,6}$/.test(page) || Number(page) > 1e5) return reply({ error: "INVALID_FILTER" }, 400);
      args.p_page = Number(page);
    } else if (view === "lead-inbox") {
      rpc = "ayman_company_lead_inbox";
      const filters = Object.fromEntries(["page", "status", "search", "country", "lead_status", "id"].filter((key) => q.has(key)).map((key) => [key, q.get(key)]));
      if (q.get("history") === "1") filters.view = "history";
      args.p_filters = filters;
    } else if (view === "passport-document") {
      const id = q.get("id") || "";
      if (!/^[1-9][0-9]{0,14}$/.test(id)) return reply({ error: "INVALID_FILTER" }, 400);
      rpc = "ayman_company_passport_document";
      args.p_passport_id = Number(id);
    } else {
      const page = q.get("page") ?? (view === "passports" || view === "workflow" ? "0" : "1");
      if (!/^\d{1,6}$/.test(page) || Number(page) > 1e5) return reply({ error: "INVALID_FILTER" }, 400);
      args.p_page = Number(page);
      args.p_search = q.get("search") || "";
      if (String(args.p_search).length > 80) return reply({ error: "INVALID_FILTER" }, 400);
      if (view === "passports") {
        rpc = "ayman_company_passport_page";
        args.p_status = q.get("status") || "All";
        args.p_staff = q.get("staff") || "";
      } else if (view === "workflow") {
        rpc = "ayman_company_workflow_page";
        args.p_filter = q.get("filter") || "ALL_PASSPORT";
      } else {
        rpc = "ayman_company_operations_read";
        args.p_resource = q.get("resource") || "";
      }
    }
    const response = await transport(`${config.databaseUrl}/rest/v1/rpc/${rpc}`, { method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" }, body: JSON.stringify(args), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12e3) });
    if (!response.ok) return reply({ error: "DATA_UNAVAILABLE" }, response.status === 403 ? 403 : response.status === 400 ? 400 : 503);
    const data = await response.json();
    if (data?.company !== "ayman") return reply({ error: "DATA_UNAVAILABLE" }, 503);
    return reply(data);
  } catch {
    return reply({ error: "SERVICE_UNAVAILABLE" }, 503);
  }
}

// deployments/ayman/supabase/functions/ayman-workspace/mutations.ts
async function handleCompanyMutation(request: Request, config: Config, transport = fetch) {
  const headers3 = { "Content-Type": "application/json", "Cache-Control": "private, no-store" };
  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: headers3 });
  if (!config.allowWrites) return reply({ error: "WRITES_NOT_ENABLED" }, 403);
  if (request.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return reply({ error: "INVALID_INPUT" }, 400);
  const access = await handleCompanyOverview(new Request(request.url, { headers: { Authorization: request.headers.get("authorization") || "" } }), config, transport);
  if (!access.ok) return access;
  const actor = await access.json();
  try {
    const raw = await request.text();
    if (raw.length > 4096) return reply({ error: "INVALID_INPUT" }, 400);
    const body = JSON.parse(raw);
    if(actor.role==='operations'&&body?.action!=='lead.update')return reply({error:'ACCESS_DENIED'},403);
    if (!body || !["lead.update", "workflow.update"].includes(body.action) || !Number.isSafeInteger(body.id) || body.id < 1 || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)) return reply({ error: "INVALID_INPUT" }, 400);
    const identity = await transport(`${config.centralUrl}/auth/v1/user`, { headers: { apikey: config.centralPublicKey, Authorization: request.headers.get("authorization") || "" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8e3) });
    if (!identity.ok) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
    const user = await identity.json();
    const params = body.action === "lead.update" ? { p_auth_user_id: user.id, p_request_id: body.requestId, p_lead_id: body.id, p_expected: body.expected, p_patch: body.patch } : { p_auth_user_id: user.id, p_request_id: body.requestId, p_passport_id: body.id, p_field: body.field, p_expected: body.expected, p_value: body.value };
    const rpc = body.action === "lead.update" ? "ayman_company_workspace_update_lead" : "ayman_company_workspace_update_workflow";
    const saved = await transport(`${config.databaseUrl}/rest/v1/rpc/${rpc}`, { method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" }, body: JSON.stringify(params), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12e3) });
    if (!saved.ok) {
      const error = await saved.json().catch(() => ({}));
      return reply({ error: error.code === "40001" ? "RECORD_CHANGED" : error.code === "42501" ? "COMPANY_ACCESS_DENIED" : error.code === "22023" ? "INVALID_INPUT" : "SAVE_NOT_CONFIRMED" }, error.code === "40001" ? 409 : error.code === "42501" ? 403 : error.code === "22023" ? 400 : 503);
    }
    const value = await saved.json();
    if (value?.company !== "ayman" || value.id !== body.id || value.saved !== true) return reply({ error: "SAVE_NOT_CONFIRMED" }, 503);
    return reply(value);
  } catch {
    return reply({ error: "SAVE_NOT_CONFIRMED" }, 503);
  }
}

// deployments/ayman/supabase/functions/ayman-workspace/report.ts
async function handleCompanyReport(request: Request, config: Config, transport = fetch) {
  const access = await handleCompanyOverview(request, config, transport);
  if (!access.ok) return access;
  const info = await access.json();
  const headers3 = { "Content-Type": "application/json", "Cache-Control": "private, no-store" };
  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: headers3 });
  if (!["owner", "admin", "hr", "staff"].includes(info.role)) return reply({ error: "COMPANY_ACCESS_DENIED" }, 403);
  try {
    const auth = await transport(`${config.centralUrl}/auth/v1/user`, { headers: { apikey: config.centralPublicKey, Authorization: request.headers.get("authorization") || "" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8e3) });
    if (!auth.ok) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
    const user = await auth.json();
    const response = await transport(`${config.databaseUrl}/rest/v1/rpc/ayman_company_workspace_report`, { method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_auth_user_id: user.id }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12e3) });
    if (!response.ok) return reply({ error: "DATA_UNAVAILABLE" }, response.status === 403 ? 403 : 503);
    const report = await response.json();
    if (report.company !== "ayman") return reply({ error: "DATA_UNAVAILABLE" }, 503);
    const stateResponse = await transport(`${config.databaseUrl}/rest/v1/rpc/ayman_company_messaging_readiness`, { method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_auth_user_id: user.id }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8e3) });
    if (!stateResponse.ok) return reply({ error: "DATA_UNAVAILABLE" }, 503);
    const state = await stateResponse.json();
    if (state.company !== "ayman" || !Number.isSafeInteger(state.conversations) || state.conversations < 0) return reply({ error: "DATA_UNAVAILABLE" }, 503);
    return reply({ ...report, conversations: state.conversations, messaging: state });
  } catch {
    return reply({ error: "SERVICE_UNAVAILABLE" }, 503);
  }
}

// deployments/ayman/supabase/functions/ayman-workspace/modules.ts
var companyModules = {
  "leads": {
    "title": "Lead Center",
    "table": "leads",
    "select": "id,name,mobile,city,assigned_to,status,source,trade,next_followup_date,target_country,created_at",
    "search": [
      "name",
      "mobile"
    ],
    "columns": {
      "id": "Lead ID",
      "name": "Customer",
      "mobile": "Phone",
      "assigned_to": "Assigned staff",
      "status": "Status",
      "source": "Source",
      "trade": "Trade",
      "next_followup_date": "Next follow-up"
    }
  },
  "followups": {
    "title": "Follow-ups",
    "table": "leads",
    "select": "id,name,mobile,assigned_to,status,next_followup_date",
    "search": [
      "name",
      "mobile"
    ],
    "columns": {
      "id": "Lead ID",
      "name": "Customer",
      "mobile": "Phone",
      "assigned_to": "Assigned staff",
      "status": "Status",
      "next_followup_date": "Next follow-up"
    }
  },
  "passports": {
    "title": "Passports",
    "table": "passport_list",
    "select": "id,name,passport_no,staff,status,target_country,created_at",
    "search": [
      "name",
      "passport_no"
    ],
    "columns": {
      "id": "ID",
      "name": "Applicant",
      "passport_no": "Passport",
      "staff": "Assigned staff",
      "status": "Status",
      "target_country": "Country"
    }
  },
  "workflow": {
    "title": "Workflow",
    "table": "passport_list",
    "select": "id,name,passport_no,staff,medical_status,takamol_status,police_status,visa_status,bmet_status,ticket_status,flight_date",
    "search": [
      "name",
      "passport_no"
    ],
    "columns": {
      "passport_no": "Passport",
      "name": "Applicant",
      "medical_status": "Medical",
      "takamol_status": "Takamol",
      "police_status": "Police clearance",
      "visa_status": "Visa",
      "bmet_status": "BMET",
      "ticket_status": "Ticket",
      "flight_date": "Flight"
    }
  },
  "staff": {
    "title": "Staff directory",
    "table": "staff_list",
    "select": "id,name,username,phone,department,role,on_ad",
    "search": [
      "name",
      "username"
    ],
    "columns": {
      "id": "ID",
      "name": "Name",
      "username": "Username",
      "phone": "Phone",
      "department": "Department"
    }
  },
  "receipts": {
    "title": "Money receipts",
    "table": "money_receipts",
    "select": "id,voucher_no,date,passport_name,passport_no,method,purpose,gross_amount,charge_amount,amount,status",
    "search": [
      "voucher_no",
      "passport_name",
      "passport_no"
    ],
    "columns": {
      "voucher_no": "Receipt",
      "date": "Date",
      "passport_name": "Applicant",
      "passport_no": "Passport",
      "method": "Method",
      "amount": "Amount (BDT)",
      "status": "Status"
    }
  },
  "expenses": {
    "title": "Office expenses",
    "table": "office_expenses",
    "select": "id,expense_date,amount,note,added_by",
    "search": [
      "note"
    ],
    "columns": {
      "id": "ID",
      "expense_date": "Date",
      "amount": "Amount (BDT)",
      "note": "Description",
      "added_by": "Added by"
    }
  },
  "costs": {
    "title": "Passport costs",
    "table": "passport_costs",
    "select": "id,passport_id,work_visa_cost,visa_processing_cost,ticket_cost,staff_commission,total_cost,gross_profit,is_locked",
    "search": [],
    "columns": {
      "passport_id": "Passport ID",
      "work_visa_cost": "Visa cost",
      "visa_processing_cost": "Processing",
      "ticket_cost": "Ticket cost",
      "staff_commission": "Commission",
      "total_cost": "Total cost",
      "gross_profit": "Gross profit",
      "is_locked": "Locked"
    }
  },
  "commissions": {
    "title": "Staff commissions",
    "table": "staff_commissions",
    "select": "id,staff_name,passport_id,amount,status,is_paid_to_staff,created_at",
    "search": [
      "staff_name"
    ],
    "columns": {
      "staff_name": "Staff",
      "passport_id": "Passport ID",
      "amount": "Amount (BDT)",
      "status": "Status",
      "is_paid_to_staff": "Paid"
    }
  },
  "transactions": {
    "title": "Staff transactions",
    "table": "staff_transactions",
    "select": "id,staff_name,type,amount,note,date",
    "search": [
      "staff_name"
    ],
    "columns": {
      "staff_name": "Staff",
      "type": "Type",
      "amount": "Amount (BDT)",
      "note": "Description",
      "date": "Date"
    }
  },
  "settlements": {
    "title": "Settlements",
    "table": "daily_settlements",
    "select": "id,settlement_date,status,created_at",
    "search": [],
    "columns": {
      "id": "ID",
      "settlement_date": "Date",
      "status": "Status"
    }
  },
  "rider": {
    "title": "Rider tasks",
    "table": "rider_tasks",
    "select": "id,staff_name,task_type,description,amount,status,payment_method,created_at",
    "search": [
      "staff_name",
      "description"
    ],
    "columns": {
      "id": "ID",
      "staff_name": "Staff",
      "task_type": "Task",
      "description": "Description",
      "amount": "Amount (BDT)",
      "status": "Status"
    }
  },
  "categories": {
    "title": "Work categories",
    "table": "work_categories",
    "select": "id,trade,rate,type,destination",
    "search": [
      "trade",
      "destination"
    ],
    "columns": {
      "trade": "Trade",
      "rate": "Rate",
      "type": "Type",
      "destination": "Destination"
    }
  }
};
function isCompanyModule(value: unknown): value is keyof typeof companyModules {
  return typeof value === "string" && Object.hasOwn(companyModules, value);
}

// deployments/ayman/supabase/functions/ayman-workspace/resources.ts
var headers2 = { "Content-Type": "application/json", "Cache-Control": "private, no-store" };
async function handleCompanyResources(request: Request, config: Config, transport = fetch) {
  const url = new URL(request.url);
  if (!url.searchParams.has("module")) return handleCompanyOverview(request, config, transport);
  const reply = (value2: unknown, status = 200) => new Response(JSON.stringify(value2), { status, headers: headers2 });
  if (request.method !== "GET") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  const module = url.searchParams.get("module"), pageText = url.searchParams.get("page") || "1", search = (url.searchParams.get("search") || "").trim();
  if (!isCompanyModule(module) || !/^\d{1,6}$/.test(pageText) || Number(pageText) < 1 || search.length > 80) return reply({ error: "INVALID_FILTER" }, 400);
  const access = await handleCompanyOverview(request, config, transport);
  if (!access.ok) return access;
  const summary = await access.json();
  const data = await transport(`${config.databaseUrl}/rest/v1/rpc/ayman_company_module`, { method: "POST", headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_auth_user_id: summary.profile.authUserId, p_module: module, p_page: Number(pageText), p_search: search }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15e3) });
  if (!data.ok) return reply({ error: data.status === 403 ? "COMPANY_ACCESS_DENIED" : "DATA_UNAVAILABLE" }, data.status === 403 ? 403 : 503);
  const value = await data.json();
  if (value.company !== "ayman" || value.module !== module || value.page !== Number(pageText) || !Array.isArray(value.rows) || !Number.isSafeInteger(value.total)) return reply({ error: "DATA_UNAVAILABLE" }, 503);
  return reply(value);
}

// deployments/ayman/supabase/functions/ayman-workspace/index.ts
/** LOCAL candidate. Tenant names are substituted at packaging, never accepted from a caller. */
type Config={centralUrl:string;centralPublicKey:string;databaseUrl:string;serviceKey:string;allowWrites:boolean;allowInternalReactions?:boolean};
type Overview=(request:Request,config:Config,transport:typeof fetch)=>Promise<Response>;
const COMPANY='ayman',PREFIX='ayman_company';
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const control=/[\u0000-\u001f\u007f]/;
const views=['chat-inbox','chat-receipts','chat-context','conversation-reactions'];
function isChatParityView(view:string|null){return views.includes(view||'');}
function ids(value:string|null,max:number,empty=false){const result=value?value.split(','):[];if((!empty&&!result.length)||result.length>max||result.some(id=>!uuid(id))||new Set(result).size!==result.length)throw Error('INVALID_FILTER');return result;}
function queryOnly(q:URLSearchParams,allowed:string[]){for(const key of q.keys())if(!allowed.includes(key)||q.getAll(key).length!==1)throw Error('INVALID_FILTER');}
function pageQuery(q:URLSearchParams){
 queryOnly(q,['view','q','channel','inbox','staff','stage','cursor','limit','conversation']);
 const phrase=(q.get('q')||'').trim(),channel=q.get('channel')||'all',inbox=q.get('inbox')||'all',staff=q.get('staff')||'all',stage=q.get('stage')||'all',limit=q.get('limit')||'100';
 if(phrase.length>1900||control.test(phrase)||!['all','whatsapp','messenger','website','instagram'].includes(channel)||!['all','unread','mine','unassigned','followup','closed'].includes(inbox)||staff.length>200||control.test(staff)||!['all','New','Active','Waiting','Follow-up','Closed'].includes(stage)||!/^[1-9]\d{0,2}$/.test(limit)||Number(limit)>100)throw Error('INVALID_FILTER');
 const id=q.get('conversation');if(id!==null&&!uuid(id))throw Error('INVALID_FILTER');
 const raw=q.get('cursor');let cursor:unknown;
 if(raw!==null){if(raw.length>700)throw Error('INVALID_FILTER');try{cursor=JSON.parse(raw);}catch{throw Error('INVALID_FILTER');}if(!cursor||typeof cursor!=='object'||Array.isArray(cursor))throw Error('INVALID_FILTER');}
 return {paged:true,q:phrase,channel,inbox,staff,stage,limit:Number(limit),...(id?{id}:{}),...(raw!==null?{cursor}:{})};
}
async function handleCompanyChatParity(request:Request,config:Config,overview:Overview,transport:typeof fetch=fetch){
 const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization'}});
 const q=new URL(request.url).searchParams,view=q.get('view');
 if(!isChatParityView(view))return reply({error:'INVALID_FILTER'},400);
 if(!['GET','POST'].includes(request.method)||(request.method==='POST'&&view!=='conversation-reactions'))return reply({error:'METHOD_NOT_ALLOWED'},405);
 if(view==='conversation-reactions'&&config.allowInternalReactions!==true)return reply({company:COMPANY,error:'INTERNAL_REACTIONS_NOT_ENABLED'},409);
 if(request.method==='POST'&&!config.allowWrites)return reply({error:'WRITES_NOT_ENABLED'},403);
 try{
  // Existing overview verifies the user, confirmation, membership and company summary.
  // The existing overview profile need not expose authUserId. Bind only to
  // the successful Auth response already read by that unchanged overview, with no
  // extra request and no fallback to a profile/staff ID or caller-provided value.
  let verifiedUserId:string|null=null;
  const authorization=request.headers.get('authorization')||'';
  const verifiedTransport:typeof fetch=async(input,init)=>{
   const response=await transport(input,init);
   const target=input instanceof Request?input.url:String(input);
   const requestMethod = init && 'method' in init ? init.method : undefined;
   const method = String(requestMethod || (input instanceof Request ? input.method : 'GET')).toUpperCase();
   const requestHeaders = init && 'headers' in init ? init.headers : undefined;
   const headers = new Headers(requestHeaders || (input instanceof Request ? input.headers : undefined));
   if(target===`${config.centralUrl}/auth/v1/user`&&method==='GET'&&headers.get('authorization')===authorization&&response.ok){
    try{const auth=await response.clone().json();if(uuid(auth?.id)&&auth.email_confirmed_at)verifiedUserId=auth.id;}catch{/* The unchanged overview handles its original response. */}
   }
   return response;
  };
  const access=await overview(new Request(request.url,{headers:{Authorization:authorization}}),config,verifiedTransport);if(!access.ok)return access;
  const identity=await access.json();
  if(identity.company!==COMPANY||!uuid(verifiedUserId))return reply({error:'COMPANY_ACCESS_DENIED'},403);
  const args:Record<string,unknown>={p_auth_user_id:verifiedUserId};let rpc='';
  if(view==='chat-inbox'){rpc=PREFIX+'_chat_inbox_page';args.p_data=pageQuery(q);}
  else if(view==='chat-receipts'){
   queryOnly(q,['view','conversation','ids']);if(!uuid(q.get('conversation')))throw Error('INVALID_FILTER');
   rpc=PREFIX+'_chat_receipts';Object.assign(args,{p_conversation_id:q.get('conversation'),p_ids:ids(q.get('ids'),100)});
  }else if(view==='chat-context'){
   queryOnly(q,['view','conversation']);if(!uuid(q.get('conversation')))throw Error('INVALID_FILTER');
   rpc=PREFIX+'_chat_context_extras';args.p_conversation_id=q.get('conversation');
  }else{
   rpc=PREFIX+'_chat_internal_reactions';
   if(request.method==='GET'){
    queryOnly(q,['view','conversation','ids']);if(!uuid(q.get('conversation')))throw Error('INVALID_FILTER');
    Object.assign(args,{p_conversation_id:q.get('conversation'),p_action:'read',p_ids:ids(q.get('ids'),200,true)});
   }else{
    queryOnly(q,['view']);if(request.headers.get('content-type')?.split(';')[0]!=='application/json')throw Error('INVALID_FILTER');
    const raw=await request.text();if(raw.length>1000)throw Error('INVALID_FILTER');let data;
    try{data=JSON.parse(raw);}catch{throw Error('INVALID_FILTER');}
    if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!['conversation','id','emoji'].includes(k))||!uuid(data.conversation)||!uuid(data.id)||!Object.hasOwn(data,'emoji')||(data.emoji!==null&&!['👍','❤️','😂','😮','😢','🙏','✅'].includes(data.emoji)))throw Error('INVALID_FILTER');
    Object.assign(args,{p_conversation_id:data.conversation,p_action:'react',p_message_id:data.id,p_emoji:data.emoji});
   }
  }
  const response=await transport(`${config.databaseUrl}/rest/v1/rpc/${rpc}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)});
  const value=await response.json();
  if(!response.ok){const denied=value.code==='42501',invalid=['22023','22007','22008','22P02'].includes(value.code);return reply({error:denied?'COMPANY_ACCESS_DENIED':invalid?'INVALID_FILTER':'COMPANY_CHAT_UNAVAILABLE'},denied?403:invalid?400:503);}
  if(value?.company!==COMPANY||(args.p_conversation_id&&value.conversationId!==args.p_conversation_id))return reply({error:'INVALID_COMPANY_RESPONSE'},503);
  return reply(value);
 }catch(error){return reply({error:error instanceof Error&&error.message==='INVALID_FILTER'?'INVALID_FILTER':'COMPANY_CHAT_UNAVAILABLE'},error instanceof Error&&error.message==='INVALID_FILTER'?400:503);}
}

const handleChatParity=(request:Request,config:Config,transport:typeof fetch=fetch)=>handleCompanyChatParity(request,config,handleCompanyOverview,transport);

export async function workspaceRequest(request: Request, read: (name: string) => string | undefined) {
  if (read('AYMAN_WORKSPACE_ENABLED') === 'false') return Response.json({error:'AYMAN_WORKER_DISABLED'}, {status:503,headers:{'Cache-Control':'private, no-store'}});
  const config = workspaceDestination('ayman', loadAymanConfig(read), read);
  if (!config) return Response.json({error:'AYMAN_SETUP_PENDING'}, {status:503,headers:{'Cache-Control':'private, no-store'}});
  const denied = await splitWorkspaceAccess('ayman',request,config);
  if (denied) return denied;
  const transport = workspaceTransport(config);
  return (new URL(request.url).searchParams.get('view')==='operations-document'?handleOperationsDocument:isChatParityView(new URL(request.url).searchParams.get("view")) ? handleChatParity : new URL(request.url).searchParams.get("view") === "operations" ? handleOperations : new URL(request.url).searchParams.get("view") === "lead-center" ? handleLeadCenter : ["customer", "followup", "lead-chat"].includes(new URL(request.url).searchParams.get("view") || "") ? handleCustomer : new URL(request.url).searchParams.get("view") === "group-reactions" ? handleGroupReactions : request.method === "POST" ? new URL(request.url).searchParams.get("view") === "group" ? handleCompanyGroup : handleCompanyMutation : new URL(request.url).searchParams.get("report") === "1" ? handleCompanyReport : new URL(request.url).searchParams.has("view") ? handleCompanyReadModel : handleCompanyResources)(request, config, transport);
}
