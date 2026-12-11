# Privacy and store-disclosure draft

This file describes the codebase as implemented. Final App Store privacy answers, Google Play Data Safety answers, and the published privacy policy must be reviewed again immediately before submission because provider/store policies can change.

## Runtime data map

Cloud translation sends the current source text, target/source language codes, tone, optional Meaning Check request flag, and at most one previous completed source/translation pair to the configured backend and translation provider. The codebase does not persist that message content on the backend and does not log source text, translations, provider payloads, Pinyin input, clipboard contents, or semantic mirrors.

Incoming translation runs only after explicit user selection/share/action. There is no screen scraping, notification interception, accessibility reading, OCR, contact access, location access, advertising SDK, or background clipboard monitoring.

Store entitlement verification sends an App Store signed transaction or Google Play purchase token to the backend. These proofs are verified and converted to an anonymous signed access token; the application code does not persist the raw proof server-side. The access token contains a keyed HMAC pseudonym of the store identity, platform, product ID, issue time, and expiry. The pseudonym key is separate from the bearer-token signing key in production.

Android password fields and fields marked `IME_FLAG_NO_PERSONALIZED_LEARNING` bypass cloud translation state. iOS local typing continues without Full Access; cloud translation and shared App Group handoff require the permissions described during onboarding.

## Provider release rule

The development Gemini key may remain on the Gemini free tier. It is not approved as the public production route. Before shipping, use a provider/tier whose current terms match the privacy policy and set `PRODUCTION_DATA_USE_ACK=true` only after that review. The current Gemini pricing documentation states free-tier content may be used to improve Google's products and paid-tier content is not.

The optional OpenAI adapter sends `store: false`; provider terms still need a current review before selecting it for production.

## Store answer preparation

Treat purchase/entitlement information conservatively when completing store questionnaires because signed transactions and purchase tokens are transmitted to the developer backend for app functionality even though raw proofs are processed transiently. Do not claim that no data leaves the device: cloud translation necessarily sends user-entered message content to the configured backend/provider.

No analytics SDK is bundled in M5. Use App Store Connect/Xcode crash diagnostics and Google Play Android vitals for the first release. If M6 adds a remote diagnostics vendor, it must exclude message/translation content and trigger a fresh privacy-disclosure review.
