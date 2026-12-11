# M6 — subscription lifecycle and public-release hardening

M6 extends the existing anonymous entitlement model. It does not add user accounts or unrelated product features.


## Existing seams reused

- `backend/src/entitlement-subject.mjs` remains the only store-identity pseudonymizer.
- `backend/src/access-policy.mjs` remains the only translation authorization/quota boundary.
- Apple and Google adapters remain the store-specific trust/state authorities.

## Phase A — durable lifecycle foundation ✅ started

Implemented in 0.6.0:

- `backend/src/entitlement-store.mjs`: file-backed SQLite entitlement/event store using Node's built-in `node:sqlite`.
- Atomic source-versioned entitlement upserts and event idempotency.
- Linked Google purchase subjects can be retired atomically during replacement/upgrade flows.
- Initial store verification seeds the durable entitlement record before issuing cloud access.
- `access-policy.mjs` requires current durable `active` / `grace` state in store mode, so a lifecycle revocation can block a still-unexpired bearer token.
- App Store Server Notifications V2 endpoint and verified signed-payload adapter.
- Google RTDN endpoint with authenticated Pub/Sub OIDC verification, early message-ID dedupe, authoritative `subscriptionsv2` re-query, and linked-purchase retirement.

SQLite is intentionally the first single-instance implementation because it gives atomic durable state without another package or service. It is not presented as a multi-instance/serverless shared store.

## Phase B — lifecycle integration and store testing 🚧 started in 0.6.1

Implemented for Phase B:

- Deterministic Apple/Google lifecycle matrix backed by the real SQLite entitlement store.
- Authenticated Google Play Console `testNotification` is accepted as a no-op without a Play subscription lookup or entitlement write.
- Apple sandbox TEST-notification request/status CLI using Apple's official App Store Server API client.
- Read-only pseudonymous entitlement-state inspector for staging validation.
- `tools/verify_phase_b.py` blocks incomplete or unsafe staging configuration before store testing.
- Detailed sandbox/TestFlight and Play internal-track runbook in `M6_PHASE_B.md`.

Still requires real store infrastructure:

1. Configure App Store Server Notifications V2 in App Store Connect and exercise Apple sandbox/TestFlight lifecycle events.
2. Configure authenticated Google Pub/Sub RTDN and exercise Play license-tester/internal-track lifecycle events.
3. Verify renewal, cancel-but-current, grace, hold, pause, expiry, refund/revocation, upgrade/downgrade, and resubscribe transitions against the durable record.
4. Verify replay/out-of-order behavior using Apple `notificationUUID` + `signedDate` and Pub/Sub `messageId` + event time.
5. Confirm cached cloud bearer tokens are denied immediately after durable state becomes inactive.

## Phase C — deployment topology decision

Keep SQLite only if production is a single durable backend instance with persistent disk.

If deployment is multi-instance or ephemeral/serverless, replace only the entitlement-store implementation with the smallest shared durable store that supports:

- atomic conditional upsert by source version;
- idempotency/event keys;
- lookup by pseudonymous entitlement subject;
- atomic linked-subject retirement.

Do not add Redis and a database together. Do not add a generic repository/ORM layer unless the selected deployment requires it.

Paid quota remains in-memory until deployment requires cross-instance quota coordination. If that becomes necessary, move quota behind the existing access-policy boundary rather than changing `/v1/translate`.

## Phase D — public release hardening

- Production quality, p50/p95 latency, and cost benchmarks for major language pairs.
- Real-device host-app matrix for Review/Live/Finish and incoming PROCESS_TEXT/Action flows.
- App Store sandbox/TestFlight and Play internal-track billing/lifecycle matrix.
- Final icons/screenshots/localization, privacy/store questionnaires, review notes, signing, staged rollout, rollback/runbook.
- Optional privacy-reviewed crash/performance diagnostics only if beta testing demonstrates a need; never include typed/message text.

## Durable entitlement record

The persisted record stays message-free:

```text
subject
platform
productId
state              active | grace | inactive
entitledUntil
updatedAt
sourceVersion
lastEventId
```

Do not persist message text, translations, conversation context, raw App Store JWS payloads, raw Play purchase tokens, Pub/Sub bodies, or store-account profile data.

## Apple — App Store Server Notifications V2

Endpoint: `POST /v1/store/apple/notifications`.

- Accept only `signedPayload` JSON.
- Verify/decode with the existing Apple `SignedDataVerifier` configuration.
- Verify nested signed transaction and renewal data when present.
- Derive the subject from `originalTransactionId` through `entitlementSubject("apple", ...)`.
- Use `notificationUUID` for idempotency and `signedDate` for ordering.
- A newer grace-period expiry grants `grace`; a current non-revoked transaction grants `active`; revoked/upgraded/expired state becomes `inactive`.
- Notifications without a supported subscription transaction are acknowledged as no-ops rather than stored.

## Google — Real-time Developer Notifications

Endpoint: `POST /v1/store/google/notifications`.

- Require authenticated Pub/Sub OIDC push JWT.
- Verify JWT signature, issuer, expiry, audience, expected push service-account email, and `email_verified`.
- Deduplicate Pub/Sub `messageId` before the Play API call when already processed.
- Treat RTDN as a change signal only; re-query `purchases.subscriptionsv2.get` for authoritative state.
- Derive the subject with `entitlementSubject("android", purchaseToken, ...)` without persisting the raw purchase token.
- If `linkedPurchaseToken` exists, derive its pseudonymous subject transiently and retire the old entitlement in the same durable transaction.

## Translation authorization

Store mode now follows:

```text
bearer token
    ↓
signature / expiration
    ↓
durable entitlement lookup by token subject
    ↓
platform + product consistency
    ↓
active / grace + entitledUntil
    ↓
quota
    ↓
translation
```

## Permanent product exclusions

Voice translation, camera translation, conversation/message history, screen reading, notification interception, background clipboard monitoring, personalized keylogging/typing-history learning, and unrelated AI features remain out of scope. Accounts/social login, ads, and remote feature-flag frameworks also remain out of scope unless a future independent product requirement justifies them.
