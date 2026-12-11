import test from "node:test";
import assert from "node:assert/strict";
import { entitlementSubject } from "../src/entitlement-subject.mjs";

const secret = "abcdefghijklmnopqrstuvwxyz123456";

test("derives stable platform-scoped entitlement subjects", () => {
  const apple = entitlementSubject("apple", "purchase-123", secret);
  assert.equal(apple, entitlementSubject("apple", "purchase-123", secret));
  assert.notEqual(apple, entitlementSubject("android", "purchase-123", secret));
  assert.notEqual(apple, "purchase-123");
});


test("rejects unsupported platforms and weak secrets", () => {
  assert.throws(() => entitlementSubject("web", "purchase-123", secret), /Invalid entitlement subject/);
  assert.throws(() => entitlementSubject("apple", "purchase-123", "short"), /at least 32 characters/);
});
