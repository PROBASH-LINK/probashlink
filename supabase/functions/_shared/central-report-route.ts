const centralOrigin = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
type WorkspaceSlug = 'company-workspace' | 'srp-workspace' | 'ayman-workspace';
type Settings = (name: string) => string | undefined;

export function serveWorkspaceWithCentralReport(
  slug: WorkspaceSlug,
  workspace: (request: Request, read: Settings) => Promise<Response>,
) {
  const read: Settings = name => Deno.env.get(name);
  const reportSettings: Settings = name => {
    if (name === 'PROBASHLINK_DATABASE_MODE') return 'central';
    if (name === 'PROBASHLINK_CENTRAL_WRITES_ENABLED') return 'false';
    return read(name);
  };
  Deno.serve(request => {
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.search !== '?report=1' ||
        (url.pathname !== '/' + slug && url.pathname !== '/functions/v1/' + slug) ||
        read('SUPABASE_URL') !== centralOrigin) {
      return workspace(request, read);
    }
    const mode = read('PROBASHLINK_DATABASE_MODE');
    const readMode = read('PROBASHLINK_DASHBOARD_READ_MODE');
    if ((mode !== undefined && mode !== 'central') ||
        (readMode !== undefined && (readMode !== 'central-read-only' || mode !== undefined))) {
      return Response.json({error:'CENTRAL_WORKSPACE_NOT_CONFIGURED'}, {
        status:503, headers:{'Cache-Control':'private, no-store',Vary:'Authorization'},
      });
    }
    return workspace(request, reportSettings);
  });
}
