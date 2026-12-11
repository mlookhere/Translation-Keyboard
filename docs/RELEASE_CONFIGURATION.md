# Release configuration

Run `python3 tools/verify_release.py --env backend/.env.production` after replacing all placeholders and before store submission.

## iOS

Replace `com.example.*` bundle IDs, `group.com.example.*` App Group, `https://api.example.com`, subscription product IDs, Privacy Policy URL, and Terms URL in `ios/project.yml`. Configure the 10-character `DEVELOPMENT_TEAM` and distinct extension bundle IDs beneath the containing app's bundle ID, register the non-placeholder App Group for the app/keyboard/Action targets, enable In-App Purchases for the containing app, and create matching StoreKit products in App Store Connect. Add the final `App/Assets.xcassets/AppIcon.appiconset` branding assets before release. Production backend verification also needs `APPLE_ENVIRONMENT=Production`, the numeric `APPLE_APP_ID`, matching product IDs, and the official Apple Root CA - G3 DER certificate (see `backend/certs/README.md`). The strict verifier checks every configured root against the approved SHA-256 fingerprint regardless of filename; adding a different official root requires a reviewed allowlist update.

## Android

Provide `ANDROID_APPLICATION_ID`, `TRANSLATION_BASE_URL`, and `PLAY_SUBSCRIPTION_PRODUCT_ID` for the release build, or replace the development defaults. Set production Privacy Policy/Terms URLs with Gradle properties or environment variables. Add a final launcher/adaptive icon and reference it from the manifest. Release signing reads `ANDROID_KEYSTORE_PATH`, `ANDROID_KEY_ALIAS`, `ANDROID_KEYSTORE_PASSWORD`, and `ANDROID_KEY_PASSWORD`. Create the matching subscription/base plans in Play Console and grant the backend service account access to the app's subscriptions.

## Backend

Production requires `ACCESS_MODE=store`, an HTTPS deployment, a persistent `ENTITLEMENT_DB_PATH`, distinct random `ACCESS_TOKEN_SECRET` and `ENTITLEMENT_SUBJECT_SECRET` values of at least 32 characters each, an explicit stable provider model, `PRODUCTION_DATA_USE_ACK=true`, Apple product/bundle configuration and root certificate, and Google Play package/product/service-account configuration. The committed `backend/package-lock.json` is required; install using `npm ci --ignore-scripts` and retain lockfile immutability. Keep both entitlement secrets, provider keys, service-account JSON, signing keys, and store credentials in the deployment secret manager, never in the repository.

Select `gemini` or `openai` and an explicitly reviewed stable model available to your provider account rather than a `*-latest` alias. Do not use a development `.env.local` as production configuration.

## Reverse proxy and rate limits

Leave `TRUSTED_PROXY_ADDRESSES` empty by default. The backend uses the direct socket peer and ignores forwarded headers. Behind a verified single-hop HTTPS reverse proxy, configure only the exact direct proxy IP addresses (comma-separated literals, not CIDRs or hostnames). The proxy must replace, not append or preserve, the incoming `X-Real-IP` header with the actual client address. Restrict backend ingress to that proxy and verify the observed socket peer before enabling trust. Do not enable this setting for a shared or unverified intermediary or where the proxy cannot guarantee header replacement. Missing or malformed forwarded addresses fall back to the peer; `X-Forwarded-For` is ignored.

The translation endpoint applies its client-address limit before entitlement authorization; the entitlement verification endpoint also uses the resolved address. Defaults are 30 translation requests and 10 entitlement verification requests per client per minute. The separate authenticated entitlement quota remains 1,200 valid translation requests per hour. Clients sharing the same public IP still share the address limit. These are single-process fixed-window counters; each limiter tracks at most 10,000 active keys, rejecting new keys at capacity instead of evicting active quotas. Counters reset on process restart, unlike durable entitlement state. These limits are not a distributed quota or DDoS defense.

Before staging or production exposure, confirm the actual hosting topology, test separate clients through the intended ingress, verify that caller-supplied forwarding headers cannot change client identity, and confirm 429/Retry-After responses and continued entitlement revocation enforcement. If the hosting platform cannot satisfy this trust policy, leave proxy trust disabled and address shared-IP throttling at the ingress before launch. Do not loosen quotas merely to compensate for an unverified proxy.

## Strict release gate

`tools/verify_release.py` intentionally fails while branding assets, real store identifiers, policy URLs, certificates, lockfile, signing inputs, or production secrets remain placeholders. The credential-free regression suite (`python3 tools/test_verify_release.py -v`) runs in mandatory integrity CI and exercises synthetic provider, iOS identity and certificate-fingerprint checks. It does not replace the actual strict release gate. The normal project verifier is for development; the strict verifier is the pre-submission gate. Store product IDs, package/bundle IDs, and the public API URL are cross-checked so the client and backend cannot silently ship against different products.


## M6 lifecycle endpoints

For Apple, configure App Store Server Notifications V2 to post to `PUBLIC_TRANSLATION_BASE_URL/v1/store/apple/notifications`. For Google Play, configure authenticated Pub/Sub push to `PUBLIC_TRANSLATION_BASE_URL/v1/store/google/notifications`, set `GOOGLE_PUBSUB_AUDIENCE` to that exact endpoint URL, and set `GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL` to the push-auth service account. SQLite requires a single backend instance with persistent disk; choose a shared durable implementation before public release if the deployment is multi-instance or ephemeral.
