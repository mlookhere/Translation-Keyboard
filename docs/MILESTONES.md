# Development milestones

## M0 — scaffold ✅

Native iOS keyboard extension, Android IME shell, in-keyboard source/target switching, live preview/Meaning Check surface, Review insertion, Korean core, and initial Chinese Pinyin interface.

## M1 — MVP typing ✅

Weighted Simplified-Chinese Pinyin dictionary from pinned Apache-2.0 Rime data plus chat supplement; Korean Hangul composition; supported Latin/Russian layouts; accents and Vietnamese tone combinations; local symbols/numbers; locale-aware Shift; multiline Return; one-tap recent targets; local typing remains network-independent.

## M2 — translation backend ✅

Provider-neutral `/v1/translate`, Gemini development adapter, optional OpenAI adapter, natural translation + Meaning Check + confidence/warning, bounded prior-message context, body/time/rate limits, provider error sanitization, benchmark harness, and no raw-message logging.

## M3 — guarded stable live insertion ✅

Validated stable prefixes, append/replace planner, cursor/document verification, stale-source protection, safe rollback/fallback to Review, Finish flow, persisted keyboard preferences, cancelled stale Android HTTP requests, and sensitive-field boundaries.

## M4 — incoming text translation ✅

Auto-detected incoming translation through Android PROCESS_TEXT/share and iOS Action extension, explicit copy/use, regional language mapping, consume-once reply-target handoff, companion native-language setting, App Group privacy configuration, and no screen/notification/clipboard scraping.

## M5 — store product implementation ✅

StoreKit 2 purchase/trial/current-entitlement/restore flow; Play Billing 9.1.0 products/offers/purchase/restore flow; server-side Apple/Google verification; anonymous signed cloud-access token; store-mode translation gate; entitlement and traffic rate limits; paid-access quota; local typing remains free; explicit stable production model requirement; production provider-data-use acknowledgement; release signing/config hooks; privacy/store/release documentation; and strict pre-submission verifier.

## M6 — subscription lifecycle and release hardening 🚧

The durable lifecycle foundation is implemented, and Phase B tooling has started: SQLite entitlement/event state, App Store Server Notifications V2 handling, authenticated Google RTDN handling, lifecycle-aware access policy, linked Play purchase retirement, deterministic lifecycle matrix, Apple sandbox TEST-notification probe, Play Console test-notification acceptance, staging configuration verification, and safe entitlement-state inspection. Real sandbox/TestFlight/internal-track lifecycle deliveries, deployment-topology decision, optional shared quota, and public-release device/benchmark/rollout work remain. See `M6_PLAN.md` and `M6_PHASE_B.md`.

Voice translation, camera translation, and conversation/message history remain permanent product exclusions.
