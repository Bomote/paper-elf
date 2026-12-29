import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { listFiles, download } from "./box.ts";
import { analyze, MIME } from "./analyze.ts";
import { load, save, type Doc } from "./store.ts";
import { runChecks } from "./checks.ts";
import { investigate, seenBefore, verdict, speak } from "./investigate.ts";

const { BOX_FOLDER_ID, APP_KEY, PORT = "8080", CHECK_MINUTES = "0" } = process.env;
if (!BOX_FOLDER_ID || !APP_KEY) throw new Error("Set BOX_FOLDER_ID and APP_KEY");

let running: Promise<void> | null = null;

async function checkFolder() {
  const seen = load();
  for (const f of await listFiles(BOX_FOLDER_ID!)) {
    const old = seen[f.id];
    if (old && (old.status === "processed" || old.status === "unreadable")) continue;
    const doc: Doc = { fileId: f.id, name: f.name, status: "working" };
    const stage = (s: string) => save(Object.assign(doc, { stage: s }));
    try {
      const mime = MIME[f.name.split(".").pop()!.toLowerCase()];
      if (!mime) throw new Error("Only PDF, PNG, JPG and WEBP are supported");
      if (f.size > 10_000_000) throw new Error("File is over 10 MB");
      stage("Reading the letter");
      const file = await download(f.id);
      doc.result = await analyze(file, mime);
      doc.seenBefore = seenBefore(doc.result.contacts, Object.values(load()).filter((d) => d.fileId !== f.id));
      if (doc.result.readable) {
        try {
          stage("Running checks");
          doc.report = await runChecks(file, mime, doc.result);
          // Web investigation only where it is relevant.
          if (doc.result.category === "money" || doc.result.warnings.length)
            doc.investigation = await investigate(doc.result, stage);
        } catch (e) { doc.error = "Checks failed: " + (e as Error).message; }
      }
      // A failed investigation keeps the analysis and is retried next time.
      doc.status = !doc.result.readable ? "unreadable" : doc.error ? "failed" : "processed";
    } catch (e) {
      Object.assign(doc, { status: "failed", error: (e as Error).message });
    }
    save(Object.assign(doc, { stage: undefined }));
  }
}
async function recheck(doc: Doc, criteria: string) {
  save(Object.assign(doc, { status: "working", stage: "Checking against your standard", error: undefined }));
  try {
    const mime = MIME[doc.name.split(".").pop()!.toLowerCase()];
    doc.report = await runChecks(await download(doc.fileId), mime, doc.result!, criteria);
  } catch (e) { doc.error = "Check failed: " + (e as Error).message; }
  save(Object.assign(doc, { status: "processed", stage: undefined }));
}
let lastError = "";
// One check at a time, so a file is never processed twice.
const check = () => (running ??= checkFolder()
  .then(() => { lastError = ""; })
  .catch((e) => { console.error(e); lastError = (e as Error).message; })
  .finally(() => { running = null; }));

createServer(async (req, res) => {
  const send = (code: number, body: string, type = "application/json") =>
    res.writeHead(code, { "content-type": type }).end(body);
  try {
    if (req.method === "GET" && req.url === "/") return send(200, readFileSync("public/index.html", "utf8"), "text/html; charset=utf-8");
    if (req.headers["x-app-key"] !== APP_KEY) return send(401, '{"error":"Wrong access key"}');
    const url = new URL(req.url!, "http://x");
    if (req.method === "POST" && url.pathname === "/api/speak") {
      const doc = load()[url.searchParams.get("id") ?? ""];
      if (!doc?.result) return send(404, '{"error":"Not found"}');
      const audio = await speak(verdict(doc));
      return res.writeHead(200, { "content-type": "audio/mpeg" }).end(audio);
    }
    if (req.method === "POST" && url.pathname === "/api/recheck") {
      let body = "";
      for await (const chunk of req) if ((body += chunk).length > 20_000) return send(413, '{"error":"Too long"}');
      const doc = load()[url.searchParams.get("id") ?? ""];
      if (!doc?.result) return send(404, '{"error":"Not found"}');
      if (running) return send(409, '{"error":"The elf is busy. Try again shortly."}');
      const criteria = String(JSON.parse(body).criteria ?? "").slice(0, 4000);
      running = recheck(doc, criteria).finally(() => { running = null; });
    }
    else if (req.method === "POST" && url.pathname === "/api/check") void check();
    else if (url.pathname !== "/api/docs") return send(404, '{"error":"Not found"}');
    send(200, JSON.stringify({ running: !!running, error: lastError, docs: Object.values(load()) }));
  } catch (e) {
    console.error(e);
    send(500, JSON.stringify({ error: (e as Error).message }));
  }
}).listen(Number(PORT), () => console.log(`Paper Elf on :${PORT}`));

if (Number(CHECK_MINUTES) > 0) setInterval(() => void check(), Number(CHECK_MINUTES) * 60_000);
