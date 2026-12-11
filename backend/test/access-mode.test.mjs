import http from "node:http";
import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.mjs";
import { createAccessPolicy } from "../src/access-policy.mjs";
import { issueAccessToken } from "../src/access-token.mjs";

const secret = "12345678901234567890123456789012";
const result = {
  translation: "Hola", stableSourceText: "", stableTranslation: "", detectedSourceLanguage: "en",
  meaningCheck: "Hello", confidence: 1, warning: ""
};

async function withServer(config, run) {
  const provider = { name: "test", translate: async () => result };
  const entitlementService = { verify: async () => ({ accessToken: "x" }) };
  const accessPolicy = config.accessMode === "store"
    ? createAccessPolicy(config, { entitlementStore: { get: async () => ({ platform: "apple", productId: "pro", state: "active", entitledUntil: new Date(Date.now() + 60_000).toISOString() }) } })
    : createAccessPolicy(config);
  const server = http.createServer(createApp({ provider, entitlementService, config, accessPolicy }));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

const baseConfig = {
  rateLimitRequests: 20, rateLimitWindowMs: 60_000, entitledQuotaRequests: 20, entitledQuotaWindowMs: 60_000,
  appClientToken: "", accessTokenSecret: secret, entitlementVerifyRequests: 20, entitlementVerifyWindowMs: 60_000
};
const requestBody = { sourceText: "Hello", sourceLanguage: "en", targetLanguage: "es" };

test("store mode rejects translation without entitlement", async () => {
  await withServer({ ...baseConfig, accessMode: "store" }, async base => {
    const response = await fetch(`${base}/v1/translate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(requestBody) });
    assert.equal(response.status, 402);
  });
});

test("store mode accepts a valid entitlement token", async () => {
  const token = issueAccessToken({ subject: "sub", platform: "apple", productId: "pro", expiresAt: new Date(Date.now() + 60_000).toISOString() }, secret);
  await withServer({ ...baseConfig, accessMode: "store" }, async base => {
    const response = await fetch(`${base}/v1/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(requestBody)
    });
    assert.equal(response.status, 200);
  });
});


test("store entitlement verification is rate-limited before store calls", async () => {
  let calls = 0;
  const config = { ...baseConfig, accessMode: "store", entitlementVerifyRequests: 1 };
  const provider = { name: "test", translate: async () => result };
  const entitlementService = { verify: async () => { calls += 1; return { accessToken: "x" }; } };
  const accessPolicy = config.accessMode === "store"
    ? createAccessPolicy(config, { entitlementStore: { get: async () => ({ platform: "apple", productId: "pro", state: "active", entitledUntil: new Date(Date.now() + 60_000).toISOString() }) } })
    : createAccessPolicy(config);
  const server = http.createServer(createApp({ provider, entitlementService, config, accessPolicy }));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const first = await fetch(`${base}/v1/entitlement/verify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platform: "apple", signedTransaction: "x" }) });
    const second = await fetch(`${base}/v1/entitlement/verify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platform: "apple", signedTransaction: "x" }) });
    assert.equal(first.status, 200);
    assert.equal(second.status, 429);
    assert.equal(calls, 1);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});


test("invalid requests do not consume paid translation quota", async () => {
  const token = issueAccessToken({ subject: "quota-sub", platform: "apple", productId: "pro", expiresAt: new Date(Date.now() + 60_000).toISOString() }, secret);
  await withServer({ ...baseConfig, accessMode: "store", entitledQuotaRequests: 1 }, async base => {
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
    const invalid = await fetch(`${base}/v1/translate`, {
      method: "POST", headers, body: JSON.stringify({ sourceText: "Hello", sourceLanguage: "en", targetLanguage: "en" })
    });
    const valid = await fetch(`${base}/v1/translate`, { method: "POST", headers, body: JSON.stringify(requestBody) });
    assert.equal(invalid.status, 400);
    assert.equal(valid.status, 200);
  });
});

test("trusted proxy separates clients and throttles before entitlement lookup", async () => {
  let lookups = 0;
  let translations = 0;
  let verifications = 0;
  const config = {
    ...baseConfig, accessMode: "store", trustedProxyAddresses: ["127.0.0.1"],
    rateLimitRequests: 1, entitlementVerifyRequests: 1
  };
  const accessPolicy = createAccessPolicy(config, {
    entitlementStore: { get: async () => {
      lookups++;
      return { platform: "apple", productId: "pro", state: "active", entitledUntil: new Date(Date.now() + 60_000).toISOString() };
    } }
  });
  const server = http.createServer(createApp({
    config, accessPolicy,
    provider: { name: "test", translate: async () => { translations++; return result; } },
    entitlementService: { verify: async () => { verifications++; return { accessToken: "x" }; } }
  }));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, ip, body, token = "") => fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Real-IP": ip, Authorization: `Bearer ${token}` },
    body: JSON.stringify(body)
  });
  const token = subject => issueAccessToken({
    subject, platform: "apple", productId: "pro", expiresAt: new Date(Date.now() + 60_000).toISOString()
  }, secret);
  try {
    const a = token("proxy-a"), b = token("proxy-b");
    assert.equal((await send("/v1/translate", "192.0.2.1", requestBody, a)).status, 200);
    const blocked = await send("/v1/translate", "192.0.2.1", requestBody, a);
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
    assert.equal((await send("/v1/translate", "192.0.2.2", requestBody, b)).status, 200);
    assert.equal(lookups, 2);
    assert.equal(translations, 2);
    const purchase = { platform: "apple", signedTransaction: "fixture" };
    assert.equal((await send("/v1/entitlement/verify", "192.0.2.1", purchase)).status, 200);
    assert.equal((await send("/v1/entitlement/verify", "192.0.2.1", purchase)).status, 429);
    assert.equal((await send("/v1/entitlement/verify", "192.0.2.2", purchase)).status, 200);
    assert.equal(verifications, 2);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test("untrusted forwarded headers cannot reset a translation rate limit", async () => {
  await withServer({ ...baseConfig, accessMode: "development", rateLimitRequests: 1 }, async base => {
    const send = ip => fetch(base + "/v1/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Real-IP": ip, "X-Forwarded-For": ip },
      body: JSON.stringify(requestBody)
    });
    assert.equal((await send("192.0.2.1")).status, 200);
    assert.equal((await send("192.0.2.2")).status, 429);
  });
});
