import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAnalysis, validDate } from "../src/analyze.ts";

test("rejects impossible or vague dates", () => {
  assert.equal(validDate("2027-02-30"), null);
  assert.equal(validDate("next Friday"), null);
  assert.equal(validDate("2027-01-05"), "2027-01-05");
});

test("fills missing fields safely", () => {
  const a = parseAnalysis('{"readable":true,"summary":"A bill"}');
  assert.equal(a.amount, null);
  assert.deepEqual(a.actions, []);
});

test("rejects a reply with the wrong shape", () => {
  assert.throws(() => parseAnalysis("{}"));
});
