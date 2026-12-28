import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { listFiles, download } from "./box.ts";
import { analyze, MIME } from "./analyze.ts";
import { load, save } from "./store.ts";

const { BOX_FOLDER_ID, APP_KEY, PORT = "8080", CHECK_MINUTES = "0" } = process.env;
if (!BOX_FOLDER_ID || !APP_KEY) throw new Error("Set BOX_FOLDER_ID and APP_KEY");

let running: Promise<void> | null = null;

async function checkFolder() {
  const seen = load();
  for (const f of await listFiles(BOX_FOLDER_ID!)) {
    const old = seen[f.id];
    if (old && old.status !== "failed") continue;
    const base = { fileId: f.id, name: f.name };
    try {
      const mime = MIME[f.name.split(".").pop()!.toLowerCase()];
      if (!mime) throw new Error("Only PDF, PNG, JPG and WEBP are supported");
      if (f.size > 10_000_000) throw new Error("File is over 10 MB");
      const result = await analyze(await download(f.id), mime);
      save({ ...base, status: result.readable ? "processed" : "unreadable", result });
    } catch (e) {
      save({ ...base, status: "failed", error: (e as Error).message });
    }
  }
}
// One check at a time, so a file is never processed twice.
const check = () => (running ??= checkFolder().finally(() => (running = null)));

createServer(async (req, res) => {
  const send = (code: number, body: string, type = "application/json") =>
    res.writeHead(code, { "content-type": type }).end(body);
  try {
    if (req.method === "GET" && req.url === "/") return send(200, readFileSync("public/index.html", "utf8"), "text/html; charset=utf-8");
    if (req.headers["x-app-key"] !== APP_KEY) return send(401, '{"error":"Wrong access key"}');
    if (req.method === "POST" && req.url === "/api/check") await check();
    else if (req.url !== "/api/docs") return send(404, '{"error":"Not found"}');
    send(200, JSON.stringify(Object.values(load())));
  } catch (e) {
    console.error(e);
    send(500, JSON.stringify({ error: (e as Error).message }));
  }
}).listen(Number(PORT), () => console.log(`Paper Elf on :${PORT}`));

if (Number(CHECK_MINUTES) > 0) setInterval(() => check().catch(console.error), Number(CHECK_MINUTES) * 60_000);
