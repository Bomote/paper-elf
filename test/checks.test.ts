import { test } from "node:test";
import assert from "node:assert/strict";
import { parseChecks } from "../src/checks.ts";

test("a pass without a quote becomes unsure", () => {
  const [c] = parseChecks('{"checks":[{"item":"x","result":"pass","quote":null}]}');
  assert.equal(c.result, "unsure");
});
