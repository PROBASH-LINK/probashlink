import 'server-only';
import { validCron } from './secrets';

export function cronFailure(request: Request): Response | null {
  if(!validCron(request,process.env.CRON_SECRET))return Response.json({error:'UNAUTHORIZED'},{status:401,headers:{'Cache-Control':'no-store'}});
  if(process.env.AUTOMATION_ENABLED!=='true')return Response.json({error:'AUTOMATION_DISABLED'},{status:503,headers:{'Cache-Control':'no-store'}});
  return null;
}
