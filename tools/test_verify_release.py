import hashlib
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import verify_release as release


class ReleaseValidationTests(unittest.TestCase):
    def setUp(self):
        self.project = (release.ROOT / "ios/project.yml").read_text()
        self.valid_project = self.project.replace("com.example.translatekeyboard", "org.fixture.keyboard").replace(
            'DEVELOPMENT_TEAM: ""', 'DEVELOPMENT_TEAM: "ABC1234567"'
        )

    def test_valid_ios_identity(self):
        self.assertEqual(release.require_ios_identity(self.valid_project), "org.fixture.keyboard")

    def test_checked_in_placeholders_rejected(self):
        with self.assertRaisesRegex(SystemExit, "bundle identifier"):
            release.require_ios_identity(self.project)

    def test_invalid_app_group(self):
        for value in ('""', "group.com.example.keyboard", "invalid", "group.bad..id"):
            with self.subTest(value=value), self.assertRaisesRegex(SystemExit, "App Group"):
                release.require_ios_identity(self.valid_project.replace("group.org.fixture.keyboard", value))

    def test_invalid_team(self):
        for value in ('""', "short", "abc1234567"):
            with self.subTest(value=value), self.assertRaisesRegex(SystemExit, "DEVELOPMENT_TEAM"):
                release.require_ios_identity(self.valid_project.replace('"ABC1234567"', value))

    def test_invalid_extension_identity(self):
        for value in ('""', "com.example.keyboard", "org.other.keyboard", "org.fixture.keyboard.incoming"):
            with self.subTest(value=value), self.assertRaisesRegex(SystemExit, "extension bundle"):
                release.require_ios_identity(self.valid_project.replace("org.fixture.keyboard.keyboard", value))

    def test_missing_extension(self):
        with self.assertRaisesRegex(SystemExit, "extension bundle"):
            release.require_ios_identity(self.valid_project.replace("IncomingTranslateAction:", "MissingAction:"))

    def test_supported_providers(self):
        for provider in ("gemini", "openai"):
            with self.subTest(provider=provider):
                release.require_provider({
                    "TRANSLATION_PROVIDER": provider,
                    provider.upper() + "_MODEL": "fixture-model",
                    provider.upper() + "_API_KEY": "fixture-value",
                })

    def test_unknown_provider_rejected(self):
        with self.assertRaisesRegex(SystemExit, "TRANSLATION_PROVIDER"):
            release.require_provider({"TRANSLATION_PROVIDER": "unknown", "OPENAI_MODEL": "fixture-model"})

    def test_missing_or_latest_model(self):
        for value in ("", "model-latest"):
            with self.subTest(value=value), self.assertRaisesRegex(SystemExit, "explicit and stable"):
                release.require_provider({"GEMINI_MODEL": value, "GEMINI_API_KEY": "fixture-value"})

    def test_missing_or_placeholder_provider_key(self):
        for value in ("", "replace_me"):
            with self.subTest(value=value), self.assertRaisesRegex(SystemExit, "GEMINI_API_KEY"):
                release.require_provider({"GEMINI_MODEL": "fixture-model", "GEMINI_API_KEY": value})

    def test_untrusted_certificate_rejected_under_any_filename(self):
        with tempfile.TemporaryDirectory() as directory:
            for name in ("AppleRootCA-G3.cer", "renamed.cer"):
                cert = Path(directory) / name
                cert.write_bytes(b"untrusted fixture")
                with self.subTest(name=name), self.assertRaisesRegex(SystemExit, "fingerprint"):
                    release.require_apple_root(cert)

    def test_missing_certificate_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(SystemExit, "Missing Apple root"):
                release.require_apple_root(Path(directory) / "missing.cer")

    def test_matching_fingerprint_is_filename_independent(self):
        data = b"synthetic fixture, not a certificate"
        with tempfile.TemporaryDirectory() as directory:
            cert = Path(directory) / "renamed.cer"
            cert.write_bytes(data)
            with patch.object(release, "APPLE_ROOT_FINGERPRINTS", {hashlib.sha256(data).hexdigest().upper()}):
                release.require_apple_root(cert)


if __name__ == "__main__":
    unittest.main()
