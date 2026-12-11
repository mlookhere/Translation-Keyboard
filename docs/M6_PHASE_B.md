# M6 Phase B — store lifecycle validation

Phase B validates the durable lifecycle foundation against the real Apple sandbox/TestFlight and Google Play internal-test systems. It does not add product features.

## 1. Staging backend

Deploy one HTTPS staging backend with `ACCESS_MODE=store` and persistent disk for `ENTITLEMENT_DB_PATH`. Use separate staging secrets and store credentials. Do not point sandbox/internal-track testing at the production entitlement database.

Validate the staging environment before store testing:

```bash
python3 tools/verify_phase_b.py --env backend/.env.phase-b
```

The verifier checks the Apple sandbox/API-test credentials, Apple root certificates, Play service account, authenticated Pub/Sub push identity, persistent lifecycle database configuration, and the exact Google notification audience. It does not prove actual connectivity or storage durability.

Create `backend/.env.phase-b` privately from `backend/.env.example`, replace all placeholders, use a dedicated staging database path on the persistent volume, and keep credentials outside version control. Review provider data-use terms before acknowledging them. Run from the backend directory:

```bash
npm ci --ignore-scripts
npm run phase-b:start
```

The staging startup, Apple probe and state inspector all read `.env.phase-b` directly, without falling back to `.env.local` or inherited application configuration. Use this same file on the staging host for all three commands. Relative database and credential paths resolve from the backend working directory. Do not use ordinary `npm start` for this staging run. The loader requires explicit store mode, Sandbox and a persistent database path; the full Python preflight above remains required.

## 2. Local lifecycle matrix

Before using either store, run the deterministic lifecycle matrix:

```bash
cd backend
npm test
npm run phase-b:matrix
```

The matrix covers Apple active, cancel-but-current, grace, replay, out-of-order delivery, revocation, and immediate cached-token denial. Google covers authenticated test publish, active, cancel-but-current, grace, account hold, upgrade/linked-purchase retirement, replay, and out-of-order delivery.

## 3. Apple sandbox / TestFlight

Configure the App Store Server Notifications V2 sandbox URL in App Store Connect:

```text
https://<staging-host>/v1/store/apple/notifications
```

Add an App Store Connect In-App Purchase API key to the Phase B environment:

```text
APPLE_ENVIRONMENT=Sandbox
APPLE_API_KEY_ID=<key id>
APPLE_API_ISSUER_ID=<issuer id>
APPLE_API_PRIVATE_KEY_PATH=secrets/SubscriptionKey_<key id>.p8
```

Ask Apple to send the V2 `TEST` notification:

```bash
cd backend
npm run phase-b:apple-test
```

The command prints only Apple's test-notification token. Check Apple's recorded delivery result with:

```bash
npm run phase-b:apple-test -- <testNotificationToken>
```

Then exercise the real subscription lifecycle with a sandbox/TestFlight tester. Record the durable state after each transition with:

```bash
npm run phase-b:state
```

Expected Apple transitions:

| Scenario | Durable state |
| --- | --- |
| Initial purchase / renewal | `active` |
| Auto-renew disabled but paid period remains | `active` |
| Billing retry with valid grace-period expiry | `grace` |
| Expired after grace | `inactive` |
| Refund/revocation | `inactive` |
| Upgrade supersedes old transaction | old entitlement `inactive`; current entitlement wins |
| Duplicate notification UUID | no state change |
| Older `signedDate` after newer event | no state change |

After every transition to `inactive`, an access token issued while the subscription was active must immediately receive `402 subscription_required` on `/v1/translate`.

## 4. Google Play internal track / RTDN

Configure the Play Console RTDN topic and an authenticated Pub/Sub push subscription targeting:

```text
https://<staging-host>/v1/store/google/notifications
```

Set that exact URL as `GOOGLE_PUBSUB_AUDIENCE` and configure the push service-account email as `GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL`.

Use **Send test notification** in Play Console first. Google sends an authenticated payload containing `testNotification`; the backend accepts it as a verified no-op and does not call the Android Publisher subscription API or create an entitlement.

Then install the internal-track build with a Play license tester and exercise:

| Scenario | Durable state |
| --- | --- |
| Initial purchase / renewal | `active` |
| Canceled but current paid period | `active` |
| Billing grace period | `grace` |
| Account hold | `inactive` |
| Paused / pending / expired | `inactive` |
| Upgrade/downgrade with linked purchase token | new entitlement active; linked old entitlement inactive |
| Duplicate Pub/Sub `messageId` | no second Play API lookup/state change |
| Older `eventTimeMillis` after newer event | no state change |

RTDN is treated only as a change signal. Subscription state always comes from a fresh `purchases.subscriptionsv2.get` lookup.

## 5. Safe state inspection

`npm run phase-b:state` opens the configured SQLite database read-only and prints only pseudonymous entitlement records. It never prints or stores raw Apple JWS payloads, Play purchase tokens, message text, translations, or store-account profiles.

## Exit criteria for Phase B

Phase B is complete only when both stores have produced real lifecycle deliveries into staging and the recorded matrix shows:

- correct active/grace/inactive transitions;
- duplicate and stale events do not roll state backward;
- upgrades retire the replaced Play entitlement;
- previously issued cloud tokens fail immediately after durable revocation/inactivity;
- local keyboard typing remains unaffected throughout store-state changes.
