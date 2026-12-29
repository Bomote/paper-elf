import { test } from "node:test";
import assert from "node:assert/strict";
import { parseClues, seenBefore } from "../src/investigate.ts";

test("drops invented sources", () => {
  const [c] = parseClues('{"clues":[{"finding":"x","status":"mismatch","source":"https://made.up"}]}', new Set());
  assert.deepEqual([c.status, c.source], ["unconfirmed", null]);
});

test("remembers contacts from flagged letters only", () => {
  const doc = (n: number) => ({ fileId: "1", name: "old.pdf", status: "processed" as const,
    result: { contacts: ["(555) 010-9999"], warnings: Array(n).fill({}) } as any });
  assert.equal(seenBefore(["555 0109999"], [doc(1)]).length, 1);
  assert.equal(seenBefore(["555 0109999"], [doc(0)]).length, 0);
});
