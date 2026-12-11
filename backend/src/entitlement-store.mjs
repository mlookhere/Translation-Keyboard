import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const STATES = new Set(["active", "grace", "inactive"]);

function validateRecord(record) {
  if (!record?.subject || !["apple", "android"].includes(record.platform) || !record.productId) {
    throw new Error("Invalid entitlement record");
  }
  if (!STATES.has(record.state) || !Number.isSafeInteger(record.sourceVersion) || record.sourceVersion < 0) {
    throw new Error("Invalid entitlement state");
  }
  const until = Date.parse(record.entitledUntil || "");
  const updated = Date.parse(record.updatedAt || "");
  if (!Number.isFinite(until) || !Number.isFinite(updated)) throw new Error("Invalid entitlement timestamps");
}

function rowToRecord(row) {
  if (!row) return null;
  return {
    subject: row.subject,
    platform: row.platform,
    productId: row.product_id,
    state: row.state,
    entitledUntil: row.entitled_until,
    updatedAt: row.updated_at,
    sourceVersion: Number(row.source_version),
    lastEventId: row.last_event_id || ""
  };
}

export function createSqliteEntitlementStore(filePath) {
  if (!filePath || filePath === ":memory:") {
    if (filePath !== ":memory:") throw new Error("ENTITLEMENT_DB_PATH is required");
  } else {
    fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
  }

  const db = new DatabaseSync(filePath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS entitlements (
      subject TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      product_id TEXT NOT NULL,
      state TEXT NOT NULL,
      entitled_until TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      source_version INTEGER NOT NULL,
      last_event_id TEXT NOT NULL DEFAULT ''
    ) STRICT;
    CREATE TABLE IF NOT EXISTS entitlement_events (
      event_id TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      source_version INTEGER NOT NULL,
      processed_at TEXT NOT NULL
    ) STRICT;
  `);

  const getRecord = db.prepare(`
    SELECT subject, platform, product_id, state, entitled_until, updated_at, source_version, last_event_id
    FROM entitlements WHERE subject = ?
  `);
  const getEvent = db.prepare("SELECT event_id FROM entitlement_events WHERE event_id = ?");
  const upsertRecord = db.prepare(`
    INSERT INTO entitlements(subject, platform, product_id, state, entitled_until, updated_at, source_version, last_event_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(subject) DO UPDATE SET
      platform = excluded.platform,
      product_id = excluded.product_id,
      state = excluded.state,
      entitled_until = excluded.entitled_until,
      updated_at = excluded.updated_at,
      source_version = excluded.source_version,
      last_event_id = excluded.last_event_id
  `);
  const insertEvent = db.prepare(`
    INSERT INTO entitlement_events(event_id, platform, source_version, processed_at)
    VALUES (?, ?, ?, ?)
  `);
  const retireRecord = db.prepare(`
    UPDATE entitlements
    SET state = 'inactive', entitled_until = ?, updated_at = ?, source_version = ?, last_event_id = ?
    WHERE subject = ? AND source_version <= ?
  `);

  return {
    async get(subject) {
      return rowToRecord(getRecord.get(subject));
    },

    async hasEvent(eventId) {
      return Boolean(eventId && getEvent.get(eventId));
    },

    async apply(record, options = {}) {
      validateRecord(record);
      const eventId = String(options.eventId || "");
      const linkedSubjects = [...new Set((options.linkedSubjects || []).filter(Boolean))];
      const processedAt = new Date().toISOString();

      db.exec("BEGIN IMMEDIATE");
      try {
        if (eventId && getEvent.get(eventId)) {
          db.exec("COMMIT");
          return { applied: false, duplicate: true, stale: false };
        }

        const current = getRecord.get(record.subject);
        const stale = current && Number(current.source_version) > record.sourceVersion;
        if (!stale) {
          upsertRecord.run(
            record.subject,
            record.platform,
            record.productId,
            record.state,
            record.entitledUntil,
            record.updatedAt,
            record.sourceVersion,
            eventId
          );
          for (const linkedSubject of linkedSubjects) {
            if (linkedSubject === record.subject) continue;
            retireRecord.run(record.updatedAt, record.updatedAt, record.sourceVersion, eventId, linkedSubject, record.sourceVersion);
          }
        }

        if (eventId) insertEvent.run(eventId, record.platform, record.sourceVersion, processedAt);
        db.exec("COMMIT");
        return { applied: !stale, duplicate: false, stale: Boolean(stale) };
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },

    close() {
      db.close();
    }
  };
}
