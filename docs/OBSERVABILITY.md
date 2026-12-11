# Privacy-safe observability

M5 intentionally does not add a third-party analytics or crash SDK. Apple/Xcode/App Store crash diagnostics and Google Play Android vitals provide the initial mobile crash/performance signal without adding another data processor.

Application logs must never contain source messages, translations, Meaning Check text, Pinyin, clipboard contents, store proof payloads, provider request/response bodies, or access tokens. Backend infrastructure may record safe operational fields such as route, status, duration, provider name, and coarse request counts, but access logs must redact Authorization headers and request bodies.

M6 may add a remote crash/performance vendor only after privacy/legal review and only with content-bearing fields excluded by construction.
