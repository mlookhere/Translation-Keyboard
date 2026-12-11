import test from "node:test";
import assert from "node:assert/strict";
import { createSqliteEntitlementStore } from "../src/entitlement-store.mjs";

const record = (overrides = {}) => ({
  subject: "subject-1",
  platform: "apple",
  productId: "pro.monthly",
  state: "active",
  entitledUntil: "2026-10-01T00:00:00.000Z",
  updatedAt: "2026-09-18T00:00:00.000Z",
  sourceVersion: 100,
  lastEventId: "",
  ...overrides
});

test("SQLite entitlement store applies newer state and rejects stale replays", async () => {
  const store = createSqliteEntitlementStore(":memory:");
  try {
    assert.equal((await store.apply(record(), { eventId: "apple:1" })).applied, true);
    assert.equal((await store.apply(record({ state: "inactive", sourceVersion: 90 }), { eventId: "apple:2" })).stale, true);
    assert.equal((await store.get("subject-1")).state, "active");
    assert.equal((await store.apply(record({ state: "grace", sourceVersion: 110 }), { eventId: "apple:3" })).applied, true);
    assert.equal((await store.get("subject-1")).state, "grace");
  } finally {
    store.close();
  }
});

test("SQLite entitlement store deduplicates events and retires linked subjects atomically", async () => {
  const store = createSqliteEntitlementStore(":memory:");
  try {
    await store.apply(record({ subject: "old", platform: "android", productId: "pro", sourceVersion: 50 }));
    const next = record({ subject: "new", platform: "android", productId: "pro", sourceVersion: 60 });
    assert.equal((await store.apply(next, { eventId: "google:1", linkedSubjects: ["old"] })).applied, true);
    assert.equal((await store.get("old")).state, "inactive");
    assert.equal((await store.apply(next, { eventId: "google:1" })).duplicate, true);
  } finally {
    store.close();
  }
});
