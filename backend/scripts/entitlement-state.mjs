import { DatabaseSync } from "node:sqlite";
import { readConfig } from "../src/config.mjs";

const config = readConfig();
if (!config.entitlementDbPath || config.entitlementDbPath === ":memory:") {
  throw new Error("ENTITLEMENT_DB_PATH must point to the Phase B durable database");
}

const db = new DatabaseSync(config.entitlementDbPath, { readOnly: true });
try {
  const rows = db.prepare(`
    SELECT subject, platform, product_id AS productId, state,
           entitled_until AS entitledUntil, updated_at AS updatedAt,
           source_version AS sourceVersion, last_event_id AS lastEventId
    FROM entitlements
    ORDER BY updated_at DESC
  `).all();
  console.log(JSON.stringify(rows, null, 2));
} finally {
  db.close();
}
