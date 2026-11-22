import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Dashboard exports the live function as one file, including independent
// setup-only and template handlers. Keep those deployed handlers byte-for-byte.
const hostedDigest = '7622d1dc2c6d04882d986d31779d4348546343fee1a769b87dab2fa05270af18';
const hash = value => createHash('sha256').update(value).digest('hex');

export function prepareHostedStaffReplies(source) {
  if (hash(source) !== hostedDigest) throw Error('Unexpected hosted marketplace-channel source');
  let result = source;
  function replaceOnce(before, after) {
    if (result.split(before).length !== 2) throw Error('Hosted Staff Reply anchor differs');
    result = result.replace(before, () => after);
  }

  replaceOnce('              await authorize();', `              await authorize();
              if (await rpc("app_marketplace_staff_can_dispatch", {
                p_id: inquiry.id, p_key: key, p_route: "whatsapp", p_recipient: recipient
              }, bearer) !== true) throw Error("STAFF_DISPATCH_DENIED");`);

  replaceOnce(`  const saved = await ctx.rpc("app_routing_finish_reply", {
    p_key: key,
    p_provider: provider
  });`, `  const saved = provider
    ? await ctx.rpc("app_phase4_finish_staff_reply", {
        p_route: "whatsapp", p_key: key, p_provider: provider, p_accepted_at: new Date().toISOString()
      })
    : await ctx.rpc("app_routing_finish_reply", {p_key: key, p_provider: null});`);

  replaceOnce('await rpc("app_marketplace_contact_available", {p_agency: owner.agency, p_id: input.id}, bearer) !== true) throw Error("CONTACT_EXPIRED");',
    `await rpc("app_marketplace_contact_available", {p_agency: owner.agency, p_id: input.id}, bearer) !== true) throw Error("CONTACT_EXPIRED");
            if (await rpc("app_marketplace_staff_can_dispatch", {
              p_id: input.id, p_key: input.request_id, p_route: "linked_whatsapp", p_recipient: attempt.recipient
            }, bearer) !== true) throw Error("STAFF_DISPATCH_DENIED");`);
  replaceOnce('        const saved = await rpc(ledger + "_finish", { p_key: input.request_id, p_provider: provider });',
    `        const saved = provider && linked
          ? await rpc("app_phase4_finish_staff_reply", {
              p_route: "linked_whatsapp", p_key: input.request_id, p_provider: provider, p_accepted_at: new Date().toISOString()
            })
          : await rpc(ledger + "_finish", {p_key: input.request_id, p_provider: provider});`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [input,output] = process.argv.slice(2);
  if (!input || !output || resolve(input) === resolve(output)) throw Error('Expected separate original and output paths');
  const patched = prepareHostedStaffReplies(await readFile(input,'utf8'));
  await writeFile(output,patched,{mode:0o600,flag:'wx'});
  console.log(hash(patched));
}
