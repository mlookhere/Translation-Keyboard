#!/usr/bin/env python3
import argparse
import hashlib
import json
import os
import re
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]


def fail(message: str) -> None:
    raise SystemExit(message)


def parse_env(path: Path) -> dict[str, str]:
    if not path.is_file():
        fail(f"Release environment file does not exist: {path}")
    values = {}
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def require_https(value: str, label: str) -> None:
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc or parsed.hostname in {"api.example.com", "example.com", "localhost", "127.0.0.1"}:
        fail(f"{label} must be a real HTTPS production URL")


def yaml_setting(project: str, key: str) -> str:
    match = re.search(rf"^\s{{4}}{re.escape(key)}:\s*(.+?)\s*$", project, re.MULTILINE)
    return match.group(1).strip('"\'') if match else ""


def ios_app_bundle(project: str) -> str:
    target = project.split("targets:", 1)[-1].split("TranslateKeyboardExtension:", 1)[0]
    match = re.search(r"PRODUCT_BUNDLE_IDENTIFIER:\s*([^\s]+)", target)
    return match.group(1) if match else ""


def require_ios_icon() -> None:
    app_icon = ROOT / "ios/App/Assets.xcassets/AppIcon.appiconset"
    if not (app_icon / "Contents.json").is_file():
        fail("Add the final iOS AppIcon asset catalog before release")
    images = [path for path in app_icon.iterdir() if path.is_file() and path.name != "Contents.json"]
    if not images:
        fail("Add final iOS AppIcon image assets before release")


def require_android_icon() -> None:
    manifest = (ROOT / "android/app/src/main/AndroidManifest.xml").read_text()
    match = re.search(r'android:icon="@(?P<kind>mipmap|drawable)/(?P<name>[A-Za-z0-9_]+)"', manifest)
    if not match:
        fail("Configure a final Android launcher icon before release")
    kind, name = match.group("kind"), match.group("name")
    matches = list((ROOT / "android/app/src/main/res").glob(f"{kind}*/{name}.*"))
    if not matches:
        fail("Android launcher icon resource is missing")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--env", required=True, type=Path)
    args = parser.parse_args()
    env = parse_env(args.env)

    project = (ROOT / "ios/project.yml").read_text()
    android = (ROOT / "android/app/build.gradle.kts").read_text()

    ios_bundle = ios_app_bundle(project)
    app_group = yaml_setting(project, "APP_GROUP_IDENTIFIER")
    ios_endpoint = yaml_setting(project, "TRANSLATION_BASE_URL")
    ios_monthly = yaml_setting(project, "MONTHLY_SUBSCRIPTION_PRODUCT_ID")
    ios_annual = yaml_setting(project, "ANNUAL_SUBSCRIPTION_PRODUCT_ID")
    ios_privacy = yaml_setting(project, "PRIVACY_POLICY_URL")
    ios_terms = yaml_setting(project, "TERMS_OF_USE_URL")

    if ios_bundle.startswith("com.example") or app_group.startswith("group.com.example"):
        fail("Replace placeholder iOS bundle/App Group identifiers before release")
    if not ios_monthly or not ios_annual or any(value.startswith("com.example") for value in [ios_monthly, ios_annual]):
        fail("Replace placeholder iOS subscription product IDs before release")
    require_https(ios_endpoint, "iOS TRANSLATION_BASE_URL")
    require_https(ios_privacy, "iOS PRIVACY_POLICY_URL")
    require_https(ios_terms, "iOS TERMS_OF_USE_URL")

    public_endpoint = env.get("PUBLIC_TRANSLATION_BASE_URL", "")
    require_https(public_endpoint, "PUBLIC_TRANSLATION_BASE_URL")
    require_https(env.get("PRIVACY_POLICY_URL", ""), "PRIVACY_POLICY_URL")
    require_https(env.get("TERMS_OF_USE_URL", ""), "TERMS_OF_USE_URL")
    if ios_endpoint.rstrip("/") != public_endpoint.rstrip("/"):
        fail("iOS production endpoint must match PUBLIC_TRANSLATION_BASE_URL")
    if ios_privacy != env.get("PRIVACY_POLICY_URL") or ios_terms != env.get("TERMS_OF_USE_URL"):
        fail("iOS policy URLs must match the release environment")

    android_app_id = env.get("ANDROID_APPLICATION_ID", "")
    android_product = env.get("PLAY_SUBSCRIPTION_PRODUCT_ID", "")
    android_endpoint = env.get("TRANSLATION_BASE_URL", "")
    if not android_app_id or android_app_id.startswith("com.example"):
        fail("Configure ANDROID_APPLICATION_ID")
    if not android_product or android_product == "translate_keyboard_pro":
        fail("Configure a non-placeholder PLAY_SUBSCRIPTION_PRODUCT_ID")
    require_https(android_endpoint, "TRANSLATION_BASE_URL")
    if android_endpoint.rstrip("/") != public_endpoint.rstrip("/"):
        fail("Android TRANSLATION_BASE_URL must match PUBLIC_TRANSLATION_BASE_URL")
    if 'providers.environmentVariable("ANDROID_APPLICATION_ID")' not in android:
        fail("Android release application ID override is not wired")

    if env.get("ACCESS_MODE") != "store":
        fail("ACCESS_MODE must be store")
    db_path = env.get("ENTITLEMENT_DB_PATH", "")
    if not db_path or db_path == ":memory:":
        fail("ENTITLEMENT_DB_PATH must point to persistent storage")
    access_secret = env.get("ACCESS_TOKEN_SECRET", "")
    subject_secret = env.get("ENTITLEMENT_SUBJECT_SECRET", "")
    if len(access_secret) < 32 or access_secret.startswith("replace_"):
        fail("ACCESS_TOKEN_SECRET must be a real random secret of at least 32 characters")
    if len(subject_secret) < 32 or subject_secret.startswith("replace_"):
        fail("ENTITLEMENT_SUBJECT_SECRET must be a real random secret of at least 32 characters")
    if access_secret == subject_secret:
        fail("ENTITLEMENT_SUBJECT_SECRET must be distinct from ACCESS_TOKEN_SECRET")
    if env.get("PRODUCTION_DATA_USE_ACK", "").lower() != "true":
        fail("PRODUCTION_DATA_USE_ACK must be true after provider privacy review")

    provider = env.get("TRANSLATION_PROVIDER", "gemini").lower()
    model = env.get("GEMINI_MODEL", "") if provider == "gemini" else env.get("OPENAI_MODEL", "")
    if not model or "latest" in model.lower():
        fail("Production provider model must be explicit and stable")
    if provider == "gemini" and (not env.get("GEMINI_API_KEY") or env.get("GEMINI_API_KEY") == "replace_me"):
        fail("Missing real GEMINI_API_KEY")
    if provider == "openai" and (not env.get("OPENAI_API_KEY") or env.get("OPENAI_API_KEY") == "replace_me"):
        fail("Missing real OPENAI_API_KEY")

    apple_bundle = env.get("APPLE_BUNDLE_ID", "")
    apple_products = {value for value in env.get("APPLE_PRODUCT_IDS", "").split(",") if value}
    if apple_bundle != ios_bundle:
        fail("APPLE_BUNDLE_ID must match the iOS app bundle identifier")
    if apple_products != {ios_monthly, ios_annual}:
        fail("APPLE_PRODUCT_IDS must match the iOS monthly/annual product IDs")
    if env.get("APPLE_ENVIRONMENT") != "Production":
        fail("APPLE_ENVIRONMENT must be Production for release")
    if not env.get("APPLE_APP_ID", "").isdigit():
        fail("APPLE_APP_ID must be the numeric App Store Connect app ID")
    root_paths = [value for value in env.get("APPLE_ROOT_CA_PATHS", "").split(",") if value]
    if not root_paths:
        fail("Configure APPLE_ROOT_CA_PATHS")
    for value in root_paths:
        cert = (ROOT / "backend" / value).resolve() if not Path(value).is_absolute() else Path(value)
        if not cert.is_file():
            fail(f"Missing Apple root certificate: {value}")
        if cert.name == "AppleRootCA-G3.cer":
            digest = hashlib.sha256(cert.read_bytes()).hexdigest().upper()
            expected = "63343ABFB89A6A03EBB57E9B3F5FA7BE7C4F5C756F3017B3A8C488C3653E9179"
            if digest != expected:
                fail("AppleRootCA-G3.cer fingerprint does not match Apple's published certificate")

    google_package = env.get("GOOGLE_PLAY_PACKAGE_NAME", "")
    google_products = {value for value in env.get("GOOGLE_PLAY_PRODUCT_IDS", "").split(",") if value}
    if google_package != android_app_id:
        fail("GOOGLE_PLAY_PACKAGE_NAME must match ANDROID_APPLICATION_ID")
    if android_product not in google_products or len(google_products) != 1:
        fail("GOOGLE_PLAY_PRODUCT_IDS must match PLAY_SUBSCRIPTION_PRODUCT_ID")
    google_notification_url = public_endpoint.rstrip("/") + "/v1/store/google/notifications"
    if env.get("GOOGLE_PUBSUB_AUDIENCE", "").rstrip("/") != google_notification_url:
        fail("GOOGLE_PUBSUB_AUDIENCE must equal the production Google notification endpoint")
    push_email = env.get("GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL", "")
    if "@" not in push_email or not push_email.endswith(".gserviceaccount.com"):
        fail("Configure GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL for authenticated RTDN push")
    service_path = env.get("GOOGLE_PLAY_SERVICE_ACCOUNT_PATH", "")
    service_json = env.get("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON", "")
    if not service_json and not service_path:
        fail("Configure a Google Play service account")
    if service_path:
        resolved = (ROOT / "backend" / service_path).resolve() if not Path(service_path).is_absolute() else Path(service_path)
        if not resolved.is_file():
            fail("Google Play service-account file does not exist")
        service_json = resolved.read_text()
    try:
        account = json.loads(service_json)
    except Exception:
        fail("Google Play service-account JSON is invalid")
    if not account.get("client_email") or not account.get("private_key"):
        fail("Google Play service-account JSON is missing client_email/private_key")

    signing = ["ANDROID_KEYSTORE_PATH", "ANDROID_KEY_ALIAS", "ANDROID_KEYSTORE_PASSWORD", "ANDROID_KEY_PASSWORD"]
    if not all(os.environ.get(key) for key in signing):
        fail("Android release-signing environment variables are incomplete")
    keystore = Path(os.environ["ANDROID_KEYSTORE_PATH"])
    if not keystore.is_file():
        fail("ANDROID_KEYSTORE_PATH does not exist")
    if "com.android.billingclient:billing:9.1.0" not in android:
        fail("Google Play Billing must be pinned to 9.1.0")

    if not (ROOT / "backend/package-lock.json").is_file():
        fail("Generate and commit backend/package-lock.json before release")
    require_ios_icon()
    require_android_icon()

    print("Release verification passed.")


if __name__ == "__main__":
    main()
