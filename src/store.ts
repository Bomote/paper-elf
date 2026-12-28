import { readFileSync, writeFileSync, renameSync } from "node:fs";
import type { Analysis } from "./analyze.ts";

export type Doc = { fileId: string; name: string; status: "processed" | "unreadable" | "failed"; error?: string; result?: Analysis };

const PATH = process.env.DATA_FILE ?? "data.json";

export function load(): Record<string, Doc> {
  try { return JSON.parse(readFileSync(PATH, "utf8")); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return {}; throw e; }
}

export function save(doc: Doc) {
  const all = { ...load(), [doc.fileId]: doc };
  writeFileSync(PATH + ".tmp", JSON.stringify(all, null, 2));
  renameSync(PATH + ".tmp", PATH);
}
