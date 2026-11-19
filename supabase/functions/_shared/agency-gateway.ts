const central = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const destinations = {
  srp: 'https://ubeopzisaiymwguqchvm.supabase.co',
  thawabet: 'https://yuiwevtkskpnadgxshoz.supabase.co',
  mahmuda: 'https://pkvklrqjievifymscozs.supabase.co',
} as const;
type Agency = keyof typeof destinations;

export function validDestination(company: Agency, url: string) {
  return url === central || url === destinations[company];
}

export function destinationRuntimeKey(read: (name: string) => string | undefined, kind: 'public'|'secret') {
  const publishable = kind === 'public';
  const packed = read(publishable ? 'SUPABASE_PUBLISHABLE_KEYS' : 'SUPABASE_SECRET_KEYS');
  if (packed === undefined) return read(publishable ? 'SUPABASE_ANON_KEY' : 'SUPABASE_SERVICE_ROLE_KEY') || '';
  try {
    const key = JSON.parse(packed)?.default;
    const prefix = publishable ? 'sb_publishable_' : 'sb_secret_';
    return typeof key === 'string' && key.startsWith(prefix) && /^[A-Za-z0-9_-]+$/.test(key.slice(prefix.length)) ? key : '';
  } catch { return ''; }
}

export function gatewayConfig(company: Agency, read: (name: string) => string | undefined, legacyKey: string) {
  const prefix = company.toUpperCase();
  const centralUrl = read(prefix + '_CENTRAL_AUTH_URL') ?? central;
  const databaseUrl = read('SUPABASE_URL') || '';
  const split = databaseUrl !== central;
  const centralOnly = !split && read('PROBASHLINK_DATABASE_MODE') === 'central';
  const destinationPublicKey = split || centralOnly ? destinationRuntimeKey(read,'public') : read('SUPABASE_ANON_KEY') || '';
  const serviceKey = split || centralOnly ? destinationRuntimeKey(read,'secret') : read('SUPABASE_SERVICE_ROLE_KEY') || '';
  const centralPublicKey = centralOnly ? destinationPublicKey : read(prefix + '_CENTRAL_PUBLIC_KEY') ?? (split ? '' : legacyKey);
  if (!validDestination(company, databaseUrl) || centralUrl !== central || !centralPublicKey || !serviceKey ||
      centralPublicKey === serviceKey || (split && (!destinationPublicKey || destinationPublicKey === serviceKey ||
      destinationPublicKey === centralPublicKey))) return null;
  const writes = read((company === 'thawabet' ? 'COMPANY' : prefix) + '_WORKSPACE_WRITES_ENABLED');
  return {centralUrl, centralPublicKey, databaseUrl, serviceKey, destinationPublicKey,
    allowWrites: split ? writes === 'true' : writes !== 'false',
    allowInternalReactions: read('COMPANY_CHAT_INTERNAL_REACTIONS_ENABLED') === 'true'};
}

export async function handleAssignedDocument(company: Agency, request:Request,config:{centralUrl:string;centralPublicKey:string;databaseUrl:string;serviceKey:string;destinationPublicKey?:string},transport:typeof fetch=fetch){
 const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization'}});
 if(request.method!=='GET')return reply({error:'METHOD_NOT_ALLOWED'},405);
 const q=new URL(request.url).searchParams,id=q.get('id'),field=q.get('field'),authorization=request.headers.get('authorization')||'';
 if([...q.keys()].some(k=>!['view','id','field'].includes(k)||q.getAll(k).length!==1)||q.get('view')!=='operations-document'||!id||!/^[1-9]\d{0,15}$/.test(id)||!Number.isSafeInteger(Number(id))||!['passport_scan','person_photo'].includes(field||''))return reply({error:'INVALID_DOCUMENT'},400);
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(authorization)||authorization.length>10000)return reply({error:'SIGN_IN_REQUIRED'},401);
 const origin='https://qxuxaymcsrjpzjserwzd.supabase.co',uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
 if(config.centralUrl!==origin||!validDestination(company, config.databaseUrl)||!config.centralPublicKey||!config.serviceKey)return reply({error:'SERVICE_UNAVAILABLE'},503);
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
  const objectPath=`/object/sign/${bucket}/${document.path}`;
  const signed=await transport(`${config.databaseUrl}/storage/v1${objectPath}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:300}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!signed.ok)return reply({error:'DOCUMENT_UNAVAILABLE'},503);
  const result=await signed.json();if(typeof result?.signedURL!=='string')return reply({error:'DOCUMENT_UNAVAILABLE'},503);
  const url=new URL(config.databaseUrl+'/storage/v1'+result.signedURL);
  if(url.origin!==config.databaseUrl||url.pathname!=='/storage/v1'+objectPath||url.username||url.password||url.hash||[...url.searchParams.keys()].some(k=>k!=='token')||url.searchParams.getAll('token').length!==1||!url.searchParams.get('token'))return reply({error:'DOCUMENT_UNAVAILABLE'},503);
  return reply({url:url.href});
 }catch{return reply({error:'DOCUMENT_UNAVAILABLE'},503);}
}


type ProjectCompany = Agency | 'ayman';
type WorkspaceConfig = {
  centralOnly?: boolean;
  centralUrl: string;
  centralPublicKey: string;
  databaseUrl: string;
  destinationPublicKey: string;
  serviceKey: string;
  allowWrites: boolean;
  allowInternalReactions: boolean;
};

/** A centrally deployed workspace may opt into exactly its pinned data project. */
export function workspaceDestination(company: ProjectCompany, config: WorkspaceConfig | null, read: (name: string) => string | undefined) {
  if (!config) return null;
  const architecture = read('PROBASHLINK_DATABASE_MODE');
  if (architecture !== undefined) {
    if (architecture !== 'central' || config.centralUrl !== central || config.databaseUrl !== central ||
        read('SUPABASE_URL') !== central) return null;
    return {...config,centralOnly:true,allowWrites:config.allowWrites && read('PROBASHLINK_CENTRAL_WRITES_ENABLED') === 'true'};
  }
  const prefix = company.toUpperCase();
  const mode = read(prefix + '_WORKSPACE_DATA_MODE');
  const url = read(prefix + '_DATA_URL');
  const publicKey = read(prefix + '_DATA_PUBLIC_KEY');
  const serviceKey = read(prefix + '_DATA_SERVICE_ROLE_KEY');
  const writes = read(prefix + '_DATA_WRITES_ENABLED');
  if ([mode,url,publicKey,serviceKey,writes].every(value => value === undefined)) return config;
  const target = company === 'ayman' ? 'https://xwrkcgiqbeksczvwqgux.supabase.co' : destinations[company];
  if (mode !== 'destination' || config.centralUrl !== central || config.databaseUrl !== central ||
      url !== target || !publicKey?.trim() || !serviceKey?.trim() || publicKey === serviceKey ||
      [config.centralPublicKey,config.destinationPublicKey,config.serviceKey].some(key => key === serviceKey || key === publicKey)) return null;
  return {...config, databaseUrl: url, destinationPublicKey: publicKey, serviceKey,
    allowWrites: writes === 'true'};
}

export function workspaceTransport(config: WorkspaceConfig, transport: typeof fetch = fetch): typeof fetch {
  if (!config.centralOnly && config.databaseUrl === config.centralUrl) return transport;
  return (input, init) => {
    const target = new URL(input instanceof Request ? input.url : input.toString());
    if (config.centralOnly && (target.origin !== central || target.username || target.password)) throw Error('DESTINATION_MISMATCH');
    const requestHeaders = init && 'headers' in init ? init.headers : undefined;
    const headers = new Headers(requestHeaders ?? (input instanceof Request ? input.headers : undefined));
    const serviceBearer = headers.get('authorization') === 'Bearer ' + config.serviceKey;
    if (headers.get('apikey') === config.serviceKey || serviceBearer) {
      if (target.origin !== config.databaseUrl) throw Error('DESTINATION_MISMATCH');
      // Supabase secret API keys are opaque. Only legacy service JWTs are Bearer tokens.
      if (serviceBearer && config.serviceKey.startsWith('sb_secret_')) headers.delete('authorization');
      return transport(input,{...init,headers,redirect:'error'});
    }
    return transport(input,config.centralOnly ? {...init,redirect:'error'} : init);
  };
}

type UserGrant = {role: string; staff: string; organization: string; username: string; name: string};
const hasActorNames = (profile: {name?: unknown; username?: unknown}): boolean =>
  typeof profile.name === 'string' && !!profile.name.trim() &&
  typeof profile.username === 'string' && !!profile.username.trim();

/** Cross-project reads and writes require independent user-scoped grants before privileged RPCs run. */
export async function splitWorkspaceAccess(company: ProjectCompany, req: Request, cfg: WorkspaceConfig, transport: typeof fetch = fetch): Promise<Response | null> {
  const deny = (status: number) => Response.json({error: status === 503 ? 'WORKSPACE_UNAVAILABLE' : 'ACCESS_DENIED'}, {status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization'}});
  if (cfg.centralOnly && !['GET','HEAD','OPTIONS'].includes(req.method)) {
    if (!cfg.allowWrites) return deny(403);
    const view = new URL(req.url).searchParams.get('view');
    // Historical conversations have no verified link to each marketplace inquiry.
    // Their legacy owner/create/sender actions cannot replace the central assignment authority.
    if (view === 'lead-chat' || view === 'customer' || view === 'lead-update') return deny(403);
    if (view === null || view === 'lead-center') {
      const command = await req.clone().json().catch(()=>null);
      if (!command || (view === null ? command.action !== 'workflow.update' : command.action !== 'call-outcome')) return deny(403);
    }
  }
  if (cfg.databaseUrl === cfg.centralUrl) return null;
  const authorization = req.headers.get('authorization') || '';
  if (!/^Bearer [a-zA-Z0-9._-]{1,9993}$/.test(authorization) || authorization === 'Bearer ' + cfg.serviceKey) return deny(401);
  if (!cfg.allowWrites && !['GET','HEAD','OPTIONS'].includes(req.method)) return deny(403);
  const target = company === 'ayman' ? 'https://xwrkcgiqbeksczvwqgux.supabase.co' : destinations[company];
  if (cfg.centralUrl !== central || cfg.databaseUrl !== target || !cfg.destinationPublicKey) return deny(503);
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const headers = (key: string) => ({apikey:key,Authorization:authorization,'Content-Type':'application/json'});
  async function grant(origin: string, key: string, sub: string): Promise<UserGrant | null> {
    const rpc = (name: string, args: object) => transport(origin + '/rest/v1/rpc/' + name,
      {method:'POST',headers:headers(key),body:JSON.stringify(args),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
    const response = await rpc('app_my_' + company + '_access', {});
    if (!response.ok && response.status !== 403) return null;
    const member = response.ok ? await response.json() : null;
    if (member !== null) {
      const id = member.id;
      // The existing access RPCs return staff IDs as text and a company-specific owner alias.
      const knownId = (Number.isSafeInteger(id) && id > 0) ||
        (typeof id === 'string' && (/^[1-9][0-9]{0,18}$/.test(id) || uuid.test(id) || (member.role === 'owner' && id === company+'-owner')));
      if (member.company !== company || !['owner','admin','staff','hr','operations'].includes(member.role) || !knownId || !hasActorNames(member)) return null;
      return {role:member.role, staff:String(member.id), organization:'', username:member.username, name:member.name};
    }
    const master = await rpc('app_master_company_access',{p_company:company});
    if (!master.ok) return null;
    const g = await master.json();
    if (g?.company !== company || g.role !== 'owner' || g.master !== true || g.identityScope !== 'management' ||
        g.authUserId !== sub || !uuid.test(g.organizationId) || !Number.isSafeInteger(g.staffId) || g.staffId <= 0 || g.staffId===7 || !hasActorNames(g)) return null;
    return {role:'delegated-owner', staff:String(g.staffId), organization:g.organizationId, username:g.username, name:g.name};
  }
  try {
    const res = await transport(cfg.centralUrl+'/auth/v1/user',{headers:headers(cfg.centralPublicKey),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
    if (!res.ok) return deny(res.status===401||res.status===403?401:503);
    const user = await res.json();
    if (!uuid.test(user.id) || !user.email_confirmed_at) return deny(401);
    const centralGrant = await grant(cfg.centralUrl,cfg.centralPublicKey,user.id);
    if (!centralGrant) return deny(403);
    const destGrant = await grant(cfg.databaseUrl,cfg.destinationPublicKey,user.id);
    if (!destGrant || destGrant.staff!==centralGrant.staff || destGrant.role!==centralGrant.role || destGrant.organization!==centralGrant.organization ||
        destGrant.username!==centralGrant.username || destGrant.name!==centralGrant.name) return deny(403);
    // A copied membership or coincident staff ID cannot establish the reviewed tenant binding.
    const verified = await transport(cfg.databaseUrl + '/rest/v1/rpc/company_business_binding', {
      method:'POST',headers:headers(cfg.destinationPublicKey),body:JSON.stringify({p_company:company}),
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)
    });
    if (!verified.ok) return deny(verified.status === 401 || verified.status === 403 ? 403 : 503);
    const binding = await verified.json();
    const delegated = centralGrant.role === 'delegated-owner';
    if (!binding || binding.subject !== user.id || binding.company !== company ||
        binding.project_ref !== new URL(target).hostname.split('.')[0] ||
        binding.identity_scope !== (delegated ? 'management' : 'company') ||
        binding.company_role !== (delegated ? 'owner' : centralGrant.role) ||
        binding.central_staff !== centralGrant.staff || binding.target_staff !== destGrant.staff ||
        (delegated && (binding.central_org !== centralGrant.organization || binding.target_org !== destGrant.organization))) return deny(403);
    return null;
  } catch { return deny(503); }
}

/** RPCs return raw Storage keys. Encode each segment, retaining legitimate Unicode and spaces. */
export function storageObjectPath(value: unknown): string {
  if (typeof value !== 'string' || value.length > 1024) throw Error('DOCUMENT_UNAVAILABLE');
  const segments = value.split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..' ||
      [...segment].some(character => character.charCodeAt(0) < 32 || character === '\\'))) throw Error('DOCUMENT_UNAVAILABLE');
  return segments.map(encodeURIComponent).join('/');
}

export function signedStorageObject(origin: string, relative: unknown, authorizedPath: string): string {
  if (typeof relative !== 'string') throw Error('DOCUMENT_UNAVAILABLE');
  const url = new URL(origin + '/storage/v1' + relative);
  if (url.origin !== origin || url.pathname !== '/storage/v1' + authorizedPath || url.hash ||
      url.username || url.password || url.searchParams.size !== 1 || !url.searchParams.get('token')) throw Error('DOCUMENT_UNAVAILABLE');
  return url.href;
}
