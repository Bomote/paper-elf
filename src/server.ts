import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { listFiles, download, upload, type BoxFile } from "./box.ts";
import { analyze, MIME } from "./analyze.ts";
import { load, save, type Doc } from "./store.ts";
import { runChecks } from "./checks.ts";
import { route, wrapGift } from "./route.ts";
import { investigate, seenBefore, verdict, speak } from "./investigate.ts";

const { BOX_FOLDER_ID, APP_KEY, PORT = "8080" } = process.env;
if (!BOX_FOLDER_ID || !APP_KEY) throw new Error("Set BOX_FOLDER_ID and APP_KEY");

const sample: Doc = {
  fileId: "sample", name: "Sample - North Pole Prize Notice.txt", status: "processed",
  result: {
    readable: true, scam: true, category: "money", sender: "North Pole Prize Office",
    type: "Prize notice", amount: "$50", contacts: [], draftReply: null,
    summary: "A fictional prize office wants a gift card code before it releases your prize.",
    actions: [{ task: "Verify the prize independently before sharing anything", due: "2027-01-01",
      quote: "Claim by January 1, 2027." }],
    warnings: [{ reason: "A gift card code gives the recipient access to the money.",
      quote: "Send a $50 gift card code to unlock your prize.",
      verify: "Look up the organiser independently and ask whether the contest exists." }],
  },
  report: { standard: "Payment method and deadline", checks: [
    { item: "Payment method", result: "fail", note: "Do not share the code.", quote: "Send a $50 gift card code to unlock your prize." },
    { item: "Deadline", result: "pass", note: "The letter gives a date.", quote: "Claim by January 1, 2027." },
  ] },
  investigation: { clues: [{ status: "unconfirmed", source: null, finding: "The sample uses a fictional sender. No live lookup was performed." }] },
};
sample.route = route(sample.result!, sample.report, sample.investigation);

const mimeOf = (name: string) => MIME[name.split(".").pop()!.toLowerCase()];
let files: BoxFile[] = [];
let busy: string | null = null; // ID of the file being examined

// Only runs for a file the person picked.
async function examine(f: BoxFile, criteria: string) {
  const doc: Doc = { fileId: f.id, name: f.name, status: "working" };
  const stage = (s: string) => save(Object.assign(doc, { stage: s }));
  try {
    if (f.size > 10_000_000) throw new Error("File is over 10 MB");
    stage("Reading your document");
    const mime = mimeOf(f.name);
    const file = await download(f.id);
    doc.result = await analyze(file, mime);
    doc.seenBefore = seenBefore(doc.result.contacts, Object.values(load()).filter((d) => d.fileId !== f.id));
    if (doc.result.readable) {
      stage("Running checks");
      doc.report = await runChecks(file, mime, doc.result, criteria);
      if (doc.result.category === "money" || doc.result.warnings.length)
        doc.investigation = await investigate(doc.result, stage).catch(() => ({
          clues: [{ status: "unconfirmed" as const, source: null, finding: "Web verification unavailable. Check the sender independently." }],
        }));
    }
    doc.route = route(doc.result, doc.report, doc.investigation);
    if (doc.route === "workshop") {
      stage("Santa is wrapping your present");
      doc.gift = await wrapGift(file, mime, doc.result, doc.report!).catch(() => undefined);
    }
    doc.status = doc.result.readable ? "processed" : "unreadable";
  } catch (e) {
    Object.assign(doc, { status: "failed", error: (e as Error).message });
  }
  save(Object.assign(doc, { stage: undefined }));
}

createServer(async (req, res) => {
  const send = (code: number, body: string, type = "application/json") =>
    res.writeHead(code, { "content-type": type }).end(body);
  try {
    const url = new URL(req.url!, "http://x");
    const id = url.searchParams.get("id") ?? "";
    if (req.method === "GET" && url.pathname === "/") return send(200, readFileSync("public/index.html", "utf8"), "text/html; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/api/sample") return send(200, JSON.stringify(sample));
    if (req.method === "GET" && ["/swash.woff2", "/nunito.woff2"].includes(url.pathname))
      return res.writeHead(200, { "content-type": "font/woff2" }).end(readFileSync("public" + url.pathname));
    res.setHeader("Cache-Control", "no-store");
    if (req.headers["x-app-key"] !== APP_KEY) return send(401, '{"error":"Wrong access key. Reload and try again."}');
    if (req.method === "POST" && url.pathname === "/api/speak") {
      const doc = load()[id];
      if (!doc?.result) return send(404, '{"error":"Examine this file first"}');
      return res.writeHead(200, { "content-type": "audio/mpeg" }).end(await speak(verdict(doc)));
    }
    if (req.method === "POST" && url.pathname === "/api/upload") {
      const name = (url.searchParams.get("name") ?? "").replace(/[\\/]/g, "_").slice(-100);
      if (!mimeOf(name)) return send(400, '{"error":"Upload a PDF, PNG, JPG, WEBP or TXT file"}');
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        if ((size += chunk.length) > 10_000_000) return send(413, '{"error":"File is over 10 MB"}');
        chunks.push(chunk);
      }
      // The timestamp stops Box rejecting a repeated name.
      if (!size) return send(400, '{"error":"Choose a nonempty file"}');
      const newId = await upload(BOX_FOLDER_ID!, `${Date.now()}-${name}`, Buffer.concat(chunks));
      files = await listFiles(BOX_FOLDER_ID!);
      return send(200, JSON.stringify({ id: newId }));
    }
    if (req.method === "POST" && url.pathname === "/api/examine") {
      let body = "";
      for await (const chunk of req) if ((body += chunk).length > 20_000) return send(413, '{"error":"That standard is too long"}');
      const criteria = String(JSON.parse(body || "{}").criteria ?? "").slice(0, 4000);
      const file = files.find((f) => f.id === id);
      if (!file || !mimeOf(file.name)) return send(400, '{"error":"Choose a supported file from the list"}');
      if (busy) return send(409, '{"error":"The elf is busy with another file"}');
      busy = id;
      void examine(file, criteria).catch(console.error).finally(() => { busy = null; });
    } else if (req.method !== "GET" || url.pathname !== "/api/docs") return send(404, '{"error":"Not found"}');
    else if (!busy) files = await listFiles(BOX_FOLDER_ID!);
    const seen = load();
    send(200, JSON.stringify({ busy, files: files.map((f) => ({ id: f.id, name: f.name, supported: !!mimeOf(f.name), doc: seen[f.id] })) }));
  } catch (e) {
    console.error(e);
    send(500, JSON.stringify({ error: "Request failed. Check your Box connection and try again." }));
  }
}).listen(Number(PORT), () => console.log(`Paper Elf on :${PORT}`));
