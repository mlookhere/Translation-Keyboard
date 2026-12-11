#!/usr/bin/env python3
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(message)


def version_values() -> set[str]:
    android = (ROOT / "android/app/build.gradle.kts").read_text()
    ios = (ROOT / "ios/project.yml").read_text()
    backend = json.loads((ROOT / "backend/package.json").read_text())
    return {
        re.search(r'versionName = "([^"]+)"', android).group(1),
        re.search(r'MARKETING_VERSION: "([^"]+)"', ios).group(1),
        backend["version"],
    }


def build_values() -> set[str]:
    android = (ROOT / "android/app/build.gradle.kts").read_text()
    ios = (ROOT / "ios/project.yml").read_text()
    return {
        re.search(r"versionCode = ([0-9]+)", android).group(1),
        re.search(r'CURRENT_PROJECT_VERSION: "([0-9]+)"', ios).group(1),
    }


def language_catalog(path: Path, pattern: str) -> list[tuple[str, str, str, str]]:
    return [(code, name, short, (kind or "").lower()) for code, name, short, kind in re.findall(pattern, path.read_text())]


def main() -> None:
    versions = version_values()
    require(len(versions) == 1, f"Version mismatch: {sorted(versions)}")
    builds = build_values()
    require(len(builds) == 1, f"Build-number mismatch: {sorted(builds)}")

    swift_catalog = language_catalog(
        ROOT / "ios/CorePackage/Sources/KeyboardCore/Language.swift",
        r'\.init\(code: "([^"]+)", name: "([^"]+)", short: "([^"]+)"(?:, input: \.([a-z]+))?\)',
    )
    kotlin_catalog = language_catalog(
        ROOT / "android/app/src/main/java/com/example/translatekeyboard/core/Language.kt",
        r'Language\("([^"]+)", "([^"]+)", "([^"]+)"(?:, InputKind\.([A-Z]+))?\)',
    )
    require(swift_catalog == kotlin_catalog, "iOS/Android language catalogs differ")


    android_gradle = (ROOT / "android/app/build.gradle.kts").read_text()
    require("com.android.billingclient:billing:9.1.0" in android_gradle, "Google Play Billing version drifted")
    require("ANDROID_KEYSTORE_PATH" in android_gradle and "ANDROID_KEY_ALIAS" in android_gradle, "Android release signing hooks are missing")
    backend_config = (ROOT / "backend/src/config.mjs").read_text()
    require('gemini-3.7-flash' in backend_config, "Production Gemini default is not pinned")
    require("PRODUCTION_DATA_USE_ACK" in backend_config, "Production provider data-use acknowledgement guard is missing")
    require("ENTITLEMENT_SUBJECT_SECRET" in backend_config, "Keyed entitlement-subject configuration is missing")
    require("ENTITLEMENT_DB_PATH" in (ROOT / "backend/.env.example").read_text(), "M6 durable entitlement DB configuration is missing")
    package = json.loads((ROOT / "backend/package.json").read_text())
    require(package.get("dependencies", {}).get("@apple/app-store-server-library") == "3.1.0", "Apple server library version drifted")
    entitlement_source = (ROOT / "backend/src/entitlement.mjs").read_text()
    subject_source = (ROOT / "backend/src/entitlement-subject.mjs").read_text()
    require("entitlementSubject(" in entitlement_source, "Entitlement verification must reuse the canonical subject function")
    require("createHmac" in subject_source and "platform}:${subjectSource}" in subject_source, "Store subjects must use platform-scoped keyed pseudonyms")
    access_policy = (ROOT / "backend/src/access-policy.mjs").read_text()
    require("async authorize" in access_policy and "async consume" in access_policy and "verifyAccessToken" in access_policy and "quota(access.sub)" in access_policy, "Async translation access-policy seam is missing")
    require("entitlementStore.get" in access_policy and "durable entitlement store" in access_policy, "Store-mode authorization is not lifecycle-aware")
    apple_store = (ROOT / "backend/src/apple-store.mjs").read_text()
    google_store = (ROOT / "backend/src/google-play.mjs").read_text()
    require("createAppleSignedDataVerifier" in apple_store, "Apple signed-data verifier is not reusable for M6 notifications")
    require("createAppleServerApiClient" in apple_store, "Apple Server API test client seam is missing")
    require("createGooglePlayClient" in google_store and "getSubscription" in google_store, "Google subscriptionsv2 client is not reusable for M6 RTDN")
    for relative in ["backend/src/entitlement-store.mjs", "backend/src/entitlement-lifecycle.mjs", "backend/src/google-push-auth.mjs"]:
        require((ROOT / relative).is_file(), f"Missing M6 lifecycle module: {relative}")
    lifecycle = (ROOT / "backend/src/entitlement-lifecycle.mjs").read_text()
    store = (ROOT / "backend/src/entitlement-store.mjs").read_text()
    require("handleApple" in lifecycle and "handleGoogle" in lifecycle and "linkedPurchaseToken" not in lifecycle, "M6 lifecycle service boundary drifted")
    require("testNotification" in lifecycle, "Google Play Console test notifications are not handled")
    for relative in [
        "backend/scripts/apple-notification-probe.mjs",
        "backend/scripts/entitlement-state.mjs",
        "backend/test/phase-b-lifecycle-matrix.test.mjs",
        "tools/verify_phase_b.py",
        "docs/M6_PHASE_B.md",
    ]:
        require((ROOT / relative).is_file(), f"Missing M6 Phase B validation asset: {relative}")
    require("BEGIN IMMEDIATE" in store and "entitlement_events" in store and "source_version" in store, "M6 entitlement store is missing atomic version/idempotency semantics")
    app_source = (ROOT / "backend/src/app.mjs").read_text()
    require("await accessPolicy.authorize" in app_source and "await accessPolicy.consume" in app_source, "HTTP routing must delegate store access control to async access policy")
    require(app_source.index("const input = validateTranslationRequest") < app_source.index("accessPolicy.consume"), "Paid quota must be consumed only after request validation")
    access_token_source = (ROOT / "backend/src/access-token.mjs").read_text()
    require('header.alg !== "HS256"' in access_token_source and 'header.typ !== "TKAT"' in access_token_source, "Access-token header validation is missing")
    m6_plan = (ROOT / "docs/M6_PLAN.md").read_text()
    require("Permanent product exclusions" in m6_plan, "Permanent product exclusions are not documented")
    for required in ["signedPayload", "signedDate", "messageId", "subscriptionsv2.get", "linkedPurchaseToken", "access-policy.mjs", "entitlement-subject.mjs"]:
        require(required in m6_plan, f"M6 lifecycle contract is missing {required}")
    ios_http = (ROOT / "ios/CorePackage/Sources/KeyboardCore/HTTPTranslationClient.swift").read_text()
    android_http = (ROOT / "android/app/src/main/java/com/example/translatekeyboard/translation/HttpTranslationClient.kt").read_text()
    require("http.statusCode == 401" in ios_http and "http.statusCode == 402" in ios_http, "iOS service/subscription error mapping drifted")
    require("status == 401" in android_http and "status == 402" in android_http, "Android service/subscription error mapping drifted")
    android_models = (ROOT / "android/app/src/main/java/com/example/translatekeyboard/translation/TranslationModels.kt").read_text()
    require("MISCONFIGURED" in android_models, "Android translation error taxonomy is missing misconfiguration")
    require("clearCloudAccess" in (ROOT / "ios/CorePackage/Sources/KeyboardCore/ConfiguredTranslationClient.swift").read_text(), "iOS stale cloud access is not cleared")
    require("preferences::clearCloudAccess" in (ROOT / "android/app/src/main/java/com/example/translatekeyboard/ime/TranslateInputMethodService.kt").read_text(), "Android stale cloud access is not cleared")
    ios_keyboard = (ROOT / "ios/KeyboardExtension/KeyboardViewController.swift").read_text()
    android_keyboard = (ROOT / "android/app/src/main/java/com/example/translatekeyboard/ime/TranslateInputMethodService.kt").read_text()
    require('accessibilityLabel = "Next keyboard"' in ios_keyboard and 'accessibilityLabel = "Delete"' in ios_keyboard, "iOS symbolic keyboard controls need accessibility labels")
    require('"Next keyboard"' in android_keyboard and 'contentDescription = description' in android_keyboard, "Android symbolic keyboard controls need accessibility descriptions")
    android_billing = (ROOT / "android/app/src/main/java/com/example/translatekeyboard/billing/BillingManager.kt").read_text()
    android_main = (ROOT / "android/app/src/main/java/com/example/translatekeyboard/ui/MainActivity.kt").read_text()
    require("val cloudReady: Boolean" in android_billing and "state.cloudReady" in android_main, "Android must distinguish store subscription from cloud readiness")

    for relative in [
        "ios/App/StoreManager.swift",
        "ios/CorePackage/Sources/KeyboardCore/CloudAccessStore.swift",
        "android/app/src/main/java/com/example/translatekeyboard/billing/BillingManager.kt",
        "backend/src/entitlement.mjs",
        "docs/M6_PLAN.md",
    ]:
        require((ROOT / relative).is_file(), f"Missing M5 foundation file: {relative}")

    project = (ROOT / "ios/project.yml").read_text()
    require("APP_GROUP_IDENTIFIER:" in project, "Missing canonical iOS App Group setting")
    require("TRANSLATION_BASE_URL:" in project, "Missing canonical iOS translation URL setting")
    require("PRIVACY_POLICY_URL:" in project and "TERMS_OF_USE_URL:" in project, "Missing canonical policy URL settings")
    require("INFOPLIST_KEY_AppGroupIdentifier: $(APP_GROUP_IDENTIFIER)" in project, "Containing app is missing App Group Info setting")

    for relative in [
        "ios/App/TranslateKeyboard.entitlements",
        "ios/KeyboardExtension/TranslateKeyboardExtension.entitlements",
        "ios/IncomingActionExtension/IncomingTranslate.entitlements",
    ]:
        require("$(APP_GROUP_IDENTIFIER)" in (ROOT / relative).read_text(), f"Hard-coded App Group in {relative}")

    for relative in ["ios/KeyboardExtension/Info.plist", "ios/IncomingActionExtension/Info.plist"]:
        text = (ROOT / relative).read_text()
        require("$(TRANSLATION_BASE_URL)" in text, f"Hard-coded translation URL in {relative}")
        require("$(APP_GROUP_IDENTIFIER)" in text, f"Missing App Group setting in {relative}")

    keyboard_info = (ROOT / "ios/KeyboardExtension/Info.plist").read_text()
    require("<key>RequestsOpenAccess</key><true/>" in keyboard_info, "Keyboard must request Full Access for cloud translation")
    require("<key>IsASCIICapable</key><true/>" in keyboard_info, "Keyboard ASCII capability is misconfigured")

    privacy_reasons = {
        "ios/App/PrivacyInfo.xcprivacy": {"1C8F.1"},
        "ios/KeyboardExtension/PrivacyInfo.xcprivacy": {"CA92.1", "1C8F.1"},
        "ios/IncomingActionExtension/PrivacyInfo.xcprivacy": {"1C8F.1"},
    }
    for relative, reasons in privacy_reasons.items():
        text = (ROOT / relative).read_text()
        for reason in reasons:
            require(reason in text, f"Missing UserDefaults privacy reason {reason} in {relative}")

    wrapper_jar = ROOT / "android/gradle/wrapper/gradle-wrapper.jar"
    wrapper_properties = ROOT / "android/gradle/wrapper/gradle-wrapper.properties"
    require(wrapper_jar.is_file(), "Missing Gradle Wrapper JAR")
    require((ROOT / "android/gradlew").is_file(), "Missing POSIX Gradle wrapper launcher")
    require((ROOT / "android/gradlew.bat").is_file(), "Missing Windows Gradle wrapper launcher")
    wrapper_hash = hashlib.sha256(wrapper_jar.read_bytes()).hexdigest()
    approved_wrapper_hashes = {
        "91a239400bb638f36a1795d8fdf7939d532cdc7d794d1119b7261aac158b1e60",
        "497c8c2a7e5031f6aa847f88104aa80a93532ec32ee17bdb8d1d2f67a194a9c7",
    }
    require(wrapper_hash in approved_wrapper_hashes, f"Unexpected Gradle Wrapper JAR checksum: {wrapper_hash}")
    wrapper_text = wrapper_properties.read_text()
    require("gradle-9.5.0-bin.zip" in wrapper_text, "Gradle Wrapper distribution is not pinned to 9.5.0")
    require(
        "distributionSha256Sum=553c78f50dafcd54d65b9a444649057857469edf836431389695608536d6b746" in wrapper_text,
        "Gradle 9.5.0 distribution checksum is missing or incorrect",
    )

    shared = (ROOT / "shared/pinyin_lexicon.tsv").read_bytes()
    require(shared == (ROOT / "android/app/src/main/assets/pinyin_lexicon.tsv").read_bytes(), "Android Pinyin asset is stale")
    require(shared == (ROOT / "ios/CorePackage/Sources/KeyboardCore/Resources/pinyin_lexicon.tsv").read_bytes(), "iOS Pinyin asset is stale")

    print(f"Project verification passed ({versions.pop()}, {len(swift_catalog)} language entries).")


if __name__ == "__main__":
    main()
