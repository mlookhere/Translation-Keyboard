# Apple verification dependency review

Review date: 2026-12-11. Related: #9.

## Dependency decision

Keep the official `@apple/app-store-server-library` 3.1.0 and reproducible npm lockfile, currently resolving `jsrsasign` 11.1.5. The upstream maintainer has ended support for jsrsasign (2026-08-14). The Apple library uses it in certificate/JWS verification, so it is a relevant runtime dependency, not merely unused tooling.

Sources:
- https://github.com/kjur/jsrsasign
- https://github.com/kjur/jsrsasign/blob/master/ChangeLog.txt
- https://github.com/apple/app-store-server-library-node/blob/main/package.json
- https://github.com/apple/app-store-server-library-node/blob/main/jws_verification.ts
- https://github.com/apple/app-store-server-library-node/issues/485
- https://security.snyk.io/package/npm/jsrsasign

The upstream preflight recorded in #9 identified no supported replacement release; the existing lockfile is unchanged. CI run 48775438180 reported zero known vulnerabilities during npm installation. This is not proof of absence of vulnerabilities, especially for unmaintained software.

## Controls and verification

The production adapter retains the official SignedDataVerifier, online certificate checks, configured Apple trust roots, environment and bundle validation, and production app ID. Nested signed transaction and renewal data are verified separately. Do not replace the dependency with an unreviewed fork, disable online checks, trust test certificates in production, or implement custom signature validation.

The new offline tests call the real adapter with malformed and unsigned payloads and confirm that rejected notifications cannot mutate an existing SQLite entitlement or record an event. The bundled Node certificate used by these tests is test-only and is not installed into the application's trust configuration.

Initial CI run 48775438180: all 55 backend tests passed, including three new tests; dedicated lifecycle matrix 2/2 passed. These tests cover rejection paths, not a complete trusted certificate-chain or valid Apple signature proof.

## Outstanding release gate

Before public release, recheck upstream Apple releases and security advisories, review the remaining unsupported-dependency risk, and prefer an official compatible upgrade if available. Require real Apple sandbox/TestFlight delivery under #6 and all release gates. If the dependency remains unsupported, explicitly evaluate the residual risk before approving public release. Never represent a clean audit or negative tests as full cryptographic assurance.
