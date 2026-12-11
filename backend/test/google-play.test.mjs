import test from "node:test";
import assert from "node:assert/strict";
import { validateGoogleSubscription } from "../src/google-play.mjs";

const now = Date.parse("2026-08-19T20:00:00Z");
const future = new Date(now + 86_400_000).toISOString();
const purchase = state => ({
  subscriptionState: state,
  lineItems: [{ productId: "pro", expiryTime: future }]
});

test("accepts Play active, grace-period, and canceled-but-current subscriptions", () => {
  for (const state of ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_CANCELED"]) {
    const result = validateGoogleSubscription(purchase(state), { productId: "pro", purchaseToken: "token", now });
    assert.equal(result.platform, "android");
  }
});

test("rejects Play hold, pending, paused, and expired subscriptions", () => {
  for (const state of ["SUBSCRIPTION_STATE_ON_HOLD", "SUBSCRIPTION_STATE_PENDING", "SUBSCRIPTION_STATE_PAUSED", "SUBSCRIPTION_STATE_EXPIRED"]) {
    assert.throws(() => validateGoogleSubscription(purchase(state), { productId: "pro", purchaseToken: "token", now }));
  }
  const expired = { subscriptionState: "SUBSCRIPTION_STATE_ACTIVE", lineItems: [{ productId: "pro", expiryTime: new Date(now).toISOString() }] };
  assert.throws(() => validateGoogleSubscription(expired, { productId: "pro", purchaseToken: "token", now }));
});
