"""Build consent-only human reply patches and exact rollback archives from reviewed Studio downloads."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
PINS = {
    "company-whatsapp": {
        "member": "src/handler.ts",
        "parts": {
            "src/index.ts": "3c0a43b20c4843b2f74e591e94400a63e615aab7f6e3b728f279036df3ca63f8",
            "src/reactions.ts": "db97fae045939b2fe739609c2ada54436fe41b6ec1ee697ec319f8e33c23d994",
            "company-workspace/handler.ts": "618e4ef94d8c16cc914bd6cf7ec52170be1d201f24d545a8d054a9ccdf8906e4",
            "src/attachments.ts": "93aa16d9fd1adcabb5f0bdacb1be6071541b65c726efc8e4e1689c42922457d0",
            "src/media.ts": "330462d7a436b031b041e263539c056c7dcd728cc3b4c26925557f03e87e6234",
            "src/handler.ts": "2d27d4b3245c7434ab4270d3e3e3ddbe2f8678b05d3e778119bae420573b63b6",
            "src/protocol.ts": "6b31b3ff0d1403c755f6b0efe3acf6c6c35ce17ad5845e80fcf463abfa8f7f86"
        }
    },
    "ayman-whatsapp": {
        "member": "index.ts",
        "parts": {
            "index.ts": "9db502252003bc7d73002269c282bb99a743d1ed81ebc8478570d573f8e99449",
            "protocol.ts": "1925df66d71403fed6263dfbce7b07842209af4178f04990d823d7876d5fbacf"
        }
    },
    "mahmuda-whatsapp": {
        "member": "index.ts",
        "parts": {
            "index.ts": "453909fe02c33170bdb43bd91d9c77725a1f909f622daa135dfd78cbb7eecb9e",
            "protocol.ts": "5c600e64ebe535ac6731b69cdb2757f9fa39ed08465bd9de9b81e109df43346c"
        }
    },
    "srp-whatsapp": {
        "member": "index.ts",
        "parts": {
            "index.ts": "cec51008dd99f242cdb93f34db37c1110238388c399253468e328efe30f75e05"
        }
    }
}

def digest(data):
    return hashlib.sha256(data).hexdigest()


def patch(part, company, helper):
    # The entrypoints, signed inbound parser, HMAC, worker auth, provider calls and completion code
    # stay byte-identical. Only the immediate pre-Graph authorization is inserted.
    pattern = ("  if(claim.account!==c.account)throw Error('CHANNEL_MISMATCH');"
               if company == "thawabet" else
               '      if (claim.account !== c2.account) throw Error("CHANNEL_MISMATCH");')
    if part.count(pattern) != 1:
        raise ValueError("Expected exactly one existing native text sender")
    account = "c.account" if company == "thawabet" else "c2.account"
    prefix = "company_whatsapp" if company == "thawabet" else company + "_company_whatsapp"
    block = f"""
  if (!await nativeTextMayDispatch({{centralUrl:config.centralUrl,publicKey:config.centralPublicKey,
    authorization:request.headers.get('authorization')||'',company:'{company}',conversation:input.conversationId,
    requestId:input.requestId,account:{account},peer:claim.to,body:input.body.trim()}},transport)) {{
    await rpc('{prefix}_complete',{{p_request_id:input.requestId,p_state:'failed',p_provider_id:null,p_error:'DISPATCH_NOT_AUTHORIZED'}});
    return reply({{company:'{company}',error:'ACCESS_DENIED'}},403);
  }}"""
    return part.replace(pattern, pattern + block) + "\n" + helper.replace("export async function nativeTextMayDispatch", "async function nativeTextMayDispatch")


def prepare(sources, output):
    helper = (ROOT / "supabase/functions/company-messenger/company-whatsapp/native-text-dispatch.ts").read_text()
    inputs = {}
    for slug, pin in PINS.items():
        with ZipFile(sources / (slug + ".zip")) as z:
            parts = {n: z.read(n) for n in z.namelist()}
            if len(parts) != len(z.infolist()) or {n:digest(v) for n,v in parts.items()} != pin["parts"]:
                raise ValueError("Unreviewed source or companion change in " + slug)
            name = pin["member"]
            company = "thawabet" if slug == "company-whatsapp" else slug.split("-")[0]
            parts[name] = patch(parts[name].decode(), company, helper).encode()
            inputs[slug] = parts
    output.mkdir(mode=0o700, parents=True, exist_ok=False)
    manifest = {}
    for slug, parts in inputs.items():
        rollback = output / (slug + ".rollback.zip")
        shutil.copyfile(sources / (slug + ".zip"), rollback)
        with ZipFile(sources / (slug + ".zip")) as original, ZipFile(output / (slug + ".zip"), "x") as final:
            for entry in original.infolist():
                final.writestr(entry, parts[entry.filename])
        member = PINS[slug]["member"]
        manifest[slug] = {"member":member,"previous":PINS[slug]["parts"][member],"candidate":digest(parts[member]),
                          "rollback_archive":digest(rollback.read_bytes())}
    print(json.dumps(manifest, indent=2))

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources",type=Path)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    prepare(args.sources, args.output)
