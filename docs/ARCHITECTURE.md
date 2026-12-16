# NFC MEDICAL ID — architecture overview

## Proposed system context
Target architecture: patient NFC card -> trusted clinic workstation / NFC reader -> staff web application -> FastAPI REST API -> PostgreSQL. The current frontend has a separate API panel for staff login and hospital-scoped patient demographics; its medical-record demo remains in localStorage and is not connected to the backend.

The card is an identity and limited-profile carrier, not a bearer credential for the complete medical record. Server-side access is mediated by staff identity, organization membership, role, purpose of use, patient context, and audit policy.

## Components
1. Web frontend: landing page and role workspaces (reception, clinician, administrator).
2. Identity service: staff authentication, session lifecycle, RBAC/ABAC, MFA integration point.
3. Patient service: demographic identity and patient matching.
4. Medical record service: encounters, observations, conditions, allergies, appointments and documents.
5. NFC service: card enrollment, mutual authentication, encrypted file read/write, revocation and replacement. Hardware/SDK-dependent.
6. Offline workstation agent: enrolled device, authenticated staff, minimal encrypted emergency cache, signed local audit queue, expiry and synchronization.
7. Audit service: hardened access and change events.

## Target data flows
Online: staff login -> server authorization -> card authenticity check -> patient match -> purpose-specific record access -> audit event. The prototype implements only staff login, role checks, hospital-scoped patient demographics and basic audit events; it does not implement this complete flow.

Offline: a future design only — enrolled device + authenticated staff -> card cryptographic authentication -> read only minimal encrypted profile -> local audit event -> sync audit queue when online. Offline access, device enrollment and synchronization are not implemented. The frontend button is a simulation and does not read a physical card.

## Production controls
TLS in transit; encryption at rest; envelope encryption with keys in managed HSM/KMS; separate key domains for card and database data; least privilege; MFA; short-lived sessions; rate limits; secure backups; key rotation; monitoring; signed software updates; incident response; data minimization; retention policy; penetration testing.

## Standards
Use HL7 FHIR R4 resources where appropriate: Patient, Practitioner, Organization, Encounter, Observation, Condition, AllergyIntolerance, Appointment, DiagnosticReport, MedicationRequest, Provenance and AuditEvent. Agree a Russian healthcare interoperability profile and terminology/value sets before integration.

This is a proposed architecture, not a compliance certification. Production use requires legal review, threat modeling, security assessment, operational controls and testing with actual healthcare systems and NFC hardware.
