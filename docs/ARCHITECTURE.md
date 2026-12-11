# Architecture

## Outgoing request flow

`Key input -> Local source composer -> Keyboard state -> debounce -> /v1/translate -> Preview + semantic mirror + stable prefix -> guarded host insertion`

The translation request contains the full current composition, not isolated words. One bounded previous-message context pair is included only after the user finishes a translation and continues with the same language pair.

## Input composition

### Latin / Russian

- Locale-aware QWERTY/AZERTY/QWERTZ/Turkish-Q layouts.
- Long-press diacritics for the supported Latin source languages.
- Locale-aware Shift plus number/symbol pages and multiline Return input.
- Russian Cyrillic layout.

### Korean

- Fully local Hangul syllable composition.
- Compound vowels, compound finals, shifted consonants, final-to-next-syllable movement, and decomposing backspace.
- No network dependency for typing.

### Simplified Chinese

- Local Pinyin buffer and candidate bar.
- `shared/pinyin_lexicon.tsv` is generated from a pinned Apache-2.0 Rime Simplified-Pinyin dictionary plus a small first-party chat supplement; platform assets are synchronized copies.
- Exact weighted phrase matches are preferred. Bounded beam segmentation is used only when the full Pinyin string has no exact entry.
- Chinese punctuation is emitted locally; spaces commit candidates without inserting Western spaces, and apostrophes can separate ambiguous Pinyin syllables.

The runtime lexicon contains 39,009 normalized Pinyin keys built from 65,125 weighted upstream entries plus the first-party supplement. It is lazy-loaded on first Chinese input and cached for that keyboard session.

## Language switching and preferences

Source and target languages are selected inside the keyboard. Recent targets remain one tap away. Native/source language is the canonical cross-component preference: Android stores it in app-private preferences; iOS shares it through the App Group when Full Access is available and keeps a keyboard-local mirror so basic typing preferences still persist without Full Access. Target language, tone, Live/Review mode, and recent targets stay keyboard-local. The keyboard only applies an externally changed source language when no source draft is active.

Regional detected BCP-47 values are mapped conservatively to supported targets: exact tag first, then recognized base-language aliases. Simplified-Chinese `zh` variants map to `zh-Hans`; Traditional-Chinese tags remain unmatched until a Traditional target is explicitly supported.

## Translation boundary

Both mobile clients use the same request/response contract. They never ship Gemini/OpenAI credentials.

`iOS/Android -> POST /v1/translate -> Provider adapter -> Gemini (default) or OpenAI (optional)`

The backend validates body size/language/tone, bounds context, rate-limits by client IP, never logs message payloads, uses provider structured output, and returns translation, semantic mirror, confidence, warnings, detected source language, and optional stability metadata. Development mode can optionally require `X-Client-Token`; store mode requires a verified cloud-access bearer token and applies an entitlement quota.

## Live insertion

Live insertion is deliberately append/replace based rather than a second text editor.

1. The provider proposes `stableSourceText` and `stableTranslation`.
2. The backend accepts them only when they are exact prefixes of the request source and returned translation.
3. A platform-neutral tracker decides whether the next host operation is append, replace, or no-op.
4. The platform host adapter verifies cursor/document context before touching existing host text.
5. If verification fails, the keyboard switches to Review mode and stops automatic host edits.

The unstable translation tail remains in the keyboard preview. `Finish` replaces/appends only the remaining target text when the latest translation matches the current source draft.

## Incoming translation

Incoming translation reuses the same endpoint with `sourceLanguage: "auto"`, `liveMode: false`, and `includeMeaningCheck: false`.

### Android

`ACTION_PROCESS_TEXT / ACTION_SEND -> IncomingTranslationActivity -> explicit Translate action -> HttpTranslationClient -> translated text + detected language -> optional one-shot reply target -> IME`

The activity uses app-private preferences shared with the IME. It has no provider logic and does not persist message content.

### iOS

`Host-provided text -> IncomingTranslateAction -> ConfiguredTranslationService -> translated text + detected language -> optional App Group reply target -> keyboard`

The App Group stores only native language and one pending reply target. The App Group identifier and translation endpoint are configured once in `ios/project.yml` and expanded into target plist/entitlement files. Keyboard source drafts, translations, context, tone, mode, and recent targets remain outside the shared container.

## Sensitive fields

Android bypasses translation state and commits raw input directly in password fields and editors marked `IME_FLAG_NO_PERSONALIZED_LEARNING`. The keyboard does not perform personalized learning. iOS secure fields follow system keyboard behavior; cloud translation additionally requires Full Access. The iOS keyboard and incoming extension include privacy manifests for their `UserDefaults` usage.


## Store entitlement boundary

The containing apps own StoreKit 2 / Google Play Billing. They send verified store proof to `POST /v1/entitlement/verify`; the backend verifies it with Apple/Google, derives a keyed pseudonymous store subject, and returns an anonymous signed cloud-access token. Keyboard and incoming-translation components cache only the access token/expiry needed for cloud calls and do not contain purchase SDK logic.

Store mode uses separate entitlement-verification throttling plus per-entitlement translation quota. `entitlement-subject.mjs` owns store-identity pseudonymization and `access-policy.mjs` owns translation authorization/quota. M6 adds a durable entitlement/event store behind that boundary: purchase verification seeds it, Apple/Google lifecycle notifications update it, and every store-mode translation checks current durable state before quota/provider use. The HTTP translation route still does not interpret store identity or bearer-token structure. Local keyboard composition is never subscription-gated.


## M6 lifecycle boundary

`App Store V2 / Play RTDN -> store-specific verification -> normalized entitlement lifecycle -> SQLite entitlement store -> access policy`. The persisted data is limited to pseudonymous entitlement state and event/version metadata. Raw purchase tokens/JWS notification bodies and message/translation content are not persisted. SQLite is the current single-instance implementation; a shared store is deferred until deployment topology requires one.
