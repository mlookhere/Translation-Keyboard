# Real-device release matrix

The source-level test suite is not a substitute for host-app/device validation. Before public release, exercise at least one current and one minimum-supported OS device per platform.

Test outgoing Review and Live/Finish behavior, cursor moves, selections, host-field edits, multiline input, app switching, network loss/restore, subscription trial/active/canceled-but-current/grace/pending/on-hold/expired states, restore/manage-subscription flows, backend quota exhaustion, Korean composition/backspace, Chinese Pinyin candidates, all source/target switching, Full Access disabled/enabled, Android password/no-learning fields, Android PROCESS_TEXT read-only/writable, Android share input with explicit Translate confirmation, and iOS Action-extension copy/use/reply handoff.

Run the matrix in Messages/SMS, WhatsApp, Telegram, Instagram or another social text field, Gmail/mail, Notes, and at least one browser form where each platform permits custom keyboards/extensions. Record host-specific Live-mode fallback behavior rather than weakening safety checks to force compatibility.

Run purchase-state testing with App Store sandbox/TestFlight and Google Play license testers/internal track. On iOS, include interrupted activation followed by relaunch so unfinished StoreKit transactions are retried and finished only after service delivery. On Android, include acknowledgement failure followed by app resume/Restore so acknowledgement is retried. Verify that losing Pro clears only cloud results and never the local source draft, Hangul composition, or Pinyin composition.


## iOS original-text insertion

Verify the explicit Insert original action with Full Access disabled, network disconnected, an unavailable provider, and expired or missing cloud entitlement. Test Latin text, composed Hangul, selected and pending Pinyin candidates, unknown literal Pinyin, whitespace, and repeated insertions. Original insertion must not initiate a translation request, must clear composition after the insertion, and must not automatically substitute source text for translated text.

In Live mode, verify that a safely identified translated fragment is removed before inserting the original. With a moved cursor, changed host text or unavailable context, do not modify an unidentified fragment or append a duplicate. A failed first Live insertion with no committed fragment must still permit original insertion. If a previously committed fragment cannot be safely removed, both commit paths and Live mode switching are blocked; the user reviews the host field and explicitly selects Discard draft to clear local composition without modifying host text. Verify that subsequent typing works and that a changed document does not inherit the previous document's draft or warning. Confirm layout and accessibility of both commit buttons in supported orientations.

## Android original-text insertion

Repeat the iOS original-text composition scenarios on Android ordinary fields with an unavailable provider, no network, and missing or expired cloud entitlement. Verify that original insertion also works when surrounding cursor context is unavailable, provided the host accepts commitText. Test rejected commits and a disconnected input connection: the source draft must remain available for retry, with no automatic host edit caused by the failed insertion. Confirm successful original insertion invalidates queued translations even when the next draft repeats the same text.

For Live fragments, verify replacement only when the previously committed tail matches and no selection exists. If a replacement commit fails after deletion, verify the original Live tail is restored when the host accepts rollback; otherwise block further insertion until the user reviews the host field and explicitly discards the local draft. Discard must not edit the host text and must resume in Review mode. Test that typing, candidate selection and mode changes cannot bypass unresolved recovery. Confirm password and no-personalized-learning fields retain direct input without cloud requests or draft previews. Check both commit buttons in portrait and landscape.

## iOS native keyboard switching

Follow Apple's [custom keyboard guidance](https://developer.apple.com/documentation/uikit/creating-a-custom-keyboard). With multiple enabled keyboards on a device that requires the extension's globe key, verify a tap switches keyboards exactly once and a touch-and-hold opens the system keyboard picker; selecting a keyboard or dismissing the picker must use native behavior. Verify the globe's accessibility label and hint with VoiceOver. On Face ID devices where iOS provides its own globe below the extension, confirm no duplicate button appears. Repeat across portrait/landscape, appearance changes and host apps without requiring an edit to refresh globe visibility. Switching away and back must not trigger an extra translation commit or unexpectedly clear a draft while the same extension instance and document remain active. Process termination and document changes are separate lifecycle cases.

## iOS Pinyin memory pressure

On a supported iPhone, profile the keyboard extension process rather than the containing app. Record the device/OS, build revision, resident and peak memory before Chinese input, after the first dictionary lookup, after a memory warning, and after the next lookup. Exercise repeated warning/reload cycles; record cold and reload candidate latency and any extension termination. Simulator-induced memory warnings may supplement but do not replace device profiling. Use synthetic text only.

With a committed Chinese draft and pending Pinyin, verify the candidate list and ranking remain unchanged after cache release, selecting a displayed candidate still works, and the next nonempty lookup rebuilds the dictionary. Deleting the last pending Pinyin character must not reload it. Check Korean composition, translation previews, target selection and preferences remain intact. Compare against the pre-change build using the same device, input sequence and profiling method; report measured memory and latency, not assumed savings.

## iOS adaptive keyboard layout

On minimum and current supported iPhone OS versions, exercise portrait and landscape on both narrow and wide devices. Record the actual extension viewport, not the requested height: regular and compact preferred heights are 400 and 300 points respectively, but the host may impose a smaller height. Verify the keyboard does not obscure host text unnecessarily, and inspect the console for unsatisfiable layout constraints.

With Chinese candidates visible, a long source/translation/meaning check and a multiline safety warning, verify that every control remains reachable, including Insert original, Insert/Finish, Discard draft when required, source and target menus, recent targets, and the native globe when required. In overflow, verify vertical scrolling exposes the full warning and commit controls, horizontal candidate scrolling remains usable, and taps/long presses on keys and globe do not accidentally scroll or activate adjacent controls. Repeat with large accessibility text settings and VoiceOver; record any truncation, insufficient hit targets or unreachable controls. Rotate during Pinyin/Hangul composition and while a translation is pending: no draft reset, duplicated insertion or unnecessary dictionary reload. Record failures against the actual device and host; simulator build and pure sizing tests do not establish layout or interaction correctness.

## Cross-platform Pinyin whitespace

With translation unavailable, select Chinese Pinyin on each physical keyboard. Press Space twice with no pending composition and insert original; verify two literal spaces. Type ni and press Space: the first ranked candidate should be committed locally without a trailing space. Press Space again: one literal space should appear. Repeat with an unknown Pinyin sequence (literal fallback), explicit candidate selection, digits separated by spaces, punctuation and backspace. Confirm original insertion preserves the exact draft and does not require a cloud result. Repeat with cloud enabled in Review and Live, checking that no duplicate host edits occur and prior safety guards remain active. Check Korean and Latin input and Android private-field behavior for regressions.

## M6 lifecycle matrix

Follow `M6_PHASE_B.md`. First verify Apple sandbox `TEST` delivery and Google Play Console's authenticated test publish, then exercise App Store V2 and Play RTDN delivery for renewal, cancellation while current, grace, hold, pause where applicable, expiration, refund/revocation, recovery, upgrade/downgrade, and resubscribe. Replay the same event ID and deliver an older event after a newer event to verify idempotency/version ordering. Confirm a previously issued bearer token is rejected immediately after the durable entitlement becomes inactive.
