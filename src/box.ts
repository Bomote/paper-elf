// The Sprites gateway adds the Box credential, so no key lives here.
const base = () => {
  const url = process.env.BOX_GATEWAY;
  if (!url) throw new Error("Set BOX_GATEWAY to your Box connector URL");
  return url.replace(/\/$/, "") + "/2.0";
};

async function get(path: string): Promise<Response> {
  const res = await fetch(base() + path, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Box ${res.status} on ${path}: ${(await res.text()).slice(0, 200)}`);
  return res;
}

export type BoxFile = { id: string; name: string; type: string; size: number };

export async function listFiles(folderId: string): Promise<BoxFile[]> {
  const res = await get(`/folders/${folderId}/items?fields=id,name,type,size&limit=100`);
  const body = (await res.json()) as { entries: BoxFile[] };
  return body.entries.filter((e) => e.type === "file");
}

// fetch follows Box's redirect to the download host automatically.
export async function download(id: string): Promise<Buffer> {
  return Buffer.from(await (await get(`/files/${id}/content`)).arrayBuffer());
}

export async function upload(folderId: string, name: string, data: Buffer): Promise<string> {
  const form = new FormData();
  // Box requires the attributes to come before the file.
  form.append("attributes", JSON.stringify({ name, parent: { id: folderId } }));
  form.append("file", new Blob([new Uint8Array(data)]), name);
  const url = base().replace(/\/2\.0$/, "") + "/upload/files/content";
  const res = await fetch(url, { method: "POST", body: form, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Box upload ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return ((await res.json()) as { entries: { id: string }[] }).entries[0].id;
}
