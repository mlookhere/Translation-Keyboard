# Translate Keyboard — M6 Phase B Started (0.6.1)

Native iOS and Android keyboards that let a user type in a familiar source language and produce a natural target-language message. Outgoing messages include an optional source-language **Meaning Check**; M4 adds user-invoked incoming-text translation and reply-language handoff.

M1–M5 are implemented and harmonized. M6 Phase A is implemented, and Phase B has started with deterministic lifecycle validation, Apple sandbox TEST-notification tooling, Google Play Console test-notification support, staging configuration verification, and safe durable-state inspection. Real store sandbox/TestFlight/internal-track lifecycle delivery still requires configured Apple/Google test infrastructure.

## Platform policy

- **iOS:** iOS 18.0+; build with Xcode 26 / iOS 26 SDK or later.
- **Android:** minSdk 28 (Android 9); compileSdk/targetSdk 37 (Android 17); AGP 9.3.0, Gradle 9.5.0, JDK 17.

## Engineering principles

- **YAGNI:** no accounts, ads, OCR, screen scraping, notification interception, third-party analytics SDK, or speculative M6 services. Voice translation, camera translation, and conversation/message history are permanent product exclusions.
- **KISS:** native keyboard/extensions, small state objects, one translation contract, small Node backend.
- **DRY:** one provider-neutral contract, one canonical Pinyin asset, shared translation transports, small shared preference handoffs.
- **Modular:** composition, layout, translation state, networking, live host synchronization, incoming-text UI, store verification, access policy, provider adapters, and HTTP routing have separate responsibilities.
- **SOLID:** platform UI depends on small service contracts; backend routing depends on an access-policy boundary; store identity normalization is shared instead of duplicated; abstractions exist only where a second implementation or M6 lifecycle substitution is known.

## Supported source keyboards

English, Spanish, Portuguese, French, German, Italian, Indonesian, Turkish, Vietnamese, Russian, Korean, and Simplified Chinese (Pinyin). Vietnamese long-press alternates include combined tone-mark forms rather than only base diacritics.

The companion app exposes the same native/source-language setting used by incoming translation. With iOS Full Access enabled, the keyboard synchronizes that setting only when no source draft is active; without Full Access, a keyboard-local mirror keeps basic local typing preferences usable.

The target list additionally includes Japanese, Arabic, Hindi, Bengali, Urdu, Persian, Thai, Filipino, Malay, Dutch, Polish, Ukrainian, Hebrew, Swahili, Romanian, Greek, Czech, Swedish, Norwegian, Danish, and Finnish.

## Outgoing translation

- Source/target selection stays inside the keyboard.
- Four recent targets remain one tap away.
- Natural / Casual / Formal tone.
- Live mode commits only validated stable translated prefixes.
- Review mode keeps translation manual.
- Meaning Check shows the sender, in their source language, how the recipient is likely to understand the outgoing translation.
- Provider/model credentials remain server-side.

See `docs/M3_STABLE_INSERTION.md` for live-insertion invariants.

## Incoming translation — M4

Incoming text uses the same endpoint with:

```json
{
  "sourceLanguage": "auto",
  "includeMeaningCheck": false,
  "liveMode": false
}
```

The response includes `detectedSourceLanguage`, which can be mapped to a supported keyboard target for the next reply.

### Android

`IncomingTranslationActivity` is registered for:

- `ACTION_PROCESS_TEXT` with `text/plain`;
- `ACTION_SEND` with `text/plain` as a share fallback.

The activity displays the translation, detected language/confidence, and any understandable warning. It can copy the translation, and when PROCESS_TEXT says the host selection is writable, it can return the translated text as the processed result. Copied chat translations are marked sensitive so compatible Android clipboard UIs can hide the preview.

**Reply in <language>** stores a one-shot target suggestion synchronously. The IME consumes it only when no outgoing source draft is active, checking both editor start and keyboard-window visibility so host lifecycle differences do not lose the handoff.

### iOS

`IncomingTranslateAction` is a text-only Action extension. It accepts host-provided attributed text or text `NSItemProvider` content, translates it, and lets the user return the translation to compatible hosts, copy it, or choose the detected language for the next reply.

The containing app, keyboard, and Action extension share the App Group configured by `APP_GROUP_IDENTIFIER` in `ios/project.yml` (development default: `group.com.example.translatekeyboard`).

Only the current native/source language and one pending reply-target suggestion use that App Group. Drafts, translations, tone, mode, recent targets, and conversation context are not shared there. The shared preference helper never falls back to per-extension defaults; if the App Group is unavailable, incoming translation fails closed instead of silently using the wrong language or losing a reply suggestion.

The Action extension can only translate text a host app supplies to the extension flow; it does not inspect arbitrary screen content.

See `docs/M4_INCOMING.md`.

## Chinese input

`shared/pinyin_lexicon.tsv` is generated from Rime's Apache-2.0 `rime-pinyin-simp` dictionary pinned to commit `0c6861ef7420ee780270ca6d993d18d4101049d0`, plus a small first-party chat supplement.

The runtime asset contains 39,009 normalized Pinyin keys built from 65,125 weighted upstream entries, capped to eight unique candidates per key. It lazy-loads on first Chinese use.

Rebuild and sync:

```bash
python3 tools/build_pinyin_lexicon.py /path/to/pinyin_simp.dict.yaml shared/pinyin_lexicon.tsv \
  --supplement shared/pinyin_chat_supplement.tsv
./tools/sync_pinyin_assets.sh
```

Licensing/source details are in `third_party/rime-pinyin-simp/` and `docs/CHINESE_LEXICON.md`.

## Backend

`backend/` is a small Node 22.13+ service exposing:

```text
POST /v1/translate
POST /v1/entitlement/verify
POST /v1/store/apple/notifications
POST /v1/store/google/notifications
```

Development default:

```text
TRANSLATION_PROVIDER=gemini
GEMINI_MODEL=gemini-3.7-flash
```

Optional adapter:

```text
TRANSLATION_PROVIDER=openai
OPENAI_MODEL=<explicit model>
```

Start/test:

```bash
cd backend
npm ci --ignore-scripts
npm test
npm start
```

### Translation benchmark and quality review

After starting the local development backend, open a separate PowerShell terminal in the repository root:

```powershell
Set-Location backend
$env:TRANSLATION_BASE_URL = 'http://127.0.0.1:8787'
$env:BENCHMARK_TIMEOUT_MS = '30000'
npm run benchmark
$LASTEXITCODE
```

The benchmark sends the 12 synthetic fixtures in `backend/benchmarks/cases.json` sequentially. A run may incur provider charges. Use your configured test provider, not real conversation text. If the local backend uses a client token, supply the matching private `APP_CLIENT_TOKEN` environment variable in the benchmark terminal. For store-mode staging, set `TRANSLATION_BASE_URL` to the verified HTTPS staging origin and privately supply `BENCHMARK_ACCESS_TOKEN` with a valid staging entitlement bearer token. Never commit either token, put it in command history, or share it with benchmark output. Clear the token variables when finished. The benchmark reads its terminal environment, not the server's private env file. Remote cleartext HTTP and redirects are rejected.

Exit code 0 means every request returned nonempty translation and Meaning Check fields; exit code 1 means a request or configuration failed. The per-request deadline covers the response body. The p50 and p95 values use nearest-rank percentiles of successful requests only; report failures alongside latency. With only 12 cases, p95 is effectively the slowest successful request, not a reliable production-tail estimate. Warning presence is recorded as a boolean; tokens, source text, translated text, provider errors and warnings are not printed. The benchmark does not measure linguistic quality.

For human quality acceptance, use the same synthetic phrases in Review mode, including the English-to-Korean casual/formal, Korean-to-English, English-to-Simplified-Chinese and Chinese-to-English fixtures. Have a bilingual reviewer compare source, translation and Meaning Check for meaning preservation (especially negatives, time, uncertainty and implied subjects), natural phrasing, requested politeness/register, and absence of invented details. Exercise Chinese Pinyin candidate selection and Korean Hangul composition/backspace separately from cloud translation. Record case ID, provider/model, device/OS, source revision, pass/fail and a short non-sensitive reason. A material meaning error blocks quality acceptance; a passing transport benchmark alone does not clear this gate. Record repeated runs under comparable network conditions for latency; set a product latency target before release. Do not publish actual user messages or credentials in issue reports.

Phase B lifecycle validation:

```bash
python3 tools/verify_phase_b.py --env backend/.env.phase-b
cd backend
npm run phase-b:matrix
npm run phase-b:start
# In a separate backend terminal with the same .env.phase-b:
npm run phase-b:apple-test
npm run phase-b:apple-test -- <testNotificationToken>
npm run phase-b:state
```

The staging start, Apple probe and state inspector read `backend/.env.phase-b` directly when run from `backend/`, ignoring inherited application configuration. Validate the private file first, configure a dedicated staging database on persistent storage, and never use the ordinary development start command for store testing. The Apple command requests/checks the official sandbox V2 `TEST` notification. Google Play Console's authenticated **Send test notification** payload is accepted as a verified no-op before real internal-track subscription lifecycle testing. Full setup and exit criteria are in `docs/M6_PHASE_B.md`.

Development mode bounds message/context sizes, rate-limits by IP, and can optionally accept `X-Client-Token`. Store mode verifies Apple/Google subscription proof, persists only pseudonymous entitlement state in the configured SQLite lifecycle store, derives keyed store subjects, issues anonymous signed cloud-access tokens, authorizes translation against current durable entitlement state through the access-policy boundary, applies traffic and paid quota limits, and requires an explicit stable provider model. Invalid or already traffic-limited requests do not consume paid quota. Provider failures are sanitized and source/translation/provider payload text is never logged. The optional OpenAI Responses adapter sends `store: false`.

## iOS development

The project uses XcodeGen:

```bash
cd ios
brew install xcodegen
xcodegen generate
open TranslateKeyboard.xcodeproj
```

Before device testing:

1. replace placeholder bundle IDs;
2. configure signing;
3. change `APP_GROUP_IDENTIFIER` once in `ios/project.yml`, register that group in the Apple Developer portal, and enable it for all three targets;
4. set `TRANSLATION_BASE_URL` under `settings.configs.Debug` in `ios/project.yml` to a reachable HTTPS endpoint for physical Debug builds. The simulator defaults to `http://127.0.0.1:8787`. Configure the separate base release URL before distribution; changing the base alone does not override Debug.

The keyboard uses Full Access for cloud translation and App Group handoff. Local keyboard input remains available without cloud translation.

Core tests:

```bash
cd ios/CorePackage
swift test
```

Cross-platform release invariants:

```bash
./tools/verify_project.py
```

## Android development

Open `android/` in current Android Studio. The project now includes a verified Gradle Wrapper bootstrap JAR plus wrapper launchers. The wrapper downloads Gradle 9.5.0 and verifies the published distribution SHA-256 before use. The bundled bootstrap JAR is the known Gradle 7.5/7.5.1 wrapper binary supplied during development; it can launch the pinned 9.5.0 distribution. On a networked development machine, run `./gradlew wrapper --gradle-version 9.5.0` twice if you want Gradle to refresh the wrapper JAR/scripts themselves to the 9.5.0 generation.

Emulator development defaults to:

```text
http://10.0.2.2:8787
```

Override with:

```text
-PtranslationDebugBaseUrl=https://your-dev-api.example.com
```

The release URL uses the separate `translationBaseUrl` property. Do not change release settings for local testing.

Optional development token:

```text
-PtranslationClientToken=your_token
```

## Download and test native CI builds

Open [Actions](https://github.com/mlookhere/Translation-Keyboard/actions), select a successful Baseline CI run, preferably on `dev`, and download its artifacts. The artifact names contain the tested checkout SHA (the merge checkout for pull-request runs). Artifacts expire after seven days.

- `android-debug-<sha>`: debug APK, installable on compatible Android devices/emulators.
- `ios-simulator-<sha>`: ZIP containing an unsigned simulator application with both extensions; macOS/Xcode Simulator only.
- `android-unit-test-results`: JUnit XML regression reports.

### Windows: start a local translation backend

Install Node 22.13+ and clone this repository. In PowerShell, from the repository root:

```powershell
Set-Location backend
Copy-Item .env.example .env.local # First setup only; do not overwrite existing configuration
notepad .env.local
npm ci --ignore-scripts
npm start
```

Set your own provider API key in `.env.local`, keep `ACCESS_MODE=development` and port 8787 for local testing, and select a provider model your key can access. Keep this file private; never embed provider credentials in a keyboard build. The default Android emulator endpoint reaches the host backend at `10.0.2.2:8787`.

### Windows: install on Android

Install Android SDK Platform-Tools (and Android Studio with the required SDK/JDK for rebuilding). Enable USB debugging on a test phone, authorize your computer, or start an Android Studio emulator. Extract the downloaded Android artifact, then run from its directory:

```powershell
adb devices
adb install -r .\app-debug.apk
```

Open the companion app, enable Translate Keyboard in Android input-method settings, and select it in a text field. If Android rejects an update because the signing keys differ, uninstall the older test installation first (this deletes its local settings).

The downloaded APK uses the emulator host address. It supports local typing on a phone, but cloud translation requires a reachable backend and a matching Debug build. For USB-connected physical-device testing against the Windows backend, build from the repository root in a separate PowerShell window:

```powershell
Set-Location android
.\gradlew.bat :app:assembleDebug "-PtranslationDebugBaseUrl=http://127.0.0.1:8787"
adb reverse tcp:8787 tcp:8787
adb install -r .\app\build\outputs\apk\debug\app-debug.apk
```

Alternatively, replace the Debug URL with a reachable HTTPS test endpoint. Do not expose the unauthenticated development backend publicly. A CI debug APK is not a signed production release.

### macOS: install in iOS Simulator

Extract the downloaded artifact and then the inner simulator ZIP, retaining the application bundle. Start a compatible simulator in Xcode, then run from the extracted application directory's parent:

```bash
xcrun simctl install booted TranslateKeyboard.app
xcrun simctl launch booted com.example.translatekeyboard
```

Enable the keyboard in Settings > General > Keyboard > Keyboards and select it in a text field. Cloud translation requires Full Access and a reachable backend. Simulator App Group and host-extension behavior must be checked separately. For a physical iPhone, use a signed build with registered bundle IDs, App Group entitlements and provisioning (or TestFlight). An unsigned simulator ZIP cannot be sideloaded onto an iPhone, including from Windows.

## Privacy defaults

- Message contents are not persisted by the codebase.
- Raw source/translation text is excluded from application logs and analytics; translation text is still sent to the configured provider for processing.
- Provider secrets stay server-side.
- Android bypasses cloud translation state in password fields and fields marked `IME_FLAG_NO_PERSONALIZED_LEARNING`.
- No personalized typing-history learning is implemented.
- Outgoing context is limited to one previous finished source/translation pair in memory.
- Incoming translation is explicit user action only; no accessibility reading, notification interception, background clipboard monitoring, OCR, or screen scraping.
- iOS privacy manifests declare `CA92.1` for keyboard-private defaults and `1C8F.1` for App Group defaults used by the containing app, keyboard, and Action handoff.

## M5 store product and M6 lifecycle foundation

The containing apps own StoreKit 2 / Play Billing purchase flows; the keyboard/extensions only consume cached cloud access. Store subscription state and cloud-token readiness are presented separately so a temporary backend outage does not misrepresent activation status. Local typing remains free. Production configuration, privacy/store drafts, release signing, release matrix, and the M6 lifecycle boundary are documented in `docs/M5_STORE_PRODUCT.md`, `docs/RELEASE_CONFIGURATION.md`, `docs/PRIVACY_AND_STORE_DISCLOSURES.md`, `docs/STORE_SUBMISSION.md`, `docs/RELEASE_MATRIX.md`, and `docs/M6_PLAN.md`.

M6 Phase A is implemented: store-mode purchase verification seeds a durable pseudonymous entitlement record, Apple V2/Google RTDN lifecycle endpoints update that record, and every paid translation rechecks current lifecycle state before quota/provider use. Phase B has started with a deterministic store lifecycle matrix, Apple sandbox TEST-notification request/status tooling, authenticated Google Play Console test-notification acceptance, a staging verifier, and a read-only pseudonymous entitlement-state inspector. See `docs/M6_PHASE_B.md`. SQLite remains intentionally the single-instance first implementation; the shared-store decision waits for deployment evidence.

The normal verifier validates the development tree. `tools/verify_release.py` is intentionally stricter and will block store submission until real identifiers/endpoints/policy URLs, production store verification credentials, Android signing, a backend lockfile, and final iOS/Android app icons are present. Those branding and secret-bearing release inputs are not faked in the source baseline.

Run normal cohesion checks with:

```bash
python3 tools/verify_project.py
```

Immediately before submission, after replacing placeholders and creating a production backend env file, run:

```bash
python3 tools/verify_release.py --env backend/.env.production
```

## Validation boundary

Baseline CI runs project integrity checks, backend tests and lifecycle matrix, Android Kotlin smoke and mandatory JVM regression tests, Android debug APK assembly, Swift package tests, and an unsigned iOS simulator build with both extensions. Passing these gates does not establish physical-device compatibility, live provider connectivity, signed distribution, PROCESS_TEXT/Action host compatibility, or real store lifecycle delivery. These require separate testing; the backend/provider contract is covered by deterministic tests.
