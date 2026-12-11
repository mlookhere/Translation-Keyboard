import test from "node:test";
import assert from "node:assert/strict";
import { createEntitlementLifecycleService } from "../src/entitlement-lifecycle.mjs";

function memoryStore() {
  const records = new Map();
  const events = new Set();
  return {
    records,
    async hasEvent(id) { return events.has(id); },
    async apply(record, { eventId, linkedSubjects = [] } = {}) {
      if (eventId && events.has(eventId)) return { applied: false, duplicate: true, stale: false };
      const current = records.get(record.subject);
      const stale = current && current.sourceVersion > record.sourceVersion;
      if (!stale) {
        records.set(record.subject, record);
        for (const subject of linkedSubjects) {
          const linked = records.get(subject);
          if (linked && linked.sourceVersion <= record.sourceVersion) records.set(subject, { ...linked, state: "inactive", sourceVersion: record.sourceVersion });
        }
      }
      if (eventId) events.add(eventId);
      return { applied: !stale, duplicate: false, stale: Boolean(stale) };
    }
  };
}

const config = {
  entitlementSubjectSecret: "abcdefghijklmnopqrstuvwxyz123456",
  apple: { productIds: ["pro.monthly"] },
  googlePlay: { packageName: "com.example.app", productIds: ["pro"] },
  googlePush: { audience: "aud", serviceAccountEmail: "push@example.com" }
};

test("normalizes and stores App Store lifecycle notifications", async () => {
  const store = memoryStore();
  const signedDate = Date.parse("2026-09-18T03:00:00Z");
  const service = createEntitlementLifecycleService(config, {
    store,
    now: () => signedDate,
    verifyAppleNotification: async () => ({
      notification: { notificationUUID: "uuid-1", signedDate },
      transaction: { productId: "pro.monthly", originalTransactionId: "original-1", expiresDate: signedDate + 86_400_000 },
      renewal: null
    }),
    verifyGooglePush: async () => {},
    googlePlayClient: { getSubscription: async () => ({}) }
  });
  const result = await service.handleApple({ signedPayload: "signed" });
  assert.equal(result.applied, true);
  assert.equal([...store.records.values()][0].state, "active");
});

test("uses authoritative Play state and retires linked purchase subjects", async () => {
  const store = memoryStore();
  const now = Date.parse("2026-09-18T03:00:00Z");
  const service = createEntitlementLifecycleService(config, {
    store,
    now: () => now,
    verifyAppleNotification: async () => ({}),
    verifyGooglePush: async token => assert.equal(token, "oidc"),
    googlePlayClient: {
      getSubscription: async token => ({
        subscriptionState: "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
        linkedPurchaseToken: token === "new-token" ? "old-token" : "",
        lineItems: [{ productId: "pro", expiryTime: new Date(now + 86_400_000).toISOString() }]
      })
    }
  });
  const firstData = Buffer.from(JSON.stringify({
    packageName: "com.example.app", eventTimeMillis: String(now - 1000),
    subscriptionNotification: { purchaseToken: "old-token", notificationType: 4 }
  })).toString("base64");
  await service.handleGoogle({ message: { messageId: "1", data: firstData } }, "oidc");
  const secondData = Buffer.from(JSON.stringify({
    packageName: "com.example.app", eventTimeMillis: String(now),
    subscriptionNotification: { purchaseToken: "new-token", notificationType: 2 }
  })).toString("base64");
  const result = await service.handleGoogle({ message: { messageId: "2", data: secondData } }, "oidc");
  assert.equal(result.applied, true);
  const values = [...store.records.values()];
  assert.equal(values.find(value => value.state === "grace")?.productId, "pro");
  assert.equal(values.filter(value => value.state === "inactive").length, 1);
});
