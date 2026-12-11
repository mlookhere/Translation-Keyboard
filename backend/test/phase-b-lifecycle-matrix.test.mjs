import test from "node:test";
import assert from "node:assert/strict";
import { createAccessPolicy } from "../src/access-policy.mjs";
import { createEntitlementLifecycleService } from "../src/entitlement-lifecycle.mjs";
import { createSqliteEntitlementStore } from "../src/entitlement-store.mjs";
import { entitlementSubject } from "../src/entitlement-subject.mjs";

const subjectSecret = "phase-b-subject-secret-1234567890";
const accessConfig = {
  accessMode: "store",
  accessTokenSecret: "phase-b-access-secret-123456789012",
  entitlementSubjectSecret: subjectSecret,
  entitledQuotaRequests: 100,
  entitledQuotaWindowMs: 60_000
};
const config = {
  ...accessConfig,
  apple: { productIds: ["pro.monthly"] },
  googlePlay: { packageName: "com.example.app", productIds: ["pro"] },
  googlePush: { audience: "aud", serviceAccountEmail: "push@example.com" }
};

function appleService(store, now, events) {
  return createEntitlementLifecycleService(config, {
    store,
    now: () => now.value,
    verifyAppleNotification: async signedPayload => events.get(signedPayload),
    verifyGooglePush: async () => {},
    googlePlayClient: { getSubscription: async () => ({}) }
  });
}

function googleEnvelope(messageId, eventTime, payload) {
  return {
    message: {
      messageId,
      publishTime: new Date(eventTime).toISOString(),
      data: Buffer.from(JSON.stringify({
        version: "1.0",
        packageName: "com.example.app",
        eventTimeMillis: String(eventTime),
        ...payload
      })).toString("base64")
    }
  };
}

test("Phase B Apple matrix: active, cancel-current, grace, replay, stale, revoke, and cached-token denial", async () => {
  const store = createSqliteEntitlementStore(":memory:");
  try {
    const now = { value: Date.parse("2026-09-18T04:00:00Z") };
    const events = new Map();
    const subjectSource = "apple-original-1";
    const subject = entitlementSubject("apple", subjectSource, subjectSecret);
    const transaction = expiresDate => ({ productId: "pro.monthly", originalTransactionId: subjectSource, expiresDate });
    const add = (name, id, signedDate, tx, renewal = null, type = "DID_RENEW") => events.set(name, {
      notification: { notificationUUID: id, signedDate, notificationType: type },
      transaction: tx,
      renewal
    });

    add("active", "a1", now.value, transaction(now.value + 86_400_000));
    add("cancel-current", "a2", now.value + 1000, transaction(now.value + 86_400_000), { autoRenewStatus: 0 }, "DID_CHANGE_RENEWAL_STATUS");
    add("grace", "a3", now.value + 2000, transaction(now.value - 1000), { gracePeriodExpiresDate: now.value + 3_600_000 }, "DID_FAIL_TO_RENEW");
    add("stale", "a4", now.value + 1500, transaction(now.value + 86_400_000));
    add("revoke", "a5", now.value + 3000, { ...transaction(now.value + 86_400_000), revocationDate: now.value + 2500 }, null, "REFUND");

    events.set("test", { notification: { notificationUUID: "test", signedDate: now.value - 1000, notificationType: "TEST" }, transaction: null, renewal: null });

    const service = appleService(store, now, events);
    assert.deepEqual(await service.handleApple({ signedPayload: "test" }), { applied: false, ignored: true, test: true });
    assert.equal((await service.handleApple({ signedPayload: "active" })).applied, true);
    assert.equal((await store.get(subject)).state, "active");
    assert.equal((await service.handleApple({ signedPayload: "cancel-current" })).applied, true);
    assert.equal((await store.get(subject)).state, "active");
    assert.equal((await service.handleApple({ signedPayload: "grace" })).applied, true);
    assert.equal((await store.get(subject)).state, "grace");
    assert.equal((await service.handleApple({ signedPayload: "grace" })).duplicate, true);
    assert.equal((await service.handleApple({ signedPayload: "stale" })).stale, true);
    assert.equal((await store.get(subject)).state, "grace");

    const policy = createAccessPolicy(accessConfig, {
      entitlementStore: store,
      now: () => now.value,
      verifyToken: () => ({ sub: subject, platform: "apple", productId: "pro.monthly" })
    });
    assert.equal((await policy.authorize("cached")).sub, subject);

    assert.equal((await service.handleApple({ signedPayload: "revoke" })).applied, true);
    assert.equal((await store.get(subject)).state, "inactive");
    await assert.rejects(() => policy.authorize("cached"), error => error.status === 402);
  } finally {
    store.close();
  }
});

test("Phase B Google matrix: test publish, active, canceled-current, grace, hold, upgrade, replay, and stale ordering", async () => {
  const store = createSqliteEntitlementStore(":memory:");
  try {
    const now = { value: Date.parse("2026-09-18T05:00:00Z") };
    const purchases = new Map();
    const state = (subscriptionState, expiry, linkedPurchaseToken = "") => ({
      subscriptionState,
      linkedPurchaseToken,
      lineItems: [{ productId: "pro", expiryTime: new Date(expiry).toISOString() }]
    });
    purchases.set("old", state("SUBSCRIPTION_STATE_ACTIVE", now.value + 86_400_000));
    purchases.set("old-canceled", state("SUBSCRIPTION_STATE_CANCELED", now.value + 86_400_000));
    purchases.set("old-grace", state("SUBSCRIPTION_STATE_IN_GRACE_PERIOD", now.value + 3_600_000));
    purchases.set("old-hold", state("SUBSCRIPTION_STATE_ON_HOLD", now.value + 86_400_000));
    purchases.set("new", state("SUBSCRIPTION_STATE_ACTIVE", now.value + 172_800_000, "old"));

    let lookups = 0;
    const service = createEntitlementLifecycleService(config, {
      store,
      now: () => now.value,
      verifyAppleNotification: async () => ({}),
      verifyGooglePush: async token => assert.equal(token, "oidc"),
      googlePlayClient: {
        getSubscription: async token => {
          lookups += 1;
          return purchases.get(token.replace(/-(canceled|grace|hold)$/, "-$1")) || purchases.get(token);
        }
      }
    });

    const testResult = await service.handleGoogle(googleEnvelope("test-1", now.value - 5000, { testNotification: { version: "1.0" } }), "oidc");
    assert.deepEqual(testResult, { applied: false, ignored: true, test: true });
    assert.equal(lookups, 0);

    const subscription = token => ({ subscriptionNotification: { version: "1.0", notificationType: 2, purchaseToken: token } });
    await service.handleGoogle(googleEnvelope("g1", now.value, subscription("old")), "oidc");
    const oldSubject = entitlementSubject("android", "old", subjectSecret);
    assert.equal((await store.get(oldSubject)).state, "active");

    purchases.set("old", purchases.get("old-canceled"));
    await service.handleGoogle(googleEnvelope("g2", now.value + 1000, subscription("old")), "oidc");
    assert.equal((await store.get(oldSubject)).state, "active");

    purchases.set("old", purchases.get("old-grace"));
    await service.handleGoogle(googleEnvelope("g3", now.value + 2000, subscription("old")), "oidc");
    assert.equal((await store.get(oldSubject)).state, "grace");
    assert.equal((await service.handleGoogle(googleEnvelope("g3", now.value + 2000, subscription("old")), "oidc")).duplicate, true);

    purchases.set("old", purchases.get("old-hold"));
    await service.handleGoogle(googleEnvelope("g4", now.value + 3000, subscription("old")), "oidc");
    assert.equal((await store.get(oldSubject)).state, "inactive");

    purchases.set("new", state("SUBSCRIPTION_STATE_ACTIVE", now.value + 172_800_000, "old"));
    await service.handleGoogle(googleEnvelope("g5", now.value + 4000, subscription("new")), "oidc");
    const newSubject = entitlementSubject("android", "new", subjectSecret);
    assert.equal((await store.get(newSubject)).state, "active");
    assert.equal((await store.get(oldSubject)).state, "inactive");

    purchases.set("new", state("SUBSCRIPTION_STATE_EXPIRED", now.value - 1000, "old"));
    const stale = await service.handleGoogle(googleEnvelope("g6", now.value + 3500, subscription("new")), "oidc");
    assert.equal(stale.stale, true);
    assert.equal((await store.get(newSubject)).state, "active");
  } finally {
    store.close();
  }
});
