import test from "node:test";
import assert from "node:assert/strict";
import { readConfig } from "../src/config.mjs";

test("rejects an unsupported translation provider", () => {
  assert.throws(() => readConfig({ TRANSLATION_PROVIDER: "typo" }), /Unsupported TRANSLATION_PROVIDER/);
});

test("uses an explicit stable Gemini model by default", () => {
  assert.equal(readConfig({}).gemini.model, "gemini-3.7-flash");
});

test("store mode requires an explicit stable model and provider data-use acknowledgement", () => {
  const base = {
    ACCESS_MODE: "store",
    ACCESS_TOKEN_SECRET: "12345678901234567890123456789012",
    ENTITLEMENT_SUBJECT_SECRET: "abcdefghijklmnopqrstuvwxyz123456",
    PRODUCTION_DATA_USE_ACK: "true",
    TRANSLATION_PROVIDER: "gemini"
  };
  assert.throws(() => readConfig({ ...base, GEMINI_MODEL: "gemini-flash-latest" }), /explicit stable provider model/);
  assert.throws(() => readConfig({ ...base, PRODUCTION_DATA_USE_ACK: "false", GEMINI_MODEL: "gemini-3.7-flash" }), /PRODUCTION_DATA_USE_ACK/);
  assert.throws(() => readConfig({ ...base, ENTITLEMENT_SUBJECT_SECRET: base.ACCESS_TOKEN_SECRET, GEMINI_MODEL: "gemini-3.7-flash" }), /must differ/);
  const config = readConfig({ ...base, GEMINI_MODEL: "gemini-3.7-flash" });
  assert.equal(config.accessMode, "store");
  assert.equal(config.entitlementSubjectSecret, "abcdefghijklmnopqrstuvwxyz123456");
});


test("M6 lifecycle configuration stays explicit and dependency-free", () => {
  const config = readConfig({
    ENTITLEMENT_DB_PATH: "data/test.sqlite",
    GOOGLE_PUBSUB_AUDIENCE: "https://api.example.com/v1/store/google/notifications",
    GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL: "push@example.iam.gserviceaccount.com"
  });
  assert.equal(config.entitlementDbPath, "data/test.sqlite");
  assert.equal(config.googlePush.audience, "https://api.example.com/v1/store/google/notifications");
  assert.equal(config.googlePush.serviceAccountEmail, "push@example.iam.gserviceaccount.com");
});

test("Phase B Apple API credentials remain optional runtime configuration", () => {
  const config = readConfig({
    APPLE_API_KEY_ID: "KEY123",
    APPLE_API_ISSUER_ID: "issuer-123",
    APPLE_API_PRIVATE_KEY_PATH: "secrets/SubscriptionKey_KEY123.p8"
  });
  assert.equal(config.apple.apiKeyId, "KEY123");
  assert.equal(config.apple.apiIssuerId, "issuer-123");
  assert.equal(config.apple.apiPrivateKeyPath, "secrets/SubscriptionKey_KEY123.p8");
});
