import crypto from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { createGooglePushVerifier } from "../src/google-push-auth.mjs";

function token(privateKey, payload, kid = "key-1") {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT", kid })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const unsigned = `${header}.${body}`;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(unsigned), privateKey).toString("base64url");
  return `${unsigned}.${signature}`;
}

test("verifies authenticated Pub/Sub OIDC pushes", async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = publicKey.export({ format: "jwk" });
  jwk.kid = "key-1";
  jwk.alg = "RS256";
  const now = Date.parse("2026-09-18T03:00:00Z");
  const config = { audience: "https://api.example.com/v1/store/google/notifications", serviceAccountEmail: "pubsub@example.iam.gserviceaccount.com" };
  const verify = createGooglePushVerifier(config, async () => ({ ok: true, json: async () => ({ keys: [jwk] }), headers: { get: () => "public,max-age=3600" } }));
  const jwt = token(privateKey, {
    iss: "https://accounts.google.com",
    aud: config.audience,
    email: config.serviceAccountEmail,
    email_verified: true,
    iat: Math.floor(now / 1000) - 10,
    exp: Math.floor(now / 1000) + 3600
  });
  assert.equal((await verify(jwt, now)).email, config.serviceAccountEmail);
});

test("rejects wrong Pub/Sub audience or email", async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "key-1", alg: "RS256" };
  const now = Date.now();
  const verify = createGooglePushVerifier(
    { audience: "expected", serviceAccountEmail: "expected@example.com" },
    async () => ({ ok: true, json: async () => ({ keys: [jwk] }), headers: { get: () => "max-age=60" } })
  );
  const jwt = token(privateKey, {
    iss: "https://accounts.google.com", aud: "wrong", email: "expected@example.com", email_verified: true,
    iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + 600
  });
  await assert.rejects(() => verify(jwt, now), error => error.status === 401);
});
