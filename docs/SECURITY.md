# Security

## Current behavior

The app requests camera permission for registration, login and the B1Pay POS. Palm ROIs and face JPEG frames (long side 640 px) are sent to the backend, turned into vectors in memory and discarded; only vectors are stored in Postgres. Payments move fictional money in a demo wallet and need palm, face and explicit confirmation (see [PAYMENT_FLOW.md](PAYMENT_FLOW.md)). Liveness is **basic** (a pretrained face model on the server, a browser-only palm gesture); see the limitations in [AI_MODELS.md](AI_MODELS.md). Biometric endpoints fail closed (503) when the face weights are missing. The POS endpoints require the terminal key.

## Requirements for future workflows

- Obtain informed consent before capture and explain the purpose, retention period and deletion process. Process raw RGB frames transiently by default and release them after processing. Exclude frames and templates from logs, analytics, error reports, browser storage and repository fixtures.
- Treat derived templates as sensitive. Restrict access by tenant, subject and purpose. Encrypt stored templates and transport, limit retention, and verify deletion across primary records, indexes and the backup lifecycle.
- Keep credentials on the server in environment configuration or a secret manager. Vite client variables are public. Git ignore patterns help prevent accidental commits and provide no access control.
- Authenticate and authorize enrollment, verification and deletion independently. Validate inputs and rate-limit attempts. Evaluate liveness, replay resistance, failure handling and matching thresholds before enabling consequential decisions.
- Mark every simulation in its interface and API contract. Never accept simulated matches as production authentication. Keep payments fictional and keep demonstrations disconnected from real banking and healthcare systems.
