import http from "node:http";
import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.mjs";

const config = {
  accessMode: "store",
  rateLimitRequests: 20,
  rateLimitWindowMs: 60_000,
  entitlementVerifyRequests: 20,
  entitlementVerifyWindowMs: 60_000,
  entitledQuotaRequests: 20,
  entitledQuotaWindowMs: 60_000,
  accessTokenSecret: "12345678901234567890123456789012",
  appClientToken: ""
};

async function withServer(lifecycleService, run) {
  const provider = { name: "test", translate: async () => ({}) };
  const entitlementService = { verify: async () => ({}) };
  const accessPolicy = { authorize: async () => null, consume: async () => ({ allowed: true }) };
  const server = http.createServer(createApp({ provider, entitlementService, lifecycleService, accessPolicy, config }));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test("routes Apple and Google lifecycle notifications without exposing them in development mode", async () => {
  const calls = [];
  await withServer({
    handleApple: async body => calls.push(["apple", body]),
    handleGoogle: async (body, token) => calls.push(["google", body, token])
  }, async base => {
    const apple = await fetch(`${base}/v1/store/apple/notifications`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ signedPayload: "signed" })
    });
    const google = await fetch(`${base}/v1/store/google/notifications`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer oidc" },
      body: JSON.stringify({ message: { messageId: "1", data: "e30=" } })
    });
    assert.equal(apple.status, 204);
    assert.equal(google.status, 204);
    assert.equal(calls[0][0], "apple");
    assert.equal(calls[1][2], "oidc");
  });
});
