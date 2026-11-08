import { accessFailure } from '@/lib/security/access';
import { privateHeaders, readJson } from '@/lib/security/http';
import { requireAiOwner } from '@/lib/ai-center/server';
import { runCommand } from '@/lib/ai-center/command-server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;
export async function POST(request:Request) {
  try {
    const context=await requireAiOwner(request);
    const body=await readJson(request,80_000);
    return Response.json(await runCommand(context,request,body),{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
