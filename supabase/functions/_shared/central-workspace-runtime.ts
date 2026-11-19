const centralProject = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
type ReadSetting = (name: string) => string | undefined;
type WorkspaceRequest = (request: Request, read: ReadSetting) => Promise<Response>;

// This finite set is the staging contract for Today, Report, Leads and Chats.
// The existing handlers still resolve the session, membership, ownership and values.
const stagedQueries = new Map<string, readonly string[]>([
  ['lead-inbox', ['page','status','search','country','lead_status','id','history']],
  ['chat-inbox', ['q','channel','inbox','staff','stage','cursor','limit','conversation']],
  ['chat', ['conversation','before','before_id']],
  ['chat-context', ['conversation']],
  ['chat-receipts', ['conversation','ids']],
  ['lead-chat', ['id']],
]);

function isDashboardRead(request: Request) {
  if (request.method !== 'GET') return false;
  const q = new URL(request.url).searchParams;
  if (q.size === 0 || (q.size === 1 && q.get('report') === '1')) return true;
  const view = q.get('view');
  const allowed = view === null ? undefined : stagedQueries.get(view);
  if (!allowed) return false;
  if (view === 'lead-chat' && !/^[1-9][0-9]{0,14}$/.test(q.get('id') ?? '')) return false;
  return [...q.keys()].every(key => (key === 'view' || allowed.includes(key)) && q.getAll(key).length === 1);
}

/** Only the four Central alias entry modules call this bootstrap. */
export function serveCentralWorkspace(handler: WorkspaceRequest) {
  const read: ReadSetting = key => Deno.env.get(key);
  const mode = read('PROBASHLINK_DATABASE_MODE');
  const readMode = read('PROBASHLINK_DASHBOARD_READ_MODE');
  if (read('SUPABASE_URL') !== centralProject || (mode !== undefined && mode !== 'central') ||
      (readMode !== undefined && (readMode !== 'central-read-only' || mode !== undefined))) {
    throw new Error('CENTRAL_WORKSPACE_NOT_CONFIGURED');
  }
  // Bind the adapter to Central in this closure, independently of the legacy function.
  // Staged reads ignore even a previously configured write switch.
  const aliasSetting: ReadSetting = key => {
    if (key === 'PROBASHLINK_DATABASE_MODE') return 'central';
    if (mode === undefined && key === 'PROBASHLINK_CENTRAL_WRITES_ENABLED') return 'false';
    return read(key);
  };
  Deno.serve(request => {
    if (mode === undefined && !isDashboardRead(request)) {
      return Response.json({error:'CENTRAL_DASHBOARD_READ_ONLY'}, {
        status:403, headers:{'Cache-Control':'private, no-store',Vary:'Authorization'},
      });
    }
    return handler(request,aliasSetting);
  });
}
