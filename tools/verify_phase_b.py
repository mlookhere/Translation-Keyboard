#!/usr/bin/env python3
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]


def fail(message: str) -> None:
    raise SystemExit(message)


def parse_env(path: Path) -> dict[str, str]:
    if not path.is_file():
        fail(f"Phase B environment file does not exist: {path}")
    values: dict[str, str] = {}
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def backend_path(value: str) -> Path:
    path = Path(value)
    return path if path.is_absolute() else ROOT / "backend" / path


def require_https(value: str, label: str) -> str:
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc:
        fail(f"{label} must be an externally reachable HTTPS URL")
    return value.rstrip("/")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--env", required=True, type=Path)
    args = parser.parse_args()
    env = parse_env(args.env)

    if env.get("ACCESS_MODE") != "store":
        fail("Phase B requires ACCESS_MODE=store")
    access_secret = env.get("ACCESS_TOKEN_SECRET", "")
    subject_secret = env.get("ENTITLEMENT_SUBJECT_SECRET", "")
    if len(access_secret) < 32 or len(subject_secret) < 32 or access_secret == subject_secret:
        fail("Phase B requires distinct 32+ character access and entitlement-subject secrets")
    if env.get("PRODUCTION_DATA_USE_ACK", "").lower() != "true":
        fail("Phase B requires PRODUCTION_DATA_USE_ACK=true after provider data-use review")
    provider = env.get("TRANSLATION_PROVIDER", "gemini").lower()
    model = env.get("GEMINI_MODEL", "") if provider == "gemini" else env.get("OPENAI_MODEL", "")
    if provider not in {"gemini", "openai"} or not model or "latest" in model.lower():
        fail("Phase B requires a supported provider with an explicit stable model")
    db_path = env.get("ENTITLEMENT_DB_PATH", "")
    if not db_path or db_path == ":memory:":
        fail("Phase B requires a persistent ENTITLEMENT_DB_PATH")

    public_url = require_https(env.get("PUBLIC_TRANSLATION_BASE_URL", ""), "PUBLIC_TRANSLATION_BASE_URL")

    if env.get("APPLE_ENVIRONMENT") != "Sandbox":
        fail("Phase B Apple testing requires APPLE_ENVIRONMENT=Sandbox")
    if not env.get("APPLE_BUNDLE_ID") or not env.get("APPLE_PRODUCT_IDS"):
        fail("Configure APPLE_BUNDLE_ID and APPLE_PRODUCT_IDS")
    root_paths = [value for value in env.get("APPLE_ROOT_CA_PATHS", "").split(",") if value]
    if not root_paths or any(not backend_path(value).is_file() for value in root_paths):
        fail("Phase B requires the configured Apple root certificate files")
    for key in ["APPLE_API_KEY_ID", "APPLE_API_ISSUER_ID", "APPLE_API_PRIVATE_KEY_PATH"]:
        if not env.get(key):
            fail(f"Configure {key} for Apple sandbox TEST notification requests")
    if not backend_path(env["APPLE_API_PRIVATE_KEY_PATH"]).is_file():
        fail("APPLE_API_PRIVATE_KEY_PATH does not exist")

    google_package = env.get("GOOGLE_PLAY_PACKAGE_NAME", "")
    if not google_package or not env.get("GOOGLE_PLAY_PRODUCT_IDS"):
        fail("Configure GOOGLE_PLAY_PACKAGE_NAME and GOOGLE_PLAY_PRODUCT_IDS")
    audience = require_https(env.get("GOOGLE_PUBSUB_AUDIENCE", ""), "GOOGLE_PUBSUB_AUDIENCE")
    expected_audience = public_url + "/v1/store/google/notifications"
    if audience != expected_audience:
        fail("GOOGLE_PUBSUB_AUDIENCE must equal the staging Google notification endpoint")
    push_email = env.get("GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL", "")
    if "@" not in push_email or not push_email.endswith(".gserviceaccount.com"):
        fail("Configure GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL for authenticated push")

    service_json = env.get("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON", "")
    service_path = env.get("GOOGLE_PLAY_SERVICE_ACCOUNT_PATH", "")
    if not service_json and not service_path:
        fail("Configure a Google Play service account")
    if service_path:
        path = backend_path(service_path)
        if not path.is_file():
            fail("GOOGLE_PLAY_SERVICE_ACCOUNT_PATH does not exist")
        service_json = path.read_text()
    try:
        account = json.loads(service_json)
    except Exception:
        fail("Google Play service-account JSON is invalid")
    if not account.get("client_email") or not account.get("private_key"):
        fail("Google Play service-account JSON is missing client_email/private_key")

    print("Phase B configuration passed.")


if __name__ == "__main__":
    main()
