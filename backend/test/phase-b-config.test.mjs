import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readPhaseBConfig } from "../scripts/phase-b-config.mjs";

const valid = {
  ACCESS_MODE: "store",
  APPLE_ENVIRONMENT: "Sandbox",
  ENTITLEMENT_DB_PATH: "data/staging.sqlite",
  ACCESS_TOKEN_SECRET: "a".repeat(32),
  ENTITLEMENT_SUBJECT_SECRET: "b".repeat(32),
  PRODUCTION_DATA_USE_ACK: "true",
  TRANSLATION_PROVIDER: "gemini",
  GEMINI_MODEL: "test-model"
};

function fixture(t, overrides = {}) {
  const directory = mkdtempSync(join(tmpdir(), "phase-b-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, ".env.phase-b");
  const env = { ...valid, ...overrides };
  writeFileSync(path, Object.entries(env).filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${value}`).join("\n"));
  return path;
}

test("Phase B reads only the dedicated file, not inherited production settings", t => {
  const inherited = {
    APPLE_ENVIRONMENT: "Production",
    ENTITLEMENT_DB_PATH: "data/production.sqlite",
    GEMINI_API_KEY: "inherited-test-value",
    ACCESS_MODE: "development"
  };
  const original = Object.fromEntries(Object.keys(inherited).map(key => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  Object.assign(process.env, inherited);
  const config = readPhaseBConfig(fixture(t));
  assert.equal(config.apple.environment, "Sandbox");
  assert.equal(config.entitlementDbPath, valid.ENTITLEMENT_DB_PATH);
  assert.equal(config.accessMode, "store");
  assert.equal(config.gemini.apiKey, "");
});

test("Phase B refuses missing configuration files", t => {
  const path = fixture(t);
  rmSync(path);
  assert.throws(() => readPhaseBConfig(path), { code: "ENOENT" });
});

for (const [label, overrides, expected] of [
  ["development access", { ACCESS_MODE: "development" }, /ACCESS_MODE=store/],
  ["implicit access", { ACCESS_MODE: undefined }, /ACCESS_MODE=store/],
  ["production Apple environment", { APPLE_ENVIRONMENT: "Production" }, /APPLE_ENVIRONMENT=Sandbox/],
  ["implicit Apple environment", { APPLE_ENVIRONMENT: undefined }, /APPLE_ENVIRONMENT=Sandbox/],
  ["implicit database", { ENTITLEMENT_DB_PATH: undefined }, /ENTITLEMENT_DB_PATH/],
  ["memory database", { ENTITLEMENT_DB_PATH: ":memory:" }, /ENTITLEMENT_DB_PATH/],
  ["equal secrets", { ENTITLEMENT_SUBJECT_SECRET: valid.ACCESS_TOKEN_SECRET }, /must differ/],
  ["missing data-use acknowledgement", { PRODUCTION_DATA_USE_ACK: undefined }, /PRODUCTION_DATA_USE_ACK/]
]) {
  test(`Phase B refuses ${label}`, t => {
    assert.throws(() => readPhaseBConfig(fixture(t, overrides)), expected);
  });
}
