# Real-device release matrix

The source-level test suite is not a substitute for host-app/device validation. Before public release, exercise at least one current and one minimum-supported OS device per platform.

Test outgoing Review and Live/Finish behavior, cursor moves, selections, host-field edits, multiline input, app switching, network loss/restore, subscription trial/active/canceled-but-current/grace/pending/on-hold/expired states, restore/manage-subscription flows, backend quota exhaustion, Korean composition/backspace, Chinese Pinyin candidates, all source/target switching, Full Access disabled/enabled, Android password/no-learning fields, Android PROCESS_TEXT read-only/writable, Android share input with explicit Translate confirmation, and iOS Action-extension copy/use/reply handoff.

Run the matrix in Messages/SMS, WhatsApp, Telegram, Instagram or another social text field, Gmail/mail, Notes, and at least one browser form where each platform permits custom keyboards/extensions. Record host-specific Live-mode fallback behavior rather than weakening safety checks to force compatibility.

Run purchase-state testing with App Store sandbox/TestFlight and Google Play license testers/internal track. On iOS, include interrupted activation followed by relaunch so unfinished StoreKit transactions are retried and finished only after service delivery. On Android, include acknowledgement failure followed by app resume/Restore so acknowledgement is retried. Verify that losing Pro clears only cloud results and never the local source draft, Hangul composition, or Pinyin composition.


## M6 lifecycle matrix

Follow `M6_PHASE_B.md`. First verify Apple sandbox `TEST` delivery and Google Play Console's authenticated test publish, then exercise App Store V2 and Play RTDN delivery for renewal, cancellation while current, grace, hold, pause where applicable, expiration, refund/revocation, recovery, upgrade/downgrade, and resubscribe. Replay the same event ID and deliver an older event after a newer event to verify idempotency/version ordering. Confirm a previously issued bearer token is rejected immediately after the durable entitlement becomes inactive.
