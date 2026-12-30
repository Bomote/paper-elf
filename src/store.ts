import { readFileSync, writeFileSync, renameSync } from "node:fs";
import type { Analysis } from "./analyze.ts";
import type { Report } from "./checks.ts";
import type { Route, Gift } from "./route.ts";
import type { Investigation } from "./investigate.ts";

export type Doc = { fileId: string; name: string; status: "working" | "processed" | "unreadable" | "failed"; stage?: string; investigation?: Investigation; seenBefore?: string[]; report?: Report; route?: Route; gift?: Gift; error?: string; result?: Analysis };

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
