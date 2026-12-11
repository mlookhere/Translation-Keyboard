# Translation API v1

`POST /v1/translate`

The mobile clients know only this contract. Provider credentials and provider-specific payloads stay on the backend. In `ACCESS_MODE=store`, translation requests also carry `Authorization: Bearer <cloud-access-token>`.

## Entitlement verification

`POST /v1/entitlement/verify` accepts either an App Store signed transaction or a Google Play package/product/purchase-token proof. The backend verifies the proof with the store and returns a short client-facing object containing an anonymous signed access token, expiry, platform, and product ID. Raw proofs are not returned to the keyboard.

## Request

```json
{
  "sourceText": "I will probably arrive after work.",
  "sourceLanguage": "en",
  "targetLanguage": "ko",
  "tone": "natural",
  "includeMeaningCheck": true,
  "liveMode": true,
  "context": {
    "previousSource": "Are you still coming tonight?",
    "previousTranslation": "오늘 밤에도 올 거야?"
  }
}
```

`sourceLanguage` may be `auto` for incoming-text translation. `context` is optional and deliberately bounded to the immediately previous finished message. Language codes are BCP-47-compatible tags.


## Incoming request

Incoming selected/shared text reuses the same endpoint without Meaning Check or Live stability:

```json
{
  "sourceText": "안녕하세요",
  "sourceLanguage": "auto",
  "targetLanguage": "en",
  "tone": "natural",
  "includeMeaningCheck": false,
  "liveMode": false
}
```

The current server limit is 2,000 Unicode characters per request.

## Response

```json
{
  "translation": "아마 퇴근 후에 도착할 것 같아요.",
  "stableSourceText": "I will probably arrive",
  "stableTranslation": "아마 도착할 것 같아요",
  "detectedSourceLanguage": "en",
  "meaningCheck": "I will probably arrive after work.",
  "confidence": 0.96,
  "warning": ""
}
```

- `stableSourceText` and `stableTranslation` are both empty outside Live mode or when the model cannot identify a safe prefix.
- The backend discards them unless they are exact prefixes of `sourceText` and `translation` respectively.
- `detectedSourceLanguage` echoes a known source language or contains the detected BCP-47 tag when `sourceLanguage` is `auto`; `und` means uncertain.
- `meaningCheck` is a semantic mirror in the source language, not necessarily a literal reverse translation.
- `confidence` is a provider/model estimate used only as a UI signal.
- `warning` is empty when no material ambiguity is detected. It is returned in the source language for known-source/outgoing requests and in the target language for `sourceLanguage: "auto"` incoming requests.

## Error shape

```json
{
  "error": {
    "code": "rate_limited",
    "message": "Please try again shortly."
  }
}
```

The mobile UI never exposes provider-specific errors or credentials. `subscription_required` (HTTP 402) tells the companion app/keyboard that store access must be refreshed. `quota_reached` (HTTP 429) is distinct from coarse `rate_limited` traffic protection.
