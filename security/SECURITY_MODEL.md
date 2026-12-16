# Security model

- Browser and clinic workstation are untrusted endpoints.
- NFC card is not proof of staff identity and does not authorize full-record access.
- The backend API is the policy enforcement point; never trust role claims supplied by a browser. The frontend's separate API panel authenticates against the backend for demographic patient endpoints; its other demo workspaces have no authentication.
- Current backend: staff password login, short-lived bearer tokens, role checks, and hospital-scoped patient search/view/create. Production still requires MFA and a reviewed session lifecycle.
- Current audit covers authentication outcomes, role and patient-access denials, patient search, creation and view. It excludes passwords, bearer tokens, patient demographics and request bodies; production still needs hardened remote/immutable storage and monitoring.
- Card mutual authentication and diversified per-card keys; never store master keys in frontend code.
- Lost-card revocation and replacement; key versioning and rotation.
- NFC device integration and offline cache are not implemented. Any future offline cache must contain only a minimal emergency profile, be encrypted and bound to an enrolled device, and have expiry and a local audit queue. The frontend NFC action is only a simulation.
- TLS, encryption at rest, managed HSM/KMS, backups, monitoring, rate limits and incident response.

The browser demo stores synthetic data in unencrypted localStorage and must not be used for real or confidential information. Map processing purposes, legal bases, data localization, operator responsibilities, retention, access rights, incident handling and medical secrecy obligations with qualified Russian legal and information-security specialists before deployment. This is not legal advice or a compliance attestation.
