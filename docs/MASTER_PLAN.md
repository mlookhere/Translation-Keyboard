# Translation Keyboard — master plan

## Recovery checkpoint (2026-12-10)

This repository was empty at initial preflight. The previous project was distributed as a v0.6.1 source archive, not committed here. The recovered archive is `translate-keyboard-m6-phase-b-0.6.1-safe.zip` (137 files; SHA-256 `dafad7b6bc6145c5c9084ef67f8f57fa64826850d0d511d6f277ed7c5d975e72`). Archive integrity was verified. Prior milestone completion is documented in that archive, not independently established by repository CI. Restore the source rather than rebuilding completed milestones. No source, CI, store or release validation is implied by this planning commit.

## Product and scope

Native Swift iOS keyboard and Kotlin Android IME with companion apps. Type in a familiar language, translate into a natural target-language message, and optionally check recipient meaning in the source language. Chinese Pinyin and Korean Hangul are mandatory. In-keyboard source/target switching, four recent targets, Natural/Casual/Formal tones, Review and guarded Live modes, and explicit incoming selected/shared-text translation and reply-language handoff. Local typing stays free and network-independent; cloud translation is a store-managed paid entitlement. No accounts, ads, OCR, screen/notification scraping, voice/camera translation, message history or third-party analytics.

Preserve the recovered architecture: provider-neutral POST /v1/translate; small Node backend, Gemini development adapter, optional OpenAI adapter, server-side credentials, no raw message logging. Source platform targets from archive: iOS 18+ and Android API 28+; verify compatible supported build SDKs and tooling before upgrades. Keep components focused (DRY/KISS/YAGNI/SOLID).

## Prior milestones (archive-reported; verification pending)
- M0–M1: native scaffolds, typing/composition and weighted Pinyin lexicon.
- M2: translation API, provider adapters, Meaning Check and limits.
- M3: guarded live insertion, stale-response protection and Review fallback.
- M4: incoming text, explicit consent and reply-target handoff.
- M5: StoreKit/Play Billing, server verification, anonymous cloud access and release foundations.
- M6 Phase A: durable entitlement lifecycle state, authenticated Apple/Google notifications and revocation-aware access.
- M6 Phase B started: deterministic lifecycle matrix, sandbox test tooling and staging verifier. Real store deliveries and release validation remain outstanding.

## Ordered integration plan

1. **Recover source baseline.** Import all 137 recovered files under repository root (strip the archive wrapper directory) after scanning for secrets, preserving executable scripts, licensing, canonical Pinyin assets and original documentation. Compare archive manifest/hash and check for missing files. Add no speculative code.
2. **Establish CI and reproduce baseline.** Add non-optional GitHub Actions for backend tests and lifecycle matrix, Python project/release validations appropriate to test configuration, iOS Swift core and simulator build/tests, Android Gradle build/tests, asset/license integrity. Pin compatible toolchains; never convert missing or failing checks into green. Check actual commands against archive documentation. Verify without production credentials and separate live store integration gates.
3. **Resolve baseline defects and compatibility.** Each independently deliverable fix gets its own issue/branch/PR. Preserve secure text boundaries, cursor guards, offline typing and multilingual behavior; verify current SDK/store requirements before changing versions.
4. **M6 Phase B: staging and real lifecycle validation.** One HTTPS staging service, persistent SQLite volume, separate secrets, authenticated Google push and Apple sandbox notification configuration. Reproduce local lifecycle matrix, then validate real Apple sandbox/TestFlight and Google Play internal-track deliveries, replay/order safety, revocation and cached-token denial. Human store-account configuration and real device/store tests are external gates.
5. **Public release hardening.** Verify deployment topology, rate/quota enforcement, stable provider model configuration, data-use disclosures, production signing, privacy, localization, device/host compatibility and quality/latency benchmark. Do not add optional infrastructure unless evidence justifies it.
6. **Release validation.** Run minimum/current OS device matrix across supported host apps, store purchase/restore/subscription transitions, interruption/recovery and privacy scenarios. Publish only after all automated and external acceptance gates pass, then promote verified dev to main through a release PR.

## Delivery protocol

Initial seed may establish main/dev; thereafter one independently deliverable change = one Issue = work/<issue>-<slug> from dev = one PR into dev. PR includes Refs #issue, Result, Implementation, Verification, Risk, Remaining work. Required Actions checks must all succeed; zero/missing/pending/red never pass. On failure inspect logs, fix first causal error; escalate after three failed attempts. Maintain control Issue after merges. Do not commit secrets, .env files or tokens. Keep main as production; dev as integration. No runtime or store completion claims without evidence.
