import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const sql = async name => (await readFile(new URL('../../supabase/proposed/' + name + '.sql', import.meta.url),'utf8')).replaceAll('\r\n','\n');

export async function centralReleaseSql() {
  const [routing, guard, activation] = await Promise.all(['official-whatsapp-automatic-routing',
    'official-whatsapp-routing-release-guard','official-whatsapp-routing-activation'].map(sql));
  const start = routing.indexOf('begin;\n');
  // The optional campaign reporting API is outside this production activation.
  const end = routing.indexOf('create function public.app_master_wa_campaign_quality(');
  if (start < 0 || end <= start) throw Error('Unexpected routing package boundaries');
  return ['-- PROBASH LINK Central official WhatsApp routing','begin;',guard,routing.slice(start+7,end),
    'update lead_routing.official_wa_release_baseline set installed_allocator=md5(pg_get_functiondef(\'lead_routing.assign_pending(bigint,text)\'::regprocedure)) where installed_allocator is null;',
    activation,'commit;',''].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.stdout.write(await centralReleaseSql());
