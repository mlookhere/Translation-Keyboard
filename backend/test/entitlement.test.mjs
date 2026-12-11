import test from "node:test";
import assert from "node:assert/strict";
import { createEntitlementService } from "../src/entitlement.mjs";
import { verifyAccessToken } from "../src/access-token.mjs";

const accessSecret = "12345678901234567890123456789012";
const subjectSecret = "abcdefghijklmnopqrstuvwxyz123456";
const config = { accessTokenSecret: accessSecret, entitlementSubjectSecret: subjectSecret, apple: {}, googlePlay: {} };

test("turns verified store proof into a keyed pseudonymous access token", async () => {
  const records = [];
  const service = createEntitlementService(config, {
    entitlementStore: { apply: async value => records.push(value) },
    verifyApple: async () => ({ platform: "apple", productId: "pro", expiresAt: new Date(Date.now() + 60_000).toISOString(), subjectSource: "original-transaction" }),
    verifyGooglePlay: async () => { throw new Error("unused"); }
  });
  const first = await service.verify({ platform: "apple", signedTransaction: "signed" });
  const second = await service.verify({ platform: "apple", signedTransaction: "signed" });
  const token = verifyAccessToken(first.accessToken, accessSecret);
  const token2 = verifyAccessToken(second.accessToken, accessSecret);
  assert.equal(token.platform, "apple");
  assert.equal(token.productId, "pro");
  assert.equal(token.sub.length, 64);
  assert.equal(token.sub, token2.sub);
  assert.notEqual(token.sub, "original-transaction");
  assert.equal(records[0].subject, token.sub);
  assert.equal(records[0].state, "active");
});
