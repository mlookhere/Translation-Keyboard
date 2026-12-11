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

test("full limiter rejects new keys without evicting existing quotas", () => {
  let now = 1000;
  const check = createRateLimiter({ maxRequests: 1, windowMs: 100, maxKeys: 2, now: () => now });
  assert.equal(check("a").allowed, true);
  assert.equal(check("b").allowed, true);
  for (let i = 0; i < 500; i++) assert.equal(check("new-" + i).allowed, false);
  assert.equal(check("a").allowed, false);
  assert.equal(check("b").allowed, false);
  now = 1100;
  assert.equal(check("c").allowed, true);
  assert.equal(check("d").allowed, true);
  assert.equal(check("e").allowed, false);
});

test("rate limiter preserves remaining requests for admitted clients at capacity", () => {
  const check = createRateLimiter({ maxRequests: 2, windowMs: 100, maxKeys: 1, now: () => 1000 });
  assert.equal(check("a").remaining, 1);
  assert.equal(check("b").allowed, false);
  assert.equal(check("a").remaining, 0);
  assert.equal(check("a").allowed, false);
});

test("rate limiter rejects invalid capacity configuration", () => {
  for (const maxKeys of [0, -1, 1.5, Infinity]) {
    assert.throws(() => createRateLimiter({ maxRequests: 2, windowMs: 100, maxKeys }), /positive integer/);
  }
});
