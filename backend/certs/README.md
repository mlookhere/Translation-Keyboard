# Apple root certificate

Store-mode App Store verification uses Apple's official App Store Server Library and requires Apple root certificate files on the backend.

Download `AppleRootCA-G3.cer` from Apple's PKI repository and place it in this directory before production deployment:

`https://www.apple.com/certificateauthority/AppleRootCA-G3.cer`

Expected SHA-256 fingerprint:

`63343ABFB89A6A03EBB57E9B3F5FA7BE7C4F5C756F3017B3A8C488C3653E9179`

Set `APPLE_ROOT_CA_PATHS=certs/AppleRootCA-G3.cer`. Keep this public certificate in source control once downloaded; never store App Store private keys here.
