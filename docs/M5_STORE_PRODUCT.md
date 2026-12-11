# M5 — store product implementation

M5 turns the M1–M4 keyboard into a subscription-gated cloud product while keeping local keyboard input free.

## Product boundary

The subscription gates cloud translation, Meaning Check, live translated insertion, and incoming cloud translation. Latin/Russian typing, Hangul composition, Simplified-Chinese Pinyin/candidates, local language switching, space/backspace/return, and the system next-keyboard control stay available without a subscription or network.

The containing apps own StoreKit 2 / Google Play Billing. Keyboard components do not contain purchase SDK logic. They consume a small cached backend access token.

## Entitlement flow

```text
StoreKit / Play Billing
        ↓
verified store proof
        ↓
POST /v1/entitlement/verify
        ↓
Apple / Google server verification
        ↓
anonymous signed cloud-access token
        ↓
keyboard / incoming extension
        ↓
POST /v1/translate
```

The backend does not persist raw transaction JWS values, Google purchase tokens, message text, translations, or conversation history. Its access-token subject is a deterministic HMAC pseudonym of the store identity, using a secret separate from bearer-token signing in production.

## Implemented

- StoreKit 2 products, trial eligibility, purchase, current-entitlement refresh, transaction updates, unfinished-transaction cleanup after service delivery, and explicit Restore via `AppStore.sync()`.
- Play Billing 9.1.0 products/offers, trial display, purchase updates, restore/query purchases, backend verification, and acknowledgement after access is granted.
- Server-side Apple signed-transaction verification with Apple's official Node library.
- Server-side Google `purchases.subscriptionsv2` verification.
- `ACCESS_MODE=development|store`.
- Keyed pseudonymous store subjects, anonymous HMAC cloud-access tokens, and paid request quota.
- Separate entitlement-verification rate limit.
- Stable production model requirement and provider-data-use acknowledgement guard.
- Release HTTPS placeholders, Android release-signing environment hooks, store/privacy/release documentation, and release verifier.
- Strict release gate for matching store IDs/endpoints, production Apple environment/app ID, signing, trusted roots/service account, backend lockfile, and final launcher icons.

## Known M5 lifecycle boundary

M5 access tokens remain stateless. M6 is intentionally reserved for App Store Server Notifications V2 / Google RTDN plus durable anonymous entitlement state. The new `access-policy` and `entitlement-subject` seams let lifecycle state be added without rewriting translation routing or changing the anonymous store identity model.
