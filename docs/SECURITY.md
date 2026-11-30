# Security

## Current behavior

The frontend serves static product information. It requests no camera permission, enrolls no users, processes no biometric data and initiates no payments. Product routes are public. Their presence grants no access to protected services.

## Requirements for future workflows

- Obtain informed consent before capture and explain the purpose, retention period and deletion process. Process raw RGB frames transiently by default and release them after processing. Exclude frames and templates from logs, analytics, error reports, browser storage and repository fixtures.
- Treat derived templates as sensitive. Restrict access by tenant, subject and purpose. Encrypt stored templates and transport, limit retention, and verify deletion across primary records, indexes and the backup lifecycle.
- Keep credentials on the server in environment configuration or a secret manager. Vite client variables are public. Git ignore patterns help prevent accidental commits and provide no access control.
- Authenticate and authorize enrollment, verification and deletion independently. Validate inputs and rate-limit attempts. Evaluate liveness, replay resistance, failure handling and matching thresholds before enabling consequential decisions.
- Mark every simulation in its interface and API contract. Never accept simulated matches as production authentication. Keep payments simulated and keep demonstrations disconnected from real banking and healthcare systems.
