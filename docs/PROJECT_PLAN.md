# Revision 2 audit and delivery plan

Baseline inspected on 2026-11-30. The only executable was a Vite React application. Backend and AI directories contained placeholders. There were no migrations, model weights, research results, authentication provider, service tests or payment integrations.

| Spec section | Baseline and conflict | Increment and acceptance check |
| --- | --- | --- |
| 1 Instructions | Root contained the previous revision. Working tree was untracked. | Install supplied Revision 2, retain source and assets, verify lint/build. |
| 2 Scope | Seven public product concepts. | Promote Pay and ID only. Future cards have no onboarding. |
| 3 Website | Dark green theme, synthetic palm hero, MN/EN and reusable navigation. | Light theme, two product entries, registration and login, honest modality status. |
| 4 Registration | No accounts, contact delivery, enrollment or consent. | Central service selection, common fields once, contact OTP, ordered enrollment, atomic activation. Test all three selections. |
| 5 SSO | No server or session. | Verify password, issue expiring single-use account-bound challenge, check liveness and match server-side, then issue shared session. Test failures and product guards. |
| 6 Account | No private routes. | Central profile, membership and consent controls. Follow with recovery, deletion and device management. |
| 7 Pay | Public concept and synthetic visuals. | Independent private wallet, exact ledger, transaction-bound POS confirmation and idempotency. Then deliberate camera capture, rejection states and Mongolian audio. |
| 8 ID | Identity concept includes physical checkpoints and proposed public matching API. | Dedicated profile, external demo client, scoped authorization code with PKCE, consent, revocation and history. |
| 9 AI Core | Illustrations and GLBs only. | Evaluate licensed RGB models, PAD and thresholds on independent identities. Report capture failures, FAR/FRR, FPIR/FNIR, sample sizes and end-to-end timings. |
| 10 Data | No persistence. | Stable user IDs, explicit service and modality consent, separate profiles. Add scoped search, encrypted template store, PostgreSQL roles and migrations before biometric deployment. |
| 11 Security | Static demo requested no camera. | Fail closed without verifier, minimize retained data, expire/revoke credentials, exercise denied paths, then evaluate stronger factors and accessible recovery. |
| 12 Admin | No console, roles or logs. | One guarded console, stronger staff assurance, redacted support views and audited operations. Extend organization-scoped workflows after tenant tests. |
| 13 Organization | Existing route-group monorepo fits. | Preserve Vite, feature folders and a shared API. |
| 14 Priorities | Old plan deferred face and left pilot unspecified. | Deliver public alignment, account/admin foundation, Pay, evaluated AI, external ID, then integration evidence. |
| 15 Acceptance | No acceptance suite. | Test session boundaries, isolation, selective profiles and replay. Validate hardware, real mail, staff factor and cross-client flows before claiming operational readiness. |
| 16 Boundaries | Future products marketed alongside Pay and ID. | Keep one account, explicit membership, RGB-only research, fictional money and purpose-scoped access. |
