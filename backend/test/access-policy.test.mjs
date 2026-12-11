import test from "node:test";
import assert from "node:assert/strict";
import { createAccessPolicy } from "../src/access-policy.mjs";

const config = {
  accessMode: "store",
  accessTokenSecret: "12345678901234567890123456789012",
  entitledQuotaRequests: 1,
  entitledQuotaWindowMs: 60_000
};

test("access policy separates authorization from quota", async () => {
  const policy = createAccessPolicy(config, {
    entitlementStore: { get: async () => ({ platform: "apple", productId: "pro", state: "active", entitledUntil: new Date(Date.now() + 60_000).toISOString() }) },
    verifyToken: token => token === "ok" ? { sub: "subject", platform: "apple", productId: "pro" } : null
  });
  const access = await policy.authorize("ok");
  assert.equal(access.sub, "subject");
  assert.equal((await policy.consume(access)).allowed, true);
  assert.equal((await policy.consume(access)).allowed, false);
  await assert.rejects(() => policy.authorize("bad"), error => error.status === 402);
});

test("development access policy is a no-op", async () => {
  const policy = createAccessPolicy({ ...config, accessMode: "development" });
  assert.equal(await policy.authorize(""), null);
  assert.equal((await policy.consume(null)).allowed, true);
});


test("durable lifecycle state can revoke an otherwise valid bearer token", async () => {
  const store = { get: async () => ({ sub: "unused", platform: "apple", productId: "pro", state: "inactive", entitledUntil: new Date(Date.now() + 60_000).toISOString() }) };
  const policy = createAccessPolicy(config, {
    entitlementStore: store,
    verifyToken: () => ({ sub: "subject", platform: "apple", productId: "pro" })
  });
  await assert.rejects(() => policy.authorize("ok"), error => error.status === 402);
});
