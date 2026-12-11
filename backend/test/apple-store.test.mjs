import test from "node:test";
import assert from "node:assert/strict";
import { validateAppleTransaction } from "../src/apple-store.mjs";

const now = Date.parse("2026-08-19T20:00:00Z");
const config = { productIds: ["pro.monthly"] };
const active = {
  productId: "pro.monthly",
  expiresDate: now + 86_400_000,
  originalTransactionId: "original-1"
};

test("accepts a current App Store subscription", () => {
  const result = validateAppleTransaction(active, config, now);
  assert.equal(result.platform, "apple");
  assert.equal(result.subjectSource, "original-1");
});

test("rejects revoked, superseded, expired, or unexpected App Store transactions", () => {
  assert.throws(() => validateAppleTransaction({ ...active, revocationDate: now }, config, now));
  assert.throws(() => validateAppleTransaction({ ...active, isUpgraded: true }, config, now));
  assert.throws(() => validateAppleTransaction({ ...active, expiresDate: now }, config, now));
  assert.throws(() => validateAppleTransaction({ ...active, productId: "other" }, config, now));
});
