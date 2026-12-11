# Store submission draft

## Positioning

**Name:** Translate Keyboard

**Short description / subtitle:** Type in your language. Chat in theirs.

The product is a multilingual custom keyboard for natural outgoing translation, Meaning Check, rapid target-language switching, and explicit incoming-text translation. Korean Hangul and Simplified-Chinese Pinyin input are native parts of the MVP.

## Subscription setup

Create the iOS monthly and annual auto-renewable subscription products configured in `ios/project.yml` in the same subscription group. Configure any introductory free trial in App Store Connect; the app reads StoreKit eligibility and billing duration rather than hard-coding trial or renewal terms.

Create the Google Play subscription product configured by `PLAY_SUBSCRIPTION_PRODUCT_ID`, with auto-renewing monthly/annual base plans or eligible offers in Play Console. M5 does not support prepaid subscription plans. The Android app displays the localized offer data returned by Play Billing rather than hard-coding prices or trial duration.

## Review notes

Explain that Full Access is needed only for network translation and the small App Group handoff; local keyboard input remains usable without cloud access. Incoming translation is explicitly invoked through Android selected-text/share actions or the iOS Action extension and does not read the screen automatically.

Provide reviewer instructions for enabling the keyboard, switching source/target languages, testing Review mode, testing Live + Finish, Meaning Check, Korean input, Chinese Pinyin candidates, incoming translation, trial/purchase, restore, and expired/unsubscribed local typing.

## Screenshot checklist

Capture on real supported devices after final UI/signing configuration: companion onboarding/subscription screen; English→Korean outgoing translation with Meaning Check; Simplified-Chinese Pinyin candidate input; Korean Hangul input; rapid target-language switching; incoming selected/shared translation; and the privacy/Full Access explanation. Store screenshots must reflect the final build rather than mock data.

## Branding assets

Provide the final iOS AppIcon asset catalog and Android launcher/adaptive icon before store submission. These are intentionally not generated as anonymous placeholders because the visual identity should match the final product brand. `tools/verify_release.py` blocks release until both platforms have real icon resources configured.
