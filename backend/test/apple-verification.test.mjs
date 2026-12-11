import assert from "node:assert/strict";
import { X509Certificate } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rootCertificates } from "node:tls";
import { test } from "node:test";
import { createAppleVerifier, createAppleNotificationVerifier } from "../src/apple-store.mjs";
import { createEntitlementLifecycleService } from "../src/entitlement-lifecycle.mjs";
import { createSqliteEntitlementStore } from "../src/entitlement-store.mjs";
import { entitlementSubject } from "../src/entitlement-subject.mjs";

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "apple-verification-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  // A valid non-Apple public certificate from Node's bundled trust store,
  // used only to instantiate the real verifier for offline rejection tests.
  const root = join(directory, "test-root.cer");
  writeFileSync(root, new X509Certificate(rootCertificates[0]).raw);
  return {
    bundleId: "com.example.test",
    environment: "Sandbox",
    productIds: ["pro.monthly"],
    rootCertificatePaths: [root]
  };
}

const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const unsigned = payload => `${encode({ alg: "none" })}.${encode(payload)}.`;
const now = Date.now();
const transaction = {
  bundleId: "com.example.test",
  environment: "Sandbox",
  productId: "pro.monthly",
  originalTransactionId: "test-subject",
  expiresDate: now + 86_400_000,
  signedDate: now
};
const notification = {
  notificationType: "DID_RENEW",
  notificationUUID: "forged-event",
  signedDate: now,
  data: {
    bundleId: transaction.bundleId,
    environment: transaction.environment,
    signedTransactionInfo: unsigned(transaction)
  }
};

test("official Apple verifier rejects malformed and unsigned transactions", async t => {
  const verify = createAppleVerifier(fixture(t));
  for (const signedTransaction of ["not-a-jws", unsigned(transaction)]) {
    await assert.rejects(verify({ signedTransaction }));
  }
});

test("official Apple verifier rejects malformed and unsigned notifications as invalid", async t => {
  const verify = createAppleNotificationVerifier(fixture(t));
  for (const payload of ["not-a-jws", unsigned(notification)]) {
    await assert.rejects(verify(payload), error => error.invalidNotification === true);
  }
});

test("rejected Apple notifications cannot change a stored entitlement or record an event", async t => {
  const apple = fixture(t);
  const store = createSqliteEntitlementStore(":memory:");
  t.after(() => store.close());
  const secret = "test-only-entitlement-subject-secret";
  const subject = entitlementSubject("apple", transaction.originalTransactionId, secret);
  await store.apply({
    subject, platform: "apple", productId: "pro.monthly", state: "inactive",
    entitledUntil: new Date(now - 1000).toISOString(),
    updatedAt: new Date(now - 1000).toISOString(), sourceVersion: now - 1000
  });
  const before = await store.get(subject);
  const service = createEntitlementLifecycleService(
    { apple, entitlementSubjectSecret: secret },
    { store, verifyGooglePush: async () => {}, googlePlayClient: {} }
  );
  await assert.rejects(
    service.handleApple({ signedPayload: unsigned(notification) }),
    { code: "invalid_notification", status: 400 }
  );
  assert.deepEqual(await store.get(subject), before);
  assert.equal(await store.hasEvent("apple:forged-event"), false);
});
