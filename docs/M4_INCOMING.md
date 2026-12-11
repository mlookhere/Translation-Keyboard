# M4 incoming text translation

M4 adds user-invoked incoming-text translation without reading screens, notifications, clipboards, or conversation history.

## Shared flow

`Selected/shared text -> /v1/translate(sourceLanguage: auto, targetLanguage: native language, includeMeaningCheck: false) -> translated text + detectedSourceLanguage`

Incoming translation does not request Meaning Check because the returned translation is already in the user's native language. `detectedSourceLanguage` is mapped to the closest supported target language and can be saved as the target for the next keyboard reply.

## Android

`IncomingTranslationActivity` handles both:

- `ACTION_PROCESS_TEXT` for text selected in apps that expose Android text actions;
- `ACTION_SEND` with `text/plain` as a share-sheet fallback.

The activity uses the same `HttpTranslationClient` and `AppPreferences` as the IME. It never contains provider-specific logic. Incoming source text is preserved as supplied by the host rather than trimmed before translation. The user must tap **Translate** before any cloud request is made; because this Activity is intentionally exported for PROCESS_TEXT/share integration, that explicit action prevents another app from launching it solely to consume translation quota.

For `ACTION_PROCESS_TEXT`, the activity reads `EXTRA_PROCESS_TEXT_READONLY`. Translation is always viewable; replacing the selected text is offered only when the host says the processed result is writable. A Copy action is available for PROCESS_TEXT and the SEND/share fallback. Copied translations use Android's sensitive-clipboard hint to reduce clear-text clipboard previews on supporting versions.

If the user chooses **Reply in <language>**, the detected language is synchronously stored as a one-shot target suggestion. The IME consumes and removes that suggestion as one operation only when it has no active source draft, preventing an incoming-message action from silently changing an in-progress outgoing message or being reapplied later. The IME checks for it both when an editor starts and when the keyboard window becomes visible.

## iOS

`IncomingTranslateAction` is a text-only Action extension. It accepts host-provided `attributedContentText` or a text `NSItemProvider`, translates it with `ConfiguredTranslationService`, and shows the result in a small UIKit view.

The extension cannot and does not inspect arbitrary text elsewhere on screen. Availability depends on whether the host app supplies text to the system Action extension flow.

Only two values are shared through the App Group configured by `APP_GROUP_IDENTIFIER` in `ios/project.yml`:

- current native/source language, also editable in the containing app;
- one pending reply-target suggestion.

Keyboard mode, tone, recent targets, source drafts, translations, and conversation context are not stored in the App Group. The shared helper does not fall back to ordinary extension-local `UserDefaults`; if the App Group cannot be opened, the Action extension stops before cloud translation and presents a configuration error.

The Action extension lets the user return the translated text to hosts that accept Action-extension output, copy the translated result, or explicitly choose the detected language for the next keyboard reply. The keyboard consumes that suggestion only when it has no active source draft and Full Access is enabled, because consuming the one-shot value requires write access to the shared App Group. The containing app and Action extension use App Group UserDefaults reason `1C8F.1`; the keyboard manifest includes both `1C8F.1` for shared native/reply settings and `CA92.1` for its private keyboard preferences.

## Deliberately excluded

- screen scraping;
- accessibility-service message reading;
- notification interception;
- background clipboard monitoring;
- OCR;
- persistent conversation storage;
- automatic replacement of incoming messages;
- duplicate translation providers or APIs.

## Device QA

Verify both incoming routes with English, Korean, Simplified Chinese, Spanish, and at least one regional BCP-47 tag such as `pt-BR` or `ko-KR`.

Android: test PROCESS_TEXT in editable and read-only hosts, SEND/share fallback, explicit Translate action, cancellation during activity close, and one-shot reply-target consumption.

iOS: test Action availability in Messages/Notes/Safari and third-party apps that expose selected/shared text, attributed text vs item-provider input, App Group handoff, Copy, and behavior when a host provides no text.
