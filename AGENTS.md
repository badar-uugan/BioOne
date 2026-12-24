# BioOne — Agent Instructions & Final Product Specification

> Revision 2 — 2026-11-30. Updated with the Architecture Selection discussion and supplied registration/login screenshots.
> Status: agreed product direction for the Capstone MVP. This document supersedes conflicting earlier BioOne concepts. It is a specification, not a claim that these features already exist.
> Implemented so far: see the "implemented state" sections of B1Pay (section 7), B1Attend, B1Pass and B1Care (section 8), "Main site, account and chrome" and "Running locally, tests and migrations" (end of section 8). Where they differ from the generic requirements, the implemented-state sections are the current truth.
> Latest B1Attend scope decision: student classroom attendance is the Capstone use case. Treat earlier external sign-in, connected-app management and OAuth demo requirements in this document as deferred concepts. The four products, their status and accent colours are in section 2.

## 1. Instructions for Codex

- Inspect the existing repository, README, package manifests, routes, database migrations, AI code and current UI before changing anything.
- Reuse working code and existing visual assets. Do not blindly recreate the project or overwrite unrelated work.
- Follow this document when earlier requirements conflict. Report the current implementation versus the target, then implement incrementally.
- Keep the existing framework if suitable; proposed technologies and example routes below are defaults, not mandatory rewrites.
- Do not delete existing experimental services or user data without approval. Hide unfinished features from the active product experience.
- Never commit secrets, real biometric samples, credentials or personal data. Use synthetic demo records where possible.
- Run available tests, lint and build after changes; clearly distinguish implemented, simulated and pending features. Do not fake AI accuracy, payment settlement or security checks.

### Database: Supabase only (owner's rule, 2026-12-21, MUST)

- **Use only the hosted Supabase database. Never use the local Postgres** (`backend/pgdata`, port 5544): do not start it, do not point `DATABASE_URL` at it, do not run the backend, the tests or any query against it.
- Run the backend with the `backend-supabase` configuration in `.claude/launch.json` (it reads `backend/.env`). Do not use the `backend`, `backend-local-test` or `frontend-local-test` configurations: they point at the local database.
- Accounts registered or deleted while testing are real Supabase rows. Use clearly named throwaway usernames (e.g. `tmp_…`) and delete them when done; never delete or change an account you did not create without the owner's go-ahead.
- Schema changes still follow the migration rule below: applying a migration to Supabase needs the owner's explicit go-ahead.

### Git workflow (owner's rule, 2026-12-12)

- Do not create new branches. Push to the existing `develop` branch (`git push origin HEAD:develop` when working on another local branch).
- Frontend-only changes need no Railway or Supabase action. A Railway change means pushing; a Supabase schema change means a migration, and applying it to the hosted database needs the owner's explicit go-ahead.
- Stop the local frontend and backend dev servers when a work session ends.

### Skill usage policy

- Use Understand Anything for unfamiliar code or architecture.
- Use Superpowers brainstorming for new features and major changes.
- Use writing-plans for complex implementations.
- Use Frontend Design for new pages and UI/UX improvements.
- Apply Ponytail full to normal implementation tasks.
- Apply Ponytail lite to minor changes.
- Use systematic-debugging for bugs.
- Use verification-before-completion before declaring success.
- Reuse existing components and services.
- Avoid unnecessary dependencies and abstractions.
- Preserve UI/UX quality, security, biometric accuracy, and payment integrity.
- Never sacrifice correctness for fewer lines of code.
- Skip unnecessary skill workflows for trivial tasks.

## 2. Product vision and scope

**BioOne** is a unified biometric ecosystem based on ordinary RGB-camera palmprint and 2D face recognition. No NIR camera or palm-vein recognition is assumed. The Capstone demonstrates practical applications and evaluates biometric recognition scientifically.

Products (B1Pay and B1Attend are the two core products; B1Pass and B1Care became live demos on 2026-12-13):

| Product | Purpose | Accent |
| --- | --- | --- |
| B1Pay | Biometric payment, demo wallet and POS terminal | blue |
| B1Attend | Student classroom attendance with biometric check-in and an instructor roster | green |
| B1Pass | Tickets and memberships entered with palm or face, paid from the B1Pay wallet | yellow |
| B1Care | Clinic booking, kiosk check-in and visit records | red |

Other concepts (e.g. B1Transit, B1Retail, physical access) remain future possibilities with no working registration, dashboard or misleading claims. The old B1Health, B1Access and B1Time cards were dropped. Do not invent additional active products.

Brand principles: one account, one identity, optional services, independent product experiences. Suggested tagline: **One identity. Your choice.** / **One account. One identity. Endless possibilities.**

## 3. Website and UX architecture

The main BioOne website is both the public brand/technology landing page and the entry to the unified account dashboard. B1Pay and B1Attend each have their own dedicated product landing page and authenticated dashboard, implemented as route groups inside ONE existing BioOne project for the MVP. Do not create separate frontend repositories or deployable apps merely because they have distinct product identities. Split only when a demonstrated practical need arises.

Example routes/domains (adapt to existing routing; domains are illustrative):

| Surface | Example | Responsibility |
| --- | --- | --- |
| BioOne main | bioone.mn / `/` | Brand, technology, solutions, Register, Login |
| Account | account.bioone.mn / `/account` | Central authentication, account dashboard and settings |
| B1Pay | pay.bioone.mn / `/pay` | Product landing and payment dashboard |
| B1Attend | id.bioone.mn / `/id` | Product landing and identity dashboard |
| POS | pos.bioone.mn / `/pos` | Merchant/terminal demo |
| Admin | `/admin` | Unified BioOne Admin Console, protected by staff RBAC |
| External demo | demo.bioone.mn / `/demo-portal` | Independent example application using B1Attend |

### Main landing page

- Premium Minimalism: white/light-gray backgrounds, restrained blue accents and blue 3D visuals; avoid excessive gradients, clutter and generic SaaS template aesthetics. Include MN/EN language toggle in navigation. B1Pay uses blue branding.
- Desktop hero: large headline and primary message on the left; combined 3D palm and face biometric visual on the right. Mobile: stack content and visual without horizontal overflow. Below hero show measured performance/technology metrics (e.g. <0.5s only if actually measured; otherwise label as target).
- Strong hero featuring a tasteful 3D palm/face biometric visual, scroll-linked animation, refined typography, lighting and motion. Respect reduced-motion settings and mobile performance; use static fallback if needed.
- Technology section: Current technology — Palmprint Recognition (RGB Camera, AI Recognition) and 2D Face Recognition (Face Embedding, RGB Camera); blue-accented cards. Next-generation technology — Palm Vein, 3D Face, Iris Recognition; muted light-gray cards with Planned/In Development labels only as warranted. These are not active MVP capabilities.
- Explain the real problem, how RGB biometric technology works, and its two practical applications. Do not portray palmprint as palm-vein recognition.
- Distinctive, interactive product cards for the four products; each opens its dedicated product website. Any future solution gets a smaller, muted Coming Soon card with no onboarding link.
- Main navigation includes Login and Register, with authenticated account access replacing these when signed in.
- Keep product-specific design identities consistent with BioOne branding; accents are listed in section 2.
- Responsive layouts, accessibility, readable contrast and intentional animation states are required.

## 4. Unified account + selective registration (final decision)

One BioOne account per person; **not** separate duplicate accounts per product, and **not** automatic activation of every product.

Registration entry points:
- BioOne Register: user explicitly chooses B1Pay, B1Attend, or both (at least one required).
- B1Pay Register: same central registration with B1Pay preselected; user may add B1Attend.
- B1Attend Register: same central registration with B1Attend preselected; user may add B1Pay.

### Registration flow

1. Select desired services; no future services may be selected.
2. Build a dynamic form containing the union of common fields and selected services' required fields. Deduplicate shared fields.
3. Create BioOne credentials: name, phone, email, unique username (or verified email as login identifier), password, contact OTP verification and recovery setup. Verify contact server-side; OTP is short-lived, rate-limited and single-use.
4. Explain biometric use and obtain explicit, purpose-specific consent for each selected service and modality.
5. The updated default enrollment sequence is Register Palmprint, then Register Face, using an RGB camera and quality checks to generate templates/embeddings. Explain the purpose of each modality before capture; both are part of the normal Capstone registration flow, with explicit service-specific consent. If consent is declined or enrollment fails, do not silently mark enrollment complete; offer a documented accessible/recovery path or keep registration pending. Capture each modality once for both services when authorized and compatible.
6. Create the core account and only selected service memberships/profiles; create a demo wallet only for B1Pay and an identity profile only for B1Attend.
7. Redirect to the originating product dashboard if activated, or to BioOne account dashboard when registering from the main website.

Illustrative form fields (adjust based on actual MVP business rules):

| Field | Common | B1Pay | B1Attend |
| --- | --- | --- | --- |
| Name, phone, email, OTP | required common account setup | reused | reused |
| Username or email + password | common credential | reused | reused |
| Palmprint / face enrollment | shared capture infrastructure | payment-specific consent | identity-specific consent |
| Wallet PIN | no | yes, if PIN policy adopted | no |
| Wallet profile | no | yes | no |
| Identity display name/profile | no | no | yes |
| Consent | account terms | separate | separate |

A payment-only user must not become a B1Attend member, receive a B1Attend profile or appear in B1Attend biometric lookup by default. Likewise an identity-only user gets no wallet or payment membership.

### Later service activation

From BioOne Account or an inactive product landing page, users can activate another service. Reauthenticate, gather only missing fields, obtain new service-specific consent, and reuse suitable biometric templates only when explicitly authorized. Otherwise recapture. Do not create a second BioOne account. Support disabling services and revoking their biometric permissions; removal from eligible search must take effect immediately. Account deletion/retention policies must be explicit.

## 5. Login and SSO (UPDATED — latest decision overrides earlier biometric-only login suggestions)

Central BioOne login uses **credentials first, then mandatory biometric 1:1 verification** for a new fully authenticated session. A successful password check alone is not a complete login. Existing valid, fully verified SSO sessions can be reused across enabled internal products; do not prompt for both factors on every route change. Fresh verification is required when policy or risk demands it.

### Login flow and UI

1. Login: email or username + password; Continue; Forgot password; Create account. Validate credentials on the server.
2. Verification: create only a short-lived restricted pre-authentication challenge bound to the known account. Offer Palmprint / Face tabs, as in the supplied UI references. Open camera only when needed, perform quality/liveness checks and compare against that account's authorized template(s) of the chosen modality. No 1:N gallery lookup for ordinary web login. Failed, cancelled, expired or replayed challenges cannot create a full session.
3. Success: show Identity verified / Authentication successful, Password verified and Biometric matched only after actual checks succeed. Issue the fully authenticated session on the server and redirect to the originating authorized dashboard. UI prototype's Simulate verification / Restart demo controls must remain demo-only and must never bypass real authentication.

Visual direction: clean white login card on light-gray background, blue BioOne mark and scanning illustrations, black primary button, three-stage Login / Verification / Success progress indicator, responsive layout. Provide live camera guidance, accessible errors and recovery. Avoid exposing whether an account exists in public error messages.

| Login origin | Successful destination |
| --- | --- |
| BioOne main | BioOne Account dashboard (all active services) |
| B1Pay | B1Pay dashboard only |
| B1Attend | B1Attend dashboard only |
| Admin | Admin Console only after staff authorization and stronger authentication |

- All three public surfaces use the same central credential and authentication system. Preserve safe allowlisted return destinations; enforce membership server-side on every protected API.
- An existing fully verified session supports SSO into active products; inactive products show activation, not private data. Reauthenticate when needed for subsequent sensitive access; do not confuse SSO with permission to use all products.
- Prefer a mature authentication library/provider, OpenID Connect and OAuth 2.0 Authorization Code + PKCE where applicable. Secure HttpOnly cookies, HTTPS in production, CSRF defenses, expiration, logout and revocation. Never issue full access tokens before the biometric challenge succeeds.
- Account authentication is independent from optional B1Attend membership. Account-authentication consent is distinct from payment and external-identity consent. A Pay-only user can verify their BioOne account without appearing in B1Attend's external user gallery.
- Password recovery must not bypass the required assurance level; use a secure recovery flow and revoke compromised sessions. RGB biometrics are not a production-grade second factor by themselves; evaluate passkeys/device-bound factors and accessible alternatives for real deployment.
- B1Attend external sign-in can reuse an adequately verified SSO session or request fresh account-bound verification; passwordless describes the external application's experience, not a blanket removal of BioOne credentials.
- B1Pay POS is different: deliberate camera-based identification of an unknown payment customer uses scoped 1:N; a matched identity is not transaction authorization. Require fresh transaction-bound confirmation and step up with PIN/passkey for high-risk/high-value payments (threshold configurable, not yet agreed).

### Performance distinction

For one template per person, brute-force 1:N compares against N candidates (100, 1,000, 10,000 or 1,000,000); 1:1 checks the known account's template. Multiple templates may require several comparisons. This is a comparison-count illustration, not a measured latency claim. Benchmark capture, inference, liveness and end-to-end latency separately.

## 6. BioOne Account dashboard

The central dashboard is the user's ecosystem control center, not a merged payment/identity dashboard.

- Overview: profile and active product cards, links to product dashboards.
- Manage services: activate/deactivate B1Pay/B1Attend; future services remain Coming Soon.
- Personal information and account recovery.
- Manage biometrics: enrollment status, update/remove, consent by service and modality.
- Security and privacy: sessions/devices, account-level security events, logout, data controls.
- Detailed wallet balance/transactions belong to B1Pay; detailed third-party authentication history belongs to B1Attend. Account-level security logs are distinct from B1Attend external login history.

## 7. B1Pay — product requirements

### User website/dashboard

- Product-specific landing page with biometric payment explanation and central Login/Register.
- Wallet balance, demo top-up, income/expense summaries, transaction list and detail, payment security settings.
- Use a simulated wallet and fictional money in MVP; clearly label Demo/Test mode. Do not connect to actual banks or claim real settlement without explicit scope and compliance work.
- Merchant/terminal management can be a minimal role-protected view; user and merchant privileges must be separate.

### POS demo — key showcase

Build a convincing full-screen POS experience with real camera access, animated scanning and voice feedback; not just static buttons pretending to recognize users.

1. Merchant enters payment amount / creates payment intent (show store, amount, currency, transaction reference).
2. User explicitly starts biometric payment; request camera permission and explain camera use.
3. RGB video detects whether an eligible palm or face is presented. No mandatory manual Palm/Face mode selection in normal flow; optional manual fallback may be provided.
4. Hand/face detection routes frames to the corresponding recognition pipeline automatically. If both are visible, proposed UX prioritizes a deliberately presented palm; if ambiguous or multiple people are visible, ask for repositioning/selection instead of guessing.
5. Check quality, liveness and matching confidence. Search only eligible B1Pay users with active payment consent for the relevant modality.
6. Show the payment amount and require intentional transaction authorization. A face appearing in the camera must never automatically debit a wallet. Bind authorization to the identified user, terminal, amount and short-lived payment intent; step up with PIN/second factor when appropriate.
7. Server validates balance and permissions, executes a demo transaction atomically and idempotently, then returns authoritative success/failure.
8. Show result, receipt/reference and reset for next customer; stop camera when not needed.

Suggested state machine: `idle → amount_ready → consent/camera → detecting → quality/liveness → identifying → confirmation → processing → success | failure → reset`. Handle cancellation, no match, low confidence, ambiguous match, timeout, camera denial, insufficient balance and network error. Prevent repeated scans or retries from creating duplicate charges.

### POS animation & voice

- Real camera preview with hand or face landmarks/outline; animated scan line or progress ring; no falsely displayed landmarks.
- Clear status labels, smooth scanning-to-verification-to-success transitions, green checkmark success animation, clear error animation, visible amount and receipt.
- Voice feedback with locally stored prerecorded Mongolian audio (MP3/WAV) preferred for predictable pronunciation and low latency; ElevenLabs or another suitable TTS can be evaluated. Include mute, visual equivalents and browser audio-unlock handling. Avoid repeating voice prompts every frame.
- Trigger speech based on real state transitions, especially success only after server-confirmed payment.

Example Mongolian prompts:
- `Гарын алгаа эсвэл нүүрээ харуулна уу.`
- `Гараа ойртуулна уу.`
- `Төлбөрөө баталгаажуулна уу.`
- `Танилт амжилтгүй. Дахин оролдоно уу.`
- `Дансны үлдэгдэл хүрэлцэхгүй байна.`
- `Төлбөр амжилттай төлөгдлөө. Баярлалаа.`

### B1Pay — implemented state (2026-12-06, updated 2026-12-20; supersedes the generic POS/dashboard notes above)

Covered by `backend/tests/test_payments.py`. Money is fictional demo money; there is no bank, card or real settlement, and no liveness/presentation-attack detection is claimed.

- **Demo POS flow** (`/b1pay/demo-pos`, old `/demo-pos` redirects): choose merchant → amount → ONE biometric, palm 1:N or face 1:N (one camera, `AutoCapture` picks whichever is shown) → PIN by amount → pay → receipt. A palm match pays on its own; a face match shows the name and waits for a "Pay" tap (owner's decision: a face in view must never debit by itself). After a match the session is `verified` and a second scan is refused (409). Ledger `authentication_method` is `palm`, `face`, `palm_pin` or `face_pin`. The merchant and amount are locked while a checkout is open. The terminal shows no "Customer" card; the step bar shows progress.
- **PIN rule (single source: `backend/app/config.py`)**: `pin_threshold = 100_000` ₮ and `max_pin_attempts = 3`. The backend decides `pin_required` and returns it with the session; the browser only displays it. Below the threshold: palm or face, no PIN. At or above: palm or face + a **4-digit PIN** (Argon2id hash in `b1pay.payment_security`). Three wrong PINs cancel the transaction and lock further attempts for `pin_lock_seconds` (300). The lock and the guess counter belong to the customer, so a new session does not reset them.
- **Anti-splitting**: if the customer's no-PIN payments within `pin_cumulative_window_seconds` (3600) plus the new amount reach the threshold, a PIN is required too. So a PIN prompt on a 10,000 ₮ payment after about a dozen small ones in an hour is expected, not a bug. A payment made with the PIN starts the count again. `PIN_CUMULATIVE_WINDOW_SECONDS=0` switches the rule off.
- **Biometric payment pause**: the customer can switch biometric payment off (password required); it blocks checkout at the scan step and again at confirm.
- **Merchants** (`b1pay.merchants`, demo only: no real integration with any business, even where a name is a real brand): CU, GS25, Tom N Toms, Ресторан, Их дэлгүүр, Бусад (a plain one-tap merchant, shown as "Бусад" in the history). The merchant name and category are copied onto the session and transaction. The selected merchant id is kept in `localStorage` (`bioone.b1pay.pos.merchant.v1`); the terminal history is filtered by it. No merchant login or dashboard.
- **Customer dashboard** (outside the site shell, uses the unified BioOne account): `/b1pay/dashboard`, `/b1pay/transactions`, `/b1pay/transactions/:id`, `/b1pay/finance` (computed from the ledger in Asia/Ulaanbaatar), `/b1pay/biometrics` (PIN, payment rules and pause switch only; palm and face are changed in `/profile/biometrics`), `/b1pay/top-up`, `/b1pay/settings` (profile, password change, language, theme, sign out). Private routes require a session; a user without a B1Pay membership sees an activation notice. APIs: `GET /api/wallet`, `/api/wallet/transactions[/{id}]`, `/finance`, `/security`, `POST /topup`, `/pin`, `/biometric-payment`, `GET /api/payments/config`, `POST /api/auth/password`. A user only ever reads their own rows; other users' transaction ids return 404.
- **Database**: Alembic `0008_pay_merchants_security_ledger` adds `b1pay.merchants` and `b1pay.payment_security`, extends `wallets`, `payment_sessions` and `transactions` (merchant snapshot, verification flags, status), keeps the old `wallets.pin_hash` column unused, and enables RLS on the new tables.
- **Round trips**: the POS writes each step with one statement where it can (data-modifying CTEs in `pay.py`), and `runtime_settings` caches `core.app_settings` for 10 s (cleared on admin change). One payment went from about 60 to about 22 database round trips (counted on local Postgres). The model itself takes milliseconds; on hosted Supabase each query is about 0.35 s, which is why the count matters. Hosted time not measured.
- **Future structure**: B1Pay Personal (the dashboard) and Demo POS exist; B1Pay Business is not implemented.
- **Known gaps**: voice MP3s for `pin_locked` / `biometric_disabled` are not generated (browser speech fallback); `b1pay.css` still contains superseded POS rules; the in-memory rate limiter is per process.

## 8. B1Attend — product requirements

B1Attend's MVP is **student classroom attendance**. An instructor opens check-in for a class session. A student checks in once for that session using a consented, account-bound palm or face check, with manual attendance available. Instructors review only the classes they are authorized to manage. Use fictional courses and synthetic rosters for the Capstone demo until real enrollment and integrations are scoped.

### B1Attend — implemented state (2026-12-12, updated 2026-12-20; supersedes the generic dashboard notes below)

Fictional classes, no money. Rosters, sessions and records come from the backend (`app/attend.py`, `GET /api/b1attend/me`).

- **Student dashboard** (`/b1attend/dashboard`, outside the site shell, same shell as the B1Pay wallet: glass top bar with Glisse `TabBar`, floating bottom tab bar on phones, animated Aurora background). Files: `frontend/src/features/b1attend/dash/` (`AttendShell`, `Home`, `Classes`, `Schedule`, `Attendance`, `Settings`, `StudentCard`, `data.ts`, `ui.tsx`, `attend.css`). It reuses `b1pay/wallet/wallet.css` (`.pw-*`) and only swaps the palette (`.pw.ba`).
- **Routes**: `/b1attend/dashboard` (Нүүр), `/classes`, `/classes/:courseId` (16-week table per lecture / lab / seminar), `/schedule`, `/attendance`, `/settings`. The old `/b1attend/course/:id` redirects to `/b1attend/dashboard/classes/:id`. Teachers are sent to `/b1attend/demo-teacher`. Signed-out users go to `/login?from=b1attend`.
- **Palette**: B1Attend green. Primary `#10B981`, deep emerald `#047857`, mint `#A7F3D0`, light surface `#F0F6F2`, dark surface `#142820`, dark background `#0A1712`. The Aurora uses emerald + mint (`#10b981`, `#82cfad`, `#bcebd9`): no yellow-green. Status colours: present green, late amber, absent red, excused blue. Light and dark come from `useB1attendTheme` (localStorage `bioone.b1attend.theme`, default light).
- **Numbers are real, never invented.** Everything on the dashboard is computed in `useAttendData`. A class counts only when it is closed, has already started, and the student has a record for it or was on the roster while it ran. A future class, or one that ran before the student joined, is never counted as missed. Plain numbers (`3`, not `03`). The weekly bar chart shows a bar only on days a class was held.
- **Absence rule**: a class counts as held only when attendance was opened and closed and at least one student has a record (`wasHeld` in `data/store.ts`). A date added with "Record this date", or a session closed with nobody recorded, marks nobody absent: students stay "Waiting" and it is left out of the absent count, the rate and the 16-week totals. Historic rates can change because of this.
- **Session auto-close**: a check-in session left open counts as closed 4 hours after it opened (`SESSION_MAX_HOURS`, `closed_sql()` in `attend.py`); opening a new session closes the stale ones of that course. Test: `test_session_left_open_on_another_day_ends_by_itself`.
- **Still static (frontend `data/mock.ts`)**: the class catalogue (title, code, days, start time, room, teacher), the term start (2026-09-07, 16 weeks), a 90-minute class length (placeholder) and the class kind. A room named "Lab …" counts as a lab, everything else as a lecture; a seminar is not recognised yet. Excuse requests are kept in the browser only. Real times, kinds and durations need a course table in the backend.
- **Schedule**: desktop week time grid (Mon–Fri, plus Sat/Sun when used), phone day strip, previous / next week. Colour is by kind: lecture green, lab / seminar amber.
- **Student card** (`StudentCard`): the same ReactBits `ReflectiveCard` the B1Pay wallet uses (camera off, no `webcam` prop), green tint, name, university, masked student number (last 4 hidden), labelled as a demo concept, not an official document. The fingerprint tile is green on B1Attend and blue on B1Pay (`wallet.css`).
- **Copy**: the tab and page are "Ирц" (not "Цаг бүртгэл"); names are shown as written, not upper-cased; the first quick action is "Оюутны үнэмлэх" (opens Settings).
- **Teacher demo** (`/b1attend/demo-teacher`, `TeacherDemo.tsx`): inside the main site shell (its CardNav bar stays) with a quiet header: a plain `BackLink` ("← B1Attend", to the previous page, else `/b1attend`) and "End demo". No second navbar, no Aurora, no theme toggle. The picker is a searchable list of teacher cards; the class view is restyled under `.ba-teacher` in `dash/attend.css` (same `.pw.ba` palette). "Close check-in" is also in the status bar next to the live count. A teacher demo hides the student's own session; opening `/b1attend/dashboard` ends the demo (`endTeacherDemo` in `data/auth.ts`) and restores the account.
- **Check-in camera** (`checkin/Terminal.tsx`, `features/account/AutoCapture.tsx`): one camera, no Palm / Face switch. MediaPipe looks for an open palm first, else one face; a switch needs 6 frames in a row; two faces are never guessed between. The detected modality goes to the server, which searches only the class roster. Camera and detectors stay ready for 6 s between students (`IDLE_MS`); the result screen shows 1.8 s. Frames are not stored.
- **Scan animations are shared with B1Pay** (`b1pay/pos/ScanVerify.tsx`, `SearchTree.tsx`): palm while searching = a palm hopping through a gallery grid (1:N picture; which cell lights up means nothing and no customer data is shown), face = the tick ring with a radar sweep. The captured image is not shown anywhere.
- **Known gaps**: the term matrix and class-level reports were only checked with the three demo students.

### B1Pass — implemented state (2026-12-13, updated 2026-12-20)

Tickets and memberships entered with palm and face. **Accent is yellow** (`#f0c04a` dark, deep amber text + `#f5c518` fills in light); a violet palette from an earlier brief was rejected by the owner. B1Pass needs an active B1Pay membership (it has no biometric consent of its own).

- **Where**: `frontend/src/features/b1pass/` (`data/store.ts`, `dash/`, `organizer/`, `gate/`, `Landing.tsx`, `pass.css`). Same shell as the B1Attend dashboard (Glisse `TabBar`, `ProductNavbar current="b1pass"`, `wallet.css` base, `.pw.bp` palette).
- **Routes**: `/b1pass` (landing), `/b1pass/dashboard`, `/marketplace`, `/events/:id`, `/passes`, `/passes/:id`, `/history` (outside the shell, need a sign-in and an active B1Pass membership; without it `PassShell` shows only "not active" + "Add a solution" → `/profile#services`), `/b1pass/demo-organizer[/:id]` (in the shell, like the teacher demo), `/b1pass/demo-gate` (full-screen kiosk, `?event=` preselects). Login return path `/login?next=/b1pass/dashboard` (`safeNext` allows `b1pass`).
- **Data lives on the server** (Alembic `0011_b1pass`, backend `app/b1pass.py`, tests `backend/tests/test_pass_purchase.py`): schema `b1pass` with `organizations`, `events`, `pass_types`, `passes`, `entries` (RLS on). The six demo venues are seed rows in the migration (M bank arena, UG Sport, Өргөө кино театр, Playtime Festival, MESA E-sports, МУИС-ийн номын сан; photos in `frontend/public/b1pass/`; real brand names used as demo partners only, no integration, events fictional, windows long so the demo does not go stale). **There are no fictional pass holders:** every pass is a real purchase and every entry a real gate decision. The browser keeps nothing; `data/store.ts` only fetches and caches.
- **Display**: the seed catalogue is stored in English; `useCatalog()` in `b1pass/format.ts` shows Mongolian titles, descriptions and pass type names. An event that has started but is still open shows "<date> хүртэл нээлттэй" instead of its past start date (`useWhen().span`).
- **API:** `GET /api/b1pass/events` (public catalogue with sold counts), `GET /api/b1pass/me/passes` (own passes and entries), `GET /api/b1pass/organizer/{org}` (all passes and entries of a venue: signed-in accounts only, holder names masked, no emails), `POST /api/b1pass/gate/identify`, `POST /api/b1pass/gate/manual` (signed in), `GET /api/b1pass/gate/{event}/holders`, and the purchase `POST /api/wallet/pass-purchase`. Organizer access is an open demo for any signed-in account (real staff RBAC, section 12, is not built); event editing and pass cancelling were dropped from the organizer.
- **Purchase is paid from the real B1Pay wallet:** the browser sends only `event_id`, `type_id`, one face frame, an optional PIN and an `Idempotency-Key`; the server reads the price, checks the face 1:1 against the signed-in customer, applies the B1Pay PIN rule / lock / biometric pause / balance, and in one transaction locks the ticket type (the last ticket goes to one buyer), debits the wallet, writes the ledger row ("B1Pass · <event>", category `service`, method `face` / `face_pin`, `terminal_id` `b1pass-web`) and inserts the pass (`ref` = `BP-` + first 8 characters of the transaction id). The same key never charges or issues twice. B1Pass keeps no balance of its own; the dashboard chip reads `GET /api/wallet`. A demo-mode (non-API) session or a non-B1Pay member cannot buy.
- **Gate** (`gate/DemoGate.tsx`, `data/gate.ts`): setup is a photo grid of venues plus an entrance. The kiosk uses the shared capture (`AutoCapture`, `ScanVerify`). The crop goes to `POST /api/b1pass/gate/identify`; **the server builds the candidate list itself** (holders of a non-cancelled pass for the event, max 500), runs the palm / face 1:N search (`service: "b1pay"`), then in one transaction checks the pass (unknown, no pass, used one-time ticket, expired, not yet valid, wrong entrance, cancelled), spends a one-time ticket and logs the entry (granted or denied, method `palm` / `face` / `manual`). The identify endpoint is open like the POS (set `TERMINAL_KEY` to require a key). Voice lines use `public/voice/b1pass/*.mp3` (not generated yet), then a browser voice if any.
- **Pending:** real staff RBAC for the organizer and event editing; palm 1:N then face 1:1 at the gate (now one modality per scan).

### B1Care — implemented state (2026-12-13, frontend + backend)

Demo healthcare: book a visit, check in at a kiosk with palm / face, a doctor works a live queue and writes the record, the patient reads it in the portal. **Accent is red** (`#d62839` fill and `#c81e3a` text in light, `#f4727f` dark; icon HeartPulse; status colours stay distinct: scheduled blue, in consultation teal). Everything is fictional (BioOne Medical Center, Dr. Anu Bold / Dr. Temuulen Dorj / Dr. Saruul Enkh) and nothing is a medical device or claims compliance. AI only confirms identity: no AI diagnosis, no AI prescriptions, and a biometric match never opens a record.

- **Where**: `frontend/src/features/b1care/` (`data/api.ts` fetch + `useApi` polling hook, `dash/` patient portal, `doctor/`, `clinic/DemoClinic.tsx`, `Landing.tsx`, `care.css`, generated from `b1pass/pass.css` with a red palette, scoped `.pw.bc`, classes `bc-*`). Backend `backend/app/b1care.py`, migration `0012_b1care`, tests `backend/tests/test_b1care.py`.
- **Routes**: `/b1care` (landing), `/b1care/dashboard`, `/appointments`, `/book`, `/records`, `/records/:id`, `/prescriptions` (patient portal, need a sign-in and an active B1Care membership, else `CareShell` shows the same "not active" notice; same Glisse shell as B1Pass), `/b1care/demo-doctor[/:id[/:appointmentId]]` (inside the site shell like the teacher demo: picker, queue, consultation), `/b1care/demo-clinic` (full-screen kiosk). `safeNext` allows `b1care`.
- **Data** (schema `b1care`, RLS on): `clinics`, `departments`, `doctors`, `doctor_schedules` (Mon-Fri 09-13 and 14-17, 30-minute slots, Ulaanbaatar time UTC+8), `visit_types`, `doctor_visit_types`, `appointments`, `patient_profiles`, `medical_records`, `prescriptions`, `record_audit`, `checkin_logs`, `access_logs`. Users are `core.users`. Two partial unique indexes make a double booking impossible (one doctor + time, one patient + time among live appointments). Booking horizon 14 days. Statuses: scheduled, checked_in, waiting, in_consultation, completed, cancelled, no_show (check-in sets `checked_in`; the doctor queue treats `checked_in` and `waiting` alike).
- **Kiosk flow** (`POST /api/b1care/kiosk/identify` then `/kiosk/checkin`): the server builds the search list itself = patients with an appointment today at that clinic who ticked "agree to kiosk check-in" in their health profile; the palm / face 1:N search runs over them (`service: "b1pay"`, so the patient must also be a B1Pay member with palm / face consent; B1Care has no biometric consent of its own). A palm match returns a 120-second signed token and the kiosk then verifies the same person's face 1:1; a face match is itself the verification and asks "Is this you?". Check-in validates identity, appointment today, clinic, not cancelled, not already checked in, picks among several appointments, assigns the queue number and writes `checkin_logs` (palm / face / manual, no images). The kiosk shows a masked name, time, doctor, room and queue number only. Reception fallback (`/kiosk/{clinic}/today`, `/kiosk/manual`) needs a signed-in account and is logged as `manual`. Idle returns after 7 s and clears the patient. Voice lines are Mongolian (`clinic/voice.ts`); the MP3s in `public/voice/b1care/` are not generated yet, so a browser voice is used if there is one.
- **Access rules**: a patient reads only their own appointments, records and prescriptions (another person's record id returns 404); a doctor (demo role: any signed-in account may open a demo doctor's dashboard, labelled as demo, it grants nothing else) sees only patients who booked with that doctor, history only from that clinic and only for a live appointment; every read or write of a record is in `access_logs`, record creation is in `record_audit`. Realtime is polling (3 s doctor queue, 5 s patient pages).
- **Still static in the frontend**: the clinic name in the kiosk header (`CLINIC_NAME`, not read from `b1care.clinics`).
- **Known gaps**: B1Pay payment for visits (visit types have a `price` column, all 0; `appointments.payment_ref` unused); real doctor / clinic-operator accounts and RBAC (section 12); the palm 1:N path is only tested with a stubbed palm search (no palm dataset locally); phone and English variants of the kiosk and doctor pages were checked only by eye; record edits after completion are not built (audit table supports `update`).

### Shared UI conventions for B1Pass, B1Attend and B1Care

- **Active tab** in the phone bottom bar and the desktop `TabBar`: only the icon and label take the product colour (`--lg-tab-selected: var(--accent)` under `.pw.bp|ba|bc`); the pill stays Glisse's grey. Do not add a tinted or outlined pill. B1Care has four tabs, so its bar width is overridden to a quarter each.
- **Loading** is a skeleton (the shared `pw-skel` shimmer), never a spinner or "Loading…" text: B1Pass `PageSkeleton` / `Skeleton` (`b1pass/ui.tsx`, pages gate on `state.ready` so an empty state never flashes), B1Care `Working`. Spinners stay only for an action in progress (paying).
- **Link-buttons** (`.bp-btn`, `.bc-btn` on `<a>`) set their colour explicitly because wallet.css has `.pw a { color: inherit }`.
- **Search tree and scan colours** follow the product: blue on B1Pay; `.bp-gate`, `.bc-gate`, `.ba-teacher` recolour `.sv`, `.cap` and `.st-*` (yellow, red, green).
- **Translations**: B1Pay's `t()` looks in `pay2Mongolian` → `b1payMongolian` → the global dictionary in Mongolian mode, and in `pay2English` → `b1payEnglish` → the key in English mode. Put a Mongolian value only in a Mongolian dictionary.
- **Dates**: browsers have no Mongolian month names (`mn-MN` falls back to "Dec 13"), so Mongolian dates come from `shared/mnDate.ts` as `2026.12.13` with short weekdays (Да, Мя…). Used by the `format.ts` of B1Pay, B1Pass and B1Care and the B1Pay finance week chart.

### Main site, account and chrome (2026-12-11 to 2026-12-13)

- **Navbar, main site** (`app/Shell.tsx`, `components/CardNav.jsx` + `CardNav.d.ts`, `index.css` end): one React Bits CardNav on every width, `openOn="hover"`. Desktop (≥981px): menu button left, BioOne logo centre, "Нэвтрэх" + "Бүртгүүлэх" right; the open panel is three equal cards, each one column of four rows with an icon (product tones pay `#7b92ff`, attend `#34c38f`, pass `#f0c04a`, care `#f4727f`): Танилцах (Нүүр, Шийдлүүд, Хэрхэн ажилладаг вэ?, Дараагийн үеийн технологи → `/#next-technology`, id in `ResearchCards.tsx`), Шийдлүүд (the four products), Live Demo (Demo POS, Багшийн, Зохион байгуулагчийн, Эмчийн demo); the language toggle (MN / EN) is the panel footer. Phone: logo left, buttons and menu button right; "Танилцах" is one collapsed dropdown, each solution is an accordion row that opens to "Танилцах ↗" and "▶ Demo" (`PhoneExplore`, `PhoneSolutions` in `Shell.tsx`), the footer holds the language row and, signed out, a "Нэвтрэх | Бүртгүүлэх" row (`menuActions`); the page behind does not scroll while it is open. Signed in, the `utility` slot holds `NavActions`. `CardNav.jsx` got four small additions: item `node` and `hideHead`, props `menuActions` and `forceNarrow`. Not checked in a browser: the signed-out bar and the phone "Нэвтрэх | Бүртгүүлэх" row, hover opening on a real pointer.
- **Phone dock (experiment, owner's note 2026-12-13)**: on phones (≤700px) the account buttons leave the bar and stack as a vertical dock centred on the screen's height, 4px from the right edge: home via `.nav-dock` in `Shell.tsx` / `index.css`, product pages via a media rule on `.product-nav .product-nav-group` in `product-navbar.css`. On product pages the BioOne pill is hidden on phones (wrapper shrinks to 16px) and the Solutions sheet carries a "BioOne нүүр хуудас" button (`.product-sheet-home`). **If the dock proves awkward, revert** to the Hub and profile buttons in the top bar on the right (last commit with that layout: `d92b121`): delete `.nav-dock` and the phone media rules in `product-navbar.css`, and restore the BioOne pill, the 72px wrapper and `showLanguage` on product pages.
- **`NavActions`** (`shared/NavActions.tsx`, styles in `shared/product-navbar.css`): one Glisse `Glass` container of equal 36×36 round buttons, built only with Glisse (`Glass`, `Button`, `Menu`), no Astryx. (1) Language toggle (EN / МН) only where `showLanguage` is on: product pages pass `false`, so the language is changed from the home navbar. (2) Hub (grid icon, "BioOne Solutions"): only the solutions the account has (✓ on the current one) plus "Add a solution" → `/profile#services`; no locked or "coming soon" tiles. (3) Profile menu with the saved photo (`Account.avatar`, else initials; round avatar style `.product-nav-photo`): "Manage account", "Biometrics and security", "Sign out". Menus appear only when signed in; otherwise Register shows. They open below their button with Glisse's morph animation (`.lg-menu-card` top `calc(100% + 14px)`; trigger kept visible via `opacity: 1 !important`). Do not replace them with hand-made dropdowns.
- **Product navbar** (`shared/ProductNavbar.tsx`, used by all four dashboards): a fixed bar (max 1080px) with a `Glass` BioOne pill on the left (hidden on phones) and `NavActions current=…` on the right; pill and button group both 44px tall (pill padding `0 16px`, wordmark 1rem, weight 500). `tone` follows the page theme via `color-scheme`.
- **Single sign-on** (`shared/session.ts`, `features/b1pay/data/accounts.ts`, `features/b1attend/data/auth.ts`): one session store hydrated from `GET /api/auth/me` (httpOnly `core.sessions` cookie); signing in once opens every service the account is a member of, signing out clears all. `/b1pay/login` and `/b1attend/login` redirect to the unified `/login` with the origin kept. Teacher demo sessions never enter the shared store. Every dashboard checks the membership (`core.user_services`): a B1Pay-only account sees only B1Pay in the Hub (`NavActions` uses `b1attendActive`, not the student role) and a "not active" notice with "Add a solution" on the B1Attend, B1Pass and B1Care dashboards.
- **Home** (`features/bioone/Home.tsx`): four live cards from `solutions` in `app/products.ts`. Order everywhere (cards, Hub, menus, login, register, profile): B1Pay, B1Pass, B1Attend, B1Care (owner's choice, 2026-12-24); `futureProducts` is empty. Signed in, the two Register buttons become "My solutions" → `/profile#services`. On phones the two buttons of "Try it, or open an account" stack at full width (`home.css`, end).
- **Backgrounds**: everything outside the dashboards uses the home page's `GradientASCII` (`shared/SiteBackdrop.tsx` / `PageBackdrop`, `shared/site-backdrop.css`): `/profile*`, `/login`, `/register` and the four landings. Absolutely positioned, one viewport tall, scrolls with the page and fades into `#060c19` (not `fixed`). Pages cap `.container` at about 1324 px, so the ground uses `max-width: none; width: 100%` on `.registration.with-ascii` and a full-width wrapper elsewhere. `product` (`pay` blue, `attend` green, `pass` yellow, `care` red) swaps the gradient stops on landings; profile, login, register and home stay blue. **The four dashboards keep the Aurora background and must not get the ASCII.** The home page end (closing call to action + footer) has one blue Aurora rising from the bottom (`.footer-aurora` in `Shell.tsx`, home only; owner's choice, 2026-12-24).
- **Product landings** (B1Pay, B1Attend via `shared/ProductLanding.tsx`; B1Pass, B1Care via `shared/MinimalLanding.tsx` + `minimal-landing.css`): intro on the left (Glisse `Glass` back pill, product name, h1, description, Register) and one glass panel on the right (58 % opaque, blurred, per-product tone) with four benefits, demo links and a foot line. `/b1pass` and `/b1care` start with "← Бүх шийдлүүд" (`BackLink`, fixed, to `/#solutions`). The `bp-land` / `bc-land` rules in `pass.css` / `care.css` are unused and can be deleted.
- **Login** (`/login`, `features/account/Login.tsx`, `login.css`): dark glass card (`rgb(10 18 36 / 72%)`, blur; `.login-page.with-ascii …`, higher specificity because the white-card rule loads later), form left and a panel listing all four solutions right (product dot on the name line, "B1" in the product colour, the origin from `?from=` highlighted), one column on phones; tab title "Нэвтрэх | BioOne". **Still password-only**: the mandatory 1:1 biometric step of section 5 is not built and no simulated verification was added.
- **Sign-in and registration finish** (2026-12-24): the "Нэвтрэх" button and the last "Дуусгах" of a new registration are `GlassActionButton` (`components/liquid-glass/`, vendored; BioOne changes: the `joined` prop and one plain field in `glass-wave-renderer.ts`, so a reinstall loses them). `useWaveNavigate.ts` shows "Амжилттай", then opens the next page behind a blue wave. A sign-in with no `from` or `next` lands on the home page (`landing.ts`).
- **Register** (`features/account/Register.tsx`, `register.css`, dark glass `.with-ascii …`): four solutions as compact 2×2 tiles; the B1Pay tile stays ticked and locked when B1Pass or B1Care need it (sends `extras: ["b1pass","b1care"]`, needs `b1pay`, else 422; extras become `core.user_services` rows). Sticky bottom step bar (`.registration-card` uses `overflow: clip`, because `overflow: hidden` breaks `position: sticky`), Continue on the right and full width on phones. Form sections keep each service's accent. Details step: B1Attend asks university, student ID (checked per university in `universities.ts`) and program (backend refuses B1Attend without it: `student_profile_required`); B1Pass is info only (tickets are paid from the B1Pay wallet); B1Care asks date of birth (`shared/DatePick.tsx`, React Aria + `@internationalized/date`, `dark` / `accent` props, `.dp-dark` in `date-picker.css`), optional sex and blood type. Backend: `POST /api/auth/register` accepts optional `b1care_birth_date` (1900-01-01 to today, else 422), `b1care_sex` (male / female / unspecified), `b1care_blood_type`; a `b1care.patient_profiles` row is written only when something is given, and kiosk consent is never implied (Alembic `0013_b1care_sex` adds `patient_profiles.sex`; tests `backend/tests/test_register_birth.py`).
- **Memberships**: `core.services` holds `b1pay`, `b1attend`, `b1pass`, `b1care` (Alembic `0014_pass_care_services`). B1Pass and B1Care add no biometric consent of their own: their palm and face search runs on the B1Pay consent, so both need an active B1Pay membership (API answer `b1pay_required`). Tests: `backend/tests/test_services.py`.
- **Account centre** (`/profile`, `/profile/biometrics`, children of `AccountLayout` so the backdrop and `AccountTabs` stay mounted and the Shell page-fade treats `/profile*` as one page; `account.css`, dark glass cards, one neutral ramp and one blue accent `#3b6df0`, service colours only on small icons). `/profile` (`Profile.tsx`, `/api/auth/profile`): identity header whose avatar is a Glisse `Menu` (choose, take a photo in a Glisse `Modal`, remove; `AvatarPicker.tsx`, cropped to a 160 px JPEG in `avatarImage.ts`), "Personal details" collapsed by default, "Your solutions" (Active or Add; adding asks only what is missing, that solution's own consent and the password; `POST /api/auth/services`, errors `bad_credentials`, `already_active`, `b1pay_required`, `palm_consent_required`, `pin_required`, `student_profile_required`, `account_unavailable`), and a short palm/face summary. `/profile/biometrics` (`ProfileBiometrics.tsx`): palm and face cards (status, last updated, Update/Register behind password re-entry, `PalmCapture` / `FaceCapture`). This is the only place to change palm and face (`EnrollFlow.tsx` was deleted).
- **Once a day**: each modality may be replaced once per 24 hours (`ensure_change_allowed` in `api.py`, called from `store_palm_template` and `store_face_template`; HTTP 429 `biometric_change_limit`). The first hour after the account is made is free so a failed registration can be repeated; admin enrollment is not limited. `/api/auth/me` and `/api/auth/profile` return `biometric_updated_at` and `biometric_next_change` per modality.
- **Data loading**: the hosted database is ~0.35 s away per query. Frontend: `shared/query.ts` is one stale-while-revalidate cache for API reads (`useQuery`, `fetchQuery`, `setQueryData`, emptied when the signed-in account changes), used by the account profile (`profileData.ts`), the B1Pay wallet / finance / transaction detail and every B1Care `useApi` read; B1Pass and B1Attend keep one shared store. Backend: no `pool_pre_ping` (pool_recycle 180 and TCP keepalives, `db.py`), `session_user_id` trusts a session for 10 s (`security.SESSION_CHECK_TTL`; `forget_sessions()` on logout, password change / reset and suspension), `account_summary` is one SQL statement. Load-time gain expected, not timed.
- **Not done / not checked**: disabling a solution and revoking its consent; the profile, landings, login and register at phone widths; register steps after "details" in the dark theme; avatar capture with a real camera; `mongolian.ts` still holds unused keys ("Added automatically", "Upload a photo", "Add photo", "Edit photo").

### Running locally, tests and migrations (2026-12-20)

- **Tests** run on Supabase (owner's rule, 2026-12-21, see section 1): from `backend/`, `PYTHONPATH=../ai-engine uv run --no-sync pytest` (`app/config.py` reads `backend/.env`; do not set `DATABASE_URL`; the editable `bioone-ai` install is missing from `backend/.venv`, hence the path). Warning, by the owner's decision: the suite writes to the real database. `tests/test_admin.py` deletes every row of `core.app_settings` (the admin settings), and other tests create and delete users, wallets and payments; a stopped or failed run can leave test users behind, so check and remove them afterwards. Full suite: 120 passed on 2026-12-20 (then on local Postgres).
- **Migrations**: Alembic head is `0014`, applied to hosted Supabase (and to the old local Postgres, no longer used) (0011–0014 with the owner's go-ahead, 2026-12-13). Any new migration on hosted needs the owner's explicit go-ahead.
- **Liveness (2026-12-21)**: face frames pass MiniFASNetV2 + V1SE (pretrained, Apache-2.0, `ai-engine/bioone_ai/face/liveness.py`, weights in `ai-engine/checkpoints/face/`, downloaded with sha256 in the `Dockerfile`) inside `face.frame_vector`, so enroll, verify, POS, check-in, gate, kiosk and pass purchase all get it: 422 `spoof_suspected`, 503 `liveness_model_unavailable`. `FACE_LIVENESS_THRESHOLD` (default 0.5, GUESS; 0 = off). The test suite turns it off in `tests/conftest.py` (LFW photos). Palm: no public pretrained model, so `AutoCapture` asks for a fist then an open hand before sampling (browser only, not on enrollment). Neither is calibrated on webcams or spoof-proof.
- **Camera**: the preview pane blocks the camera, so every capture flow (POS, check-in, gate, kiosk, enrollment, avatar) still needs a check in a real browser with a real camera.

### Deferred external identity concepts

### B1Attend user dashboard

- Digital identity profile (do not claim government-verified identity unless actually verified).
- Connected applications, granted scopes/permissions, revoke application access.
- Authentication history: app, timestamp, modality, success/failure, relevant device/session details where appropriate.
- Active external sessions and security events where supported.
- Biometric/account management links back to central BioOne settings.

### External login experience

- Build a separate example application (e.g. Student Portal, fictional and not an integration with the real university).
- Display `Sign in with BioOne` alongside ordinary demo login if useful.
- Redirect to central authorization flow, show requesting app and requested claims/scopes, authenticate user and obtain consent.
- Support palmprint or face verification with liveness and appropriate account/device binding. Prefer 1:1 verification against a known account for remote web sign-in; do not require unrestricted camera-based 1:N search.
- For higher-risk operations use stronger factors such as passkeys/device-bound credentials; RGB biometrics alone are not a production-grade assurance guarantee.
- Return an authorization code to an allowlisted callback; external app receives only approved claims/tokens, never raw images or biometric vectors.
- External app opens its own authenticated dashboard; B1Attend records the authentication event. Show consent revocation and subsequent authorization behavior.

### Developer integration

Minimal developer portal/API docs: register demo application, client ID, approved redirect URIs, scopes and authentication flow example. Use established OIDC/OAuth components where feasible. External B1Attend integration is separate from internal BioOne SSO membership. Do not expose biometric matching endpoints or templates to third-party apps. Physical access and medical identity remain future scope.

## 9. Shared BioOne AI Core

One reusable model/inference codebase serves both products, while authorization and search eligibility remain product-specific.

Proposed pipeline:

`RGB capture → modality detection → quality checks → ROI/alignment → liveness assessment → embedding extraction → authorized matching → threshold/ambiguity checks → verification result`

- Palmprint: visible surface texture/lines using ordinary camera. Hand landmark detection (e.g. MediaPipe) is not identity recognition; use it for localization and palm ROI normalization, then a separately trained/evaluated palmprint embedding model (CNN/Siamese/metric learning candidate).
- Face: 2D face detection/alignment and an evaluated face embedding model (e.g. ArcFace-based); check model and dataset licenses before use.
- Liveness: investigate RGB presentation attack detection against printed photos, displayed images and replay videos. Evaluate limitations openly; do not claim spoof-proof security or equivalence to NIR/depth sensors.
- Matching: cosine similarity or another validated metric, modality-specific thresholds calibrated on validation data, reject unknown/ambiguous matches.
- 1:1 verification checks a known account; 1:N identification searches an eligible gallery (B1Pay POS use case). Separate the two evaluation protocols.
- AI service may be Python/FastAPI with PyTorch for research and ONNX Runtime for inference if useful; preserve existing working approach. Avoid unnecessarily adding Rust/Go, microservices or GPU dependencies.
- Model version, embedding version, quality, inference latency and threshold configuration must be tracked. Re-enrollment or migration required if embeddings become incompatible.
- Shared inference must not imply unrestricted shared access to users' biometric data.

### Research and evaluation

Use lawfully accessible, appropriately licensed palmprint and face datasets; verify modality compatibility with RGB. Obtain informed consent for any team-collected samples. Avoid publishing identifiable samples or storing them in Git. Split train/validation/test by identity as appropriate to prevent leakage; use distinct enrollment and probe samples for identification evaluation.

Report measured FAR, FRR, EER, ROC/DET where applicable, 1:N identification metrics (rank-1, FPIR/FNIR where feasible), liveness attack/bona fide error rates, latency and effects of lighting, distance, angle, hand placement, camera quality and gallery size. State sample sizes and limitations. Do not invent numerical results. Benchmark full POS response separately from model inference.

## 10. Data architecture & scoped biometric search

Recommended MVP: PostgreSQL with logical schemas `core`, `b1pay`, `b1attend` and optionally pgvector after assessing the current project. A single DB is acceptable for MVP; separate schemas alone are not a security boundary, so enforce database roles and backend access control. Separate deployments/databases may be considered later.

| Schema | Suggested tables |
| --- | --- |
| core | users, services, user_services, biometric_templates, biometric_consents, sessions, security_events |
| b1pay | wallets, transactions, merchants, terminals, payment_intents |
| b1attend | profiles, applications, app_consents, auth_sessions, auth_logs |

- `core.users`: one stable user ID and common account details.
- `core.user_services`: unique `(user_id, service_id)`, status, activation timestamps; service membership is not implicit.
- `core.biometric_templates`: user, modality, model/version, protected vector reference, enrollment state; use multiple templates when justified.
- `core.biometric_consents`: service, modality/template, consent version, status, timestamps. Revocation must be enforceable independent of other services.
- Service-specific profiles reference core user ID; create only on activation. Wallet ledger must use exact monetary representation (integer minor units or appropriate decimal), database transactions and idempotency.

### Search isolation

A B1Pay POS must never scan the entire BioOne user population by default. Its eligible gallery consists only of active B1Pay members with valid consent and an active compatible template for the presented modality. B1Attend must likewise use only its permitted population, and prefer 1:1 where appropriate.

For a small gallery use exact matching; when scale demands it, benchmark pgvector indexing and filtered/partitioned service-specific galleries. Ensure eligibility filtering is effective even with approximate nearest-neighbor indexes; do not return an unauthorized candidate or treat a post-filtered empty result as proof of no match without evaluating recall. Maintain service-specific search projections/indexes where needed. Logical reuse of a template does not forbid a controlled service-specific index copy. Revocation must invalidate access/search immediately.

Illustrative example: 100,000 core users and 20,000 eligible B1Pay users means the intended payment gallery contains 20,000 users, not 100,000. This is a candidate-count example, not a measured speedup.

## 11. Security, privacy & reliability

- Biometric data is sensitive and cannot be reset like a password. Minimize collection, avoid retaining raw frames by default, protect templates in transit/at rest and restrict vector search to trusted services. Do not claim embeddings are anonymous or irreversible.
- Explicit consent by purpose; provide alternative access/payment method, revocation and deletion workflow. No continuous background identification of bystanders.
- Protect credentials with suitable password/PIN hashing and rate limiting; no plaintext secrets. Use secure account recovery and avoid account enumeration.
- Least-privilege product roles, scoped tokens, input validation, audit logs without raw biometrics or secrets. Limit camera lifetime and avoid recording unrelated people.
- Production financial/identity use would require independent security, privacy, regulatory and biometric validation; MVP is a controlled demonstration.
- For unavailable models or camera access, simulation must be clearly marked and separated from real recognition mode. Never fabricate a match or mark a failed check as passed.

## 12. Unified BioOne Admin Console (new scope)

One central admin console at `/admin`, not separate B1Pay and B1Attend platform-admin applications. Distinguish platform staff from customer account dashboards and merchant/organization self-service. Implement a minimal functional Admin Console in Phase 1; separate business dashboards can follow later. The following pages and roles were proposed in the Architecture Selection discussion; the exact permission matrix and operational actions are implementation defaults to validate with the team.

| Admin section | MVP responsibility |
| --- | --- |
| Overview | Real aggregate account, service, payment and authentication counts; system status; no invented metrics |
| Users | Search accounts, inspect status and service memberships; controlled suspension/revocation and support workflows |
| Organizations | Manage merchant/organization records and authorized staff associations |
| B1Pay | Inspect demo transactions, wallets, merchants, terminals, payment status and failures; no arbitrary balance edits |
| B1Attend | Manage registered applications, organization ownership, approved redirect URIs, scopes and authentication events |
| Biometrics | Enrollment status, modality, model version, quality metadata and consent state; controlled re-enrollment/revocation; never raw samples or vectors |
| AI Engine | Model versions, health, measured latency and evaluation metrics; restricted configuration changes |
| Security | Sessions, suspicious attempts, staff access and revocation workflows |
| Audit Logs | Filterable actor/action/target/time/outcome records for security-sensitive events and admin mutations |
| Settings | Service availability, demo configuration and security policies with authorized changes |

### RBAC and staff authentication

| Role | Proposed access boundary |
| --- | --- |
| USER | Own account and enabled customer products only; no Admin Console |
| MERCHANT | Own merchant/terminal/payment operations only; no platform-wide admin access |
| ORG_ADMIN | Own organization's applications or merchant resources and authorized membership management; no cross-organization access |
| SUPPORT_ADMIN | Explicitly granted support views/actions, redacted data and audited changes; no unrestricted security/model/role management |
| SUPER_ADMIN | Platform configuration and privileged role administration under strict audit and step-up controls; still no raw biometric access |

- Admin entry uses the central account system with password and account-bound biometric verification plus stronger MFA/passkey for privileged staff. Do not enable real privileged operations unless required factors are implemented; simulation must be isolated and labeled. No public self-registration as admin and no self-assigned roles.
- Server-side deny-by-default RBAC and resource/tenant checks; do not rely on hidden UI navigation. Staff roles are not service memberships. Scope every merchant/org query to authorized resources.
- No admin, including SUPER_ADMIN, may browse/download raw biometric images or embeddings through the console. Never expose secrets, passwords, PINs or OTPs. Avoid unnecessary personal data in logs; restrict and redact support views.
- Audit role changes, suspensions, consent/revocation, security configuration, model changes and sensitive access. Require fresh verification for privileged changes. Use reversible/safe actions where possible, confirmations for destructive actions and auditable ledger adjustments rather than direct balance edits.
- Add role assignments, organizations, organization memberships and audit-event records to the existing logical schema/migrations as needed. Keep the user-facing B1Attend authentication history distinct from platform security audit logs.
- Acceptance tests: unauthenticated and ordinary USER requests to admin routes/APIs rejected; merchant and organization isolation; support role cannot grant itself privileges; no raw biometric fields returned; privileged actions require appropriate verification and produce audit records.

## 13. Suggested repository organization

Latest decision: **one BioOne project, route-based modular architecture now; split later only if practically necessary.** Preserve the existing framework and folder conventions. The following is a conceptual layout, not a mandatory filesystem migration:

```text
BioOne/
  AGENTS.md
  src/                       # one web project (adapt to existing framework)
    routes/                  # /, /account, /pay, /id, /pos, /demo-portal, /admin
    features/
      auth/                  # credentials, OTP, 1:1 challenge, SSO, registration
      account/               # profile, memberships, biometrics, consent
      b1pay/                 # wallet, ledger, POS, merchant features
      b1attend/                  # external authorization, apps, history
      admin/                 # unified console and staff access
    shared/                  # UI, types, API clients, i18n
  backend/                   # existing server or modular API; auth/pay/id/admin
  biometric-ai/              # shared Python model/inference code if needed
  database/                  # migrations, schemas, synthetic seed data
  research/                  # datasets manifests, training, evaluation
  docs/
```

Use route/layout groups for independent product experiences and backend modules for domain separation. Example subdomains in section 3 are future deployment options, not current requirements. No mandatory monorepo of separate apps or microservice migration. Keep a separate external-demo client boundary for authorization testing even when hosted in the same repository.

Suggested frontend: React + TypeScript (existing framework preferred), Motion for UI animation, Three.js/React Three Fiber for justified 3D, browser `getUserMedia` for camera. Python for AI; existing backend stack or FastAPI. WebSocket only if needed for real-time progress. Local audio assets for POS speech. Keep initial deployment simple; no mandatory microservice split.

## 14. Implementation priorities

1. Audit current code and align main website: two active product cards, future cards, navigation and product routes.
2. Implement central account, selective dynamic registration, contact OTP, password then 1:1 biometric challenge, membership/consent, origin-aware login and protected independent dashboards. Test activation and SSO.
   - Phase 1 also includes the unified Admin Console shell, staff RBAC, audit logs and essential operational views; business self-service dashboards later.
3. Implement demo wallet/merchant POS transaction flow and secure ledger, then POS state machine, animation, voice and camera integration.
4. Implement/reuse shared palmprint and face pipeline, service-scoped matching, enrollment and rejection/liveness behavior. Iterate with measured research results.
5. Implement the B1Attend classroom attendance demo with class sessions, student check-in and an instructor roster.
6. End-to-end integration, usability, privacy/security tests, benchmark, documentation and polished Capstone presentation.

AI research can run in parallel with website/backend development. Prioritize complete working vertical slices over excessive features.

## 15. Acceptance criteria / Capstone demo

- Main site clearly presents the four products (B1Pay and B1Attend as core, B1Pass and B1Care as demos); any future card is Coming Soon.
- Registration from each origin preselects correctly; Pay-only, ID-only and both create exactly one core account and only authorized profiles. Shared fields/capture are not duplicated unnecessarily.
- Correct password alone never grants a full session; wrong password, wrong biometric, failed liveness, cancelled or expired challenge cannot access protected routes. Successful account-bound verification creates a session; login never performs global 1:N search.
- Admin Console is unified, route-protected and scoped by staff roles; audit and privacy tests in section 12 pass.
- Main Login leads to all active service cards; B1Pay Login leads only to Pay dashboard; B1Attend Login leads only to ID dashboard. Active sessions support SSO; inactive services require activation.
- B1Pay POS automatically routes deliberate palm/face presentation, rejects unknown or insufficient-quality samples, and restricts matches to eligible payment users. Demonstrate one authorized demo payment with updated wallet and transaction history, animation and Mongolian audio; duplicate request does not double debit.
- B1Attend demonstrates opening a fictional class session, one check-in per student, manual attendance and an instructor reviewing the roster for their own class.
- Demonstrate permission revocation, service isolation, and failed/spoof attempts honestly. Measure real recognition performance with stated limitations.
- Verify account recovery, session expiry, access control, camera denial, payment cancellation and error states. Ensure demo mode is clearly distinguishable from actual recognition.

## 16. Final scope boundaries

Do not revert to separate frontend projects, biometric-only initial account login or a password-only authenticated session. The latest route-based architecture and credential-plus-biometric verification supersede earlier alternatives.

Do not return to the older proposals of completely separate accounts or automatically enrolling everybody in all products. Do not turn B1Attend into a duplicate of B1Pay, or prioritize future services over the two core products. Do not claim real banking, government ID, NIR/palm-vein sensing or production-grade biometric assurance.

The product direction above is agreed. Exact product-specific fields, admin permission granularity, high-value payment threshold, domains, technology choices, biometric thresholds and security provider remain implementation decisions to validate against the existing repository and team requirements.
