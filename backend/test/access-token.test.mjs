import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { issueAccessToken, verifyAccessToken } from "../src/access-token.mjs";

const secret = "12345678901234567890123456789012";

test("issues and verifies a store-bound access token", () => {
  const token = issueAccessToken({ subject: "abc", platform: "apple", productId: "pro", expiresAt: new Date(10_000).toISOString() }, secret, 1_000);
  const value = verifyAccessToken(token, secret, 2_000);
  assert.equal(value.sub, "abc");
  assert.equal(value.platform, "apple");
  assert.equal(value.productId, "pro");
});

test("rejects expired, tampered, or wrong-type access tokens", () => {
  const token = issueAccessToken({ subject: "abc", platform: "android", productId: "pro", expiresAt: new Date(10_000).toISOString() }, secret, 1_000);
  assert.equal(verifyAccessToken(token, secret, 11_000), null);
  assert.equal(verifyAccessToken(`${token}x`, secret, 2_000), null);

  const parts = token.split(".");
  const wrongHeader = Buffer.from(JSON.stringify({ alg: "HS256", typ: "OTHER" })).toString("base64url");
  const unsigned = `${wrongHeader}.${parts[1]}`;
  const signature = crypto.createHmac("sha256", secret).update(unsigned).digest("base64url");
  assert.equal(verifyAccessToken(`${unsigned}.${signature}`, secret, 2_000), null);
});
