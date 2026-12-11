import test from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter } from "../src/rate-limit.mjs";

test("rate limiter resets after its window", () => {
  let now = 1000;
  const check = createRateLimiter({ maxRequests: 2, windowMs: 100, now: () => now });
  assert.equal(check("client").allowed, true);
  assert.equal(check("client").allowed, true);
  assert.equal(check("client").allowed, false);
  now = 1101;
  assert.equal(check("client").allowed, true);
});
