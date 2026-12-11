# Release configuration

Run `python3 tools/verify_release.py --env backend/.env.production` after replacing all placeholders and before store submission.

## iOS

Replace `com.example.*` bundle IDs, `group.com.example.*` App Group, `https://api.example.com`, subscription product IDs, Privacy Policy URL, and Terms URL in `ios/project.yml`. Configure the 10-character `DEVELOPMENT_TEAM` and distinct extension bundle IDs beneath the containing app's bundle ID, register the non-placeholder App Group for the app/keyboard/Action targets, enable In-App Purchases for the containing app, and create matching StoreKit products in App Store Connect. Add the final `App/Assets.xcassets/AppIcon.appiconset` branding assets before release. Production backend verification also needs `APPLE_ENVIRONMENT=Production`, the numeric `APPLE_APP_ID`, matching product IDs, and the official Apple Root CA - G3 DER certificate (see `backend/certs/README.md`). The strict verifier checks every configured root against the approved SHA-256 fingerprint regardless of filename; adding a different official root requires a reviewed allowlist update.

## Android

Provide `ANDROID_APPLICATION_ID`, `TRANSLATION_BASE_URL`, and `PLAY_SUBSCRIPTION_PRODUCT_ID` for the release build, or replace the development defaults. Set production Privacy Policy/Terms URLs with Gradle properties or environment variables. Add a final launcher/adaptive icon and reference it from the manifest. Release signing reads `ANDROID_KEYSTORE_PATH`, `ANDROID_KEY_ALIAS`, `ANDROID_KEYSTORE_PASSWORD`, and `ANDROID_KEY_PASSWORD`. Create the matching subscription/base plans in Play Console and grant the backend service account access to the app's subscriptions.

## Backend

Production requires `ACCESS_MODE=store`, an HTTPS deployment, a persistent `ENTITLEMENT_DB_PATH`, distinct random `ACCESS_TOKEN_SECRET` and `ENTITLEMENT_SUBJECT_SECRET` values of at least 32 characters each, an explicit stable provider model, `PRODUCTION_DATA_USE_ACK=true`, Apple product/bundle configuration and root certificate, and Google Play package/product/service-account configuration. The committed `backend/package-lock.json` is required; install using `npm ci --ignore-scripts` and retain lockfile immutability. Keep both entitlement secrets, provider keys, service-account JSON, signing keys, and store credentials in the deployment secret manager, never in the repository.

Select `gemini` or `openai` and an explicitly reviewed stable model available to your provider account rather than a `*-latest` alias. Do not use a development `.env.local` as production configuration.

## Strict release gate

`tools/verify_release.py` intentionally fails while branding assets, real store identifiers, policy URLs, certificates, lockfile, signing inputs, or production secrets remain placeholders. The credential-free regression suite (`python3 tools/test_verify_release.py -v`) runs in mandatory integrity CI and exercises synthetic provider, iOS identity and certificate-fingerprint checks. It does not replace the actual strict release gate. The normal project verifier is for development; the strict verifier is the pre-submission gate. Store product IDs, package/bundle IDs, and the public API URL are cross-checked so the client and backend cannot silently ship against different products.


## M6 lifecycle endpoints

For Apple, configure App Store Server Notifications V2 to post to `PUBLIC_TRANSLATION_BASE_URL/v1/store/apple/notifications`. For Google Play, configure authenticated Pub/Sub push to `PUBLIC_TRANSLATION_BASE_URL/v1/store/google/notifications`, set `GOOGLE_PUBSUB_AUDIENCE` to that exact endpoint URL, and set `GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL` to the push-auth service account. SQLite requires a single backend instance with persistent disk; choose a shared durable implementation before public release if the deployment is multi-instance or ephemeral.
