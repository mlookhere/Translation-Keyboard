# M3 stable insertion invariants

Live mode is allowed to fail closed. Review mode is the fallback.

## Invariants

- Provider stability metadata is advisory until the backend validates exact prefixes; any material translation warning disables live stability for that response.
- Mobile clients never auto-insert the unstable translation tail.
- A live draft tracks only text that this draft inserted.
- Append requires the host cursor to remain directly after the tracked insertion.
- Replace/delete requires the complete tracked insertion to be visible and equal immediately before the cursor.
- A selection, changed document, moved cursor, or missing text context pauses Live mode.
- Source edits behind the committed source prefix trigger rollback when safe; otherwise Live mode pauses.
- Target/tone/source changes roll back the current live fragment before retranslating when safe.
- `Finish` and Review-mode `Insert` are disabled until the translation corresponds to the current source and the request has completed.
- In Live mode, `Finish` is the explicit handoff before the user taps the host app’s Send button; it is safe when the full translation is already committed.
- Android cancels obsolete in-flight translation requests when the source draft changes.
- Android disables cloud translation for password fields and editors marked `IME_FLAG_NO_PERSONALIZED_LEARNING`.

## Device QA before release

Test Live and Review modes in Messages, WhatsApp, Telegram, Instagram, Gmail, Notes, Safari text fields, and at least one app with a custom editor on both OS families. Include cursor movement, text selection, source backspacing, target switching, tone switching, app switching, long messages, emoji, Korean composition, Chinese Pinyin, and poor-network recovery.
