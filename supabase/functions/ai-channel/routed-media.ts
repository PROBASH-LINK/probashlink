import { centralCommunication } from '../marketplace-channel/mode.ts';
import { MAX_CHAT_MEDIA, checkedMediaUrl, mediaHeaders } from "./chat-media.ts";
import { routingTarget } from "./routed-target.ts";

type Owner = { subject: string; agency: string; version: number };
type File = { id: string; filename?: string; type: string; sha256?: string };
type Dependencies = {
  env: (name: string) => string | undefined;
  identity: (id: string) => Promise<Owner | null>;
  visible: (ref: string, key: string, args: Record<string, unknown>) => Promise<unknown>;
  descriptor: (args: Record<string, unknown>) => Promise<File | null>;
  download: (id: string) => Promise<{ mime: string; bytes: Uint8Array<ArrayBuffer> }>;
};

export async function readRoutedMedia(query: URLSearchParams, ctx: Dependencies) {
  const id = query.get("id"), event = query.get("event"), agency = query.get("company");
  if (!id || !/^[1-9]\d{0,17}$/.test(id) || !event || event.length > 500 || !agency ||
      [...query.keys()].length !== 3 || !["id", "event", "company"].every(k => query.has(k))) return null;
  const grant = async () => {
    const owner = await ctx.identity(id);
    if (!owner || owner.agency !== agency || !Number.isSafeInteger(owner.version) || owner.version < 1) return null;
    const args = {p_subject:owner.subject,p_agency:agency,p_id:id,p_version:owner.version,p_event:event};
    if(!centralCommunication(ctx.env)){
      const target = routingTarget(owner.agency,ctx.env);
      if (await ctx.visible(target.ref,target.key,{...args,p_ref:target.ref}) !== true) return null;
    }
    const file = await ctx.descriptor(args);
    if (!file || !/^\d{5,40}$/.test(file.id) || !file.sha256) return null;
    return {owner,file};
  };
  const first = await grant();
  if (!first) return null;
  const {bytes,mime} = await ctx.download(first.file.id);
  if (bytes.byteLength > MAX_CHAT_MEDIA) throw Error("MEDIA_TOO_LARGE");
  const headers = mediaHeaders(mime,first.file.filename);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  const hex = Array.from(hash,n=>n.toString(16).padStart(2,"0")).join("");
  const base64 = btoa(String.fromCharCode(...hash));
  const matchesDigest = (expected?: string) => typeof expected === "string" &&
    (expected.toLowerCase() === hex || expected === base64);
  if (!matchesDigest(first.file.sha256)) throw Error("MEDIA_INTEGRITY_FAILED");
  // The fetch can take seconds. Recheck both stores before releasing any bytes.
  const final = await grant();
  if (!final || final.owner.subject !== first.owner.subject || final.owner.version !== first.owner.version ||
      final.file.id !== first.file.id || !matchesDigest(final.file.sha256)) return null;
  return new Response(bytes,{headers});
}

export async function downloadBoundMedia(mediaId: string, graph: string, token: string,
  readJson: (url:string,init:RequestInit)=>Promise<{url:string;file_size:number;mime_type:string}>,
  readBytes: (r:Response,limit:number)=>Promise<Uint8Array<ArrayBuffer>>, transport:typeof fetch = fetch) {
  const headers = {Authorization:"Bearer "+token};
  const meta = await readJson(graph+"/"+mediaId+"?phone_number_id=1316430438228100",{headers});
  if (!meta || Number(meta.file_size)>MAX_CHAT_MEDIA) throw Error("MEDIA_UNAVAILABLE");
  const response = await transport(checkedMediaUrl(meta.url),{headers,redirect:"error",signal:AbortSignal.timeout(20000)});
  const mime = (response.headers.get("content-type") || "").split(";")[0];
  if (!response.ok || !mime || mime !== meta.mime_type) throw Error("MEDIA_UNAVAILABLE");
  mediaHeaders(mime,null);
  return {bytes:await readBytes(response,MAX_CHAT_MEDIA),mime};
}
