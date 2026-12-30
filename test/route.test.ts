import { test } from "node:test";
import assert from "node:assert/strict";
import { route } from "../src/route.ts";

const doc = (extra: object) => ({ readable: true, scam: false, warnings: [], ...extra }) as any;
const report = (result: string) => ({ standard: "", checks: [{ result }] }) as any;

test("routes each kind of finding", () => {
  assert.equal(route(doc({}), report("pass")), "nice");
  assert.equal(route(doc({}), report("fail")), "workshop");
  assert.equal(route(doc({ scam: true }), report("pass")), "naughty");
  assert.equal(route(doc({}), report("unsure")), "unsure");
});
