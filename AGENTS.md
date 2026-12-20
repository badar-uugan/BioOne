# BioOne — Agent Instructions & Final Product Specification

> Revision 2 — 2026-11-30. Updated with the Architecture Selection discussion and supplied registration/login screenshots.
> Status: agreed product direction for the Capstone MVP. This document supersedes conflicting earlier BioOne concepts. It is a specification, not a claim that these features already exist.
> Implemented so far: see "B1Attend — implemented state" (section 8) and "Main site chrome" (section 8) for 2026-12-12.
> Latest B1Attend scope decision: student classroom attendance is the Capstone use case. Treat earlier external sign-in, connected-app management and OAuth demo requirements in this document as deferred concepts. B1Pass (tickets and memberships, yellow) became a live demo on 2026-12-13; B1Care (clinic check-in and records, red) became a live demo on 2026-12-13, so no future card remains; the old B1Health, B1Access and B1Time cards were dropped on 2026-12-12. Product accent colours: B1Pay blue, B1Attend green, B1Pass yellow, B1Care red.

## 1. Instructions for Codex

- Inspect the existing repository, README, package manifests, routes, database migrations, AI code and current UI before changing anything.
- Reuse working code and existing visual assets. Do not blindly recreate the project or overwrite unrelated work.
- Follow this document when earlier requirements conflict. Report the current implementation versus the target, then implement incrementally.
- Keep the existing framework if suitable; proposed technologies and example routes below are defaults, not mandatory rewrites.
- Do not delete existing experimental services or user data without approval. Hide unfinished features from the active product experience.
- Never commit secrets, real biometric samples, credentials or personal data. Use synthetic demo records where possible.
- Run available tests, lint and build after changes; clearly distinguish implemented, simulated and pending features. Do not fake AI accuracy, payment settlement or security checks.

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

Primary products — only these two receive full implementation and prominent solution cards:

| Product | Purpose |
| --- | --- |
| B1Pay | Biometric payment, demo wallet and POS terminal |
| B1Attend | Student classroom attendance with biometric check-in and an instructor roster |

Other concepts (e.g. B1Health, B1Transit, B1Retail, attendance, physical access) remain future possibilities, not active MVP products. Existing names may be retained if already present. Show them in a visually distinct **Coming Soon** section; no working registration, dashboard, or misleading claims. Do not invent additional active products.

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
- Two large, distinctive, interactive product cards: B1Pay and B1Attend. Clicking each opens its dedicated product website.
- Future solutions have smaller, visually muted, differently styled cards with Coming Soon status; no active onboarding links.
- Main navigation includes Login and Register, with authenticated account access replacing these when signed in.
- Keep product-specific design identities consistent with BioOne branding; suggested blue for B1Pay, teal for B1Attend. Colors are flexible design defaults.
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

### B1Pay — implemented state (2026-12-06, supersedes the generic POS/dashboard notes above where they differ)

Everything below is implemented and covered by `backend/tests/test_payments.py`. Money is fictional demo money; there is no bank, card or real settlement, and no liveness/presentation-attack detection is claimed.

- **Demo POS flow** (`/b1pay/demo-pos`, old `/demo-pos` redirects; changed 2026-12-20): choose merchant → amount → ONE biometric, palm 1:N or face 1:N (one camera, `AutoCapture` picks whichever is shown) → PIN by amount → pay → receipt. A palm match pays on its own; a face match shows the name and waits for a "Pay" tap (owner's decision: a face in view must never debit by itself). After a match the session is `verified` and a second scan is refused (409). Ledger `authentication_method` is `palm`, `face`, `palm_pin` or `face_pin`. The merchant and amount are locked while a checkout is open.
- **PIN rule (single source: `backend/app/config.py`)**: `pin_threshold = 100_000` ₮ and `max_pin_attempts = 3`. The backend decides `pin_required` and returns it with the session; the browser only displays it. Below the threshold: palm or face, no PIN. At or above: palm or face + a **4-digit PIN** (Argon2id hash in `b1pay.payment_security`). Three wrong PINs cancel the transaction and lock further attempts for `pin_lock_seconds` (300). The lock and the guess counter belong to the customer, so starting a new session does not reset them.
- **Anti-splitting**: if the customer's recent no-PIN payments within `pin_cumulative_window_seconds` (3600) plus the new amount reach the threshold, a PIN is required too. Consequence: about a dozen small payments within an hour can trigger a PIN prompt. A payment made with the PIN starts the count again. Set `PIN_CUMULATIVE_WINDOW_SECONDS=0` to switch the rule off. A payment made with the PIN starts the count again. Set `PIN_CUMULATIVE_WINDOW_SECONDS=0` to switch the rule off.
- **Biometric payment pause**: the customer can switch biometric payment off (password required); it blocks checkout at the palm step and again at confirm.
- **Merchants** (`b1pay.merchants`, demo only: no real integration with any business, even where a name is a real brand): CU, GS25, Tom N Toms, Ресторан, Их дэлгүүр, Бусад (a plain one-tap merchant, no typed name; it appears as "Бусад" in the history). The merchant name and category are copied onto the session and transaction. The selected merchant id is kept in `localStorage` (`bioone.b1pay.pos.merchant.v1`). No merchant login or dashboard. The terminal history is filtered by the selected merchant.
- **Customer dashboard** (outside the site shell, own sidebar / mobile bottom nav, uses the unified BioOne account): `/b1pay/dashboard`, `/b1pay/transactions`, `/b1pay/transactions/:id`, `/b1pay/finance` (computed from the ledger in Asia/Ulaanbaatar), `/b1pay/biometrics` (re-enroll palm/face after password re-auth), `/b1pay/top-up`, `/b1pay/settings` (profile, password change, language, theme, sign out). Private routes require a session; a user without a B1Pay membership sees an activation notice. APIs: `GET /api/wallet`, `/api/wallet/transactions[/{id}]`, `/finance`, `/security`, `POST /topup`, `/pin`, `/biometric-payment`, `GET /api/payments/config`, `POST /api/auth/password`. A user only ever reads their own rows; other users' transaction ids return 404.
- **Database**: Alembic `0008_pay_merchants_security_ledger` adds `b1pay.merchants` and `b1pay.payment_security`, extends `wallets`, `payment_sessions` and `transactions` (merchant snapshot, verification flags, status), keeps the old `wallets.pin_hash` column unused, and enables RLS on the new tables. **It has been applied to the local Postgres only; applying it to the hosted (Supabase) database needs the owner's explicit go-ahead.**
- **Future structure**: B1Pay Personal (the dashboard) and Demo POS exist; B1Pay Business is not implemented.
- **Round trips (2026-12-20)**: the POS writes each step with one statement where it can (data-modifying CTEs in `pay.py`), and `runtime_settings` caches `core.app_settings` for 10 s (cleared on admin change). One payment went from 60 to about 22 database round trips (counted with a SQLAlchemy event listener on local Postgres); the hosted time was not measured.
- **Running tests**: `app/config.py` reads `backend/.env`, which points at hosted Supabase. Always run tests with `DATABASE_URL=postgresql+psycopg://bioone:bioone_dev@localhost:5544/bioone` and start the local cluster first (`LC_ALL=en_US.UTF-8 /opt/homebrew/opt/postgresql@16/bin/pg_ctl -D backend/pgdata -o "-p 5544 -k /tmp" start`). Full suite: 119 passed locally on 2026-12-20.
- **Known gaps**: voice MP3s for `pin_locked` / `biometric_disabled` are not generated yet (browser speech fallback is used); `b1pay.css` still contains superseded POS rules; the in-memory rate limiter is per process.

## 8. B1Attend — product requirements

B1Attend's MVP is **student classroom attendance**. An instructor opens check-in for a class session. A student checks in once for that session using a consented, account-bound palm or face check, with manual attendance available. Instructors review only the classes they are authorized to manage. Use fictional courses and synthetic rosters for the Capstone demo until real enrollment and integrations are scoped.

### B1Attend — implemented state (2026-12-12, supersedes the generic dashboard notes below where they differ)

Frontend only; money-free, fictional classes. Nothing here changes the backend or database.

- **Student dashboard** (`/b1attend/dashboard`, outside the site shell, same shell as the B1Pay wallet: glass top bar with Glisse `TabBar`, floating bottom tab bar on phones, animated Aurora background). Files: `frontend/src/features/b1attend/dash/` (`AttendShell`, `Home`, `Classes`, `Schedule`, `Attendance`, `Settings`, `StudentCard`, `data.ts`, `ui.tsx`, `attend.css`). It reuses `b1pay/wallet/wallet.css` (`.pw-*`) and only swaps the palette (`.pw.ba`). The old `Dashboard.tsx` and `Student.tsx` were removed.
- **Routes**: `/b1attend/dashboard` (Нүүр), `/classes`, `/classes/:courseId` (16-week table per lecture / lab / seminar), `/schedule`, `/attendance`, `/settings`. The old `/b1attend/course/:id` redirects to `/b1attend/dashboard/classes/:id`. Teachers are sent to `/b1attend/demo-teacher`. Signed-out users go to `/login?from=b1attend`.
- **Palette**: B1Attend green. Primary `#10B981`, deep emerald `#047857`, mint `#A7F3D0`, light surface `#F0F6F2`, dark surface `#142820`, dark background `#0A1712`. The Aurora uses emerald + mint (`#10b981`, `#82cfad`, `#bcebd9`): no yellow-green. Status colours: present green, late amber, absent red, excused blue. Light and dark come from `useB1attendTheme` (localStorage `bioone.b1attend.theme`, default light).
- **Numbers are real, never invented.** Everything on the dashboard is computed in `useAttendData` from `GET /api/b1attend/me` (roster, sessions, own records). A class counts only when it is closed, has already started, and the student has a record for it or was on the roster while it ran. A future class, or one that ran before the student joined, is never counted as missed. Plain numbers (`3`, not `03`). The weekly bar chart shows a bar only on days a class was held.
- **Still static (frontend `data/mock.ts`)**: the class catalogue (title, code, days, start time, room, teacher), the term start (2026-09-07, 16 weeks), a 90-minute class length (placeholder) and the class kind. A room named "Lab …" counts as a lab, everything else as a lecture; a seminar is not recognised yet. Excuse requests are kept in the browser only. Real times, kinds and durations need a course table in the backend.
- **Schedule**: desktop week time grid (Mon–Fri, plus Sat/Sun when used), phone day strip with that day's classes, previous / next week. Colour is by kind, not by class: lecture green, lab / seminar amber.
- **Student card** (`StudentCard`): the same ReactBits `ReflectiveCard` the B1Pay wallet uses (camera stays off, no `webcam` prop), green tint, with name, university, masked student number (last 4 hidden). Labelled as a demo concept, not an official document. The fingerprint tile is green on B1Attend and blue on B1Pay (`wallet.css`).
- **Copy**: the tab and page are "Ирц" (not "Цаг бүртгэл"); names are shown as written, not upper-cased; first quick action is "Оюутны үнэмлэх" (opens Settings).

### B1Attend teacher demo and check-in (2026-12-12, later the same day)

Frontend only; no backend or database change.

- **Teacher demo** (`/b1attend/demo-teacher`, `TeacherDemo.tsx`): sits inside the main site shell (its CardNav bar stays), with its own quiet header: a plain `BackLink` ("← B1Attend", goes to the page the visitor came from, else `/b1attend`) and "End demo". No second navbar, no Aurora, no theme toggle. The picker is a searchable list of teacher cards; the class view reuses the teacher components, restyled under `.ba-teacher` in `dash/attend.css` (the same `.pw.ba` palette: rounded panels, status colours, one card style). "Close check-in" is also in the status bar next to the live count.
- **Single sign-on side effect fixed**: a teacher demo hides the student's own session. Opening `/b1attend/dashboard` now ends the demo (`endTeacherDemo` in `data/auth.ts`) and restores the account, so the hub no longer bounces back to the teacher page.
- **Check-in camera** (`checkin/Terminal.tsx`, `features/account/AutoCapture.tsx`): one camera, no Palm / Face switch. MediaPipe looks for an open palm first, else one face; a switch needs 6 frames in a row; two faces are never guessed between. The detected modality is sent to the server, which still searches only the class roster. The camera and both detectors stay ready for 6 s between students (`IDLE_MS`), so the next student does not wait; the result screen shows 1.8 s. Frames are not stored.
- **Scan animations are shared with B1Pay** (`b1pay/pos/ScanVerify.tsx`, `SearchTree.tsx`): palm while searching = a palm hopping through a gallery grid (1:N picture; which cell lights up means nothing and no customer data is shown), face = the tick ring with a radar sweep. The captured image is no longer shown anywhere (`shotUrl.ts` was deleted). Colours are blue on B1Pay and recoloured to emerald inside `.ba-teacher`.
- **B1Pay POS**: the "Customer" card (name and Palm / Face pills) was removed from the terminal; the step bar already shows palm and face progress.
- **Absence rule**: a class counts as held only when attendance was opened and closed and at least one student has a record (`wasHeld` in `data/store.ts`). A date added with "Record this date", or an opened session closed with nobody recorded, marks nobody absent: students stay "Waiting", and it is left out of the absent count, the attendance rate and the 16-week table totals. A teacher marking one student keeps the day as held. Historic rates can change because of this.
- **Known gaps**: the camera, palm and face states and the result card were not checked in a browser with a real camera (the preview pane blocks it); the term matrix and class-level reports were only checked with the three demo students.
- **B1Pay note**: the PIN prompt on a 10,000 ₮ payment is the anti-splitting rule (recent PIN-less payments within an hour plus the new amount reach 100,000 ₮), not a bug. A 1:N palm payment takes several seconds mainly because the hosted Supabase database is about 0.35 s away per query; the model itself takes about 1 ms. Local Postgres or fewer round trips (`pool_pre_ping`, one connection per step) would help.

- **Home on phones (2026-12-12)**: the "Coming soon" pills of B1Pass and B1Care keep an even 34 px shape (the shared link rule had squashed them), and the two buttons of the "Try it, or open an account" section stack at full width on one line (`home.css`, end of file). Desktop is unchanged.

### B1Pass — implemented state (2026-12-13, frontend + backend)

Tickets and memberships entered with palm and face. **Accent is yellow** (`#f0c04a` dark, deep amber text + `#f5c518` fills in light); a violet palette from an earlier brief was rejected by the owner. B1Pass is not a registration service yet (any BioOne account with B1Pay can buy).

- **Where**: `frontend/src/features/b1pass/` (`data/store.ts`, `dash/`, `organizer/`, `gate/`, `Landing.tsx`, `pass.css`). Same shell as the B1Attend dashboard (Glisse `TabBar`, `ProductNavbar current="b1pass"`, `wallet.css` base, `.pw.bp` palette).
- **Routes**: `/b1pass` (landing, in the site shell), `/b1pass/dashboard`, `/marketplace`, `/events/:id`, `/passes`, `/passes/:id`, `/history` (outside the shell, need any BioOne sign-in), `/b1pass/demo-organizer[/:id]` (in the shell, like the teacher demo), `/b1pass/demo-gate` (full-screen kiosk, `?event=` preselects). Login return path `/login?next=/b1pass/dashboard` (`safeNext` allows `b1pass`).
- **Data lives on the server (2026-12-13, Alembic `0011_b1pass`, backend `app/b1pass.py`, tests `backend/tests/test_pass_purchase.py`):** schema `b1pass` with `organizations`, `events`, `pass_types`, `passes`, `entries` (RLS on). The six demo venues are seed rows in the migration (M bank arena, UG Sport, Өргөө кино театр, Playtime Festival, MESA E-sports, МУИС-ийн номын сан; photos in `frontend/public/b1pass/`; real brand names used as demo partners only, no integration, events fictional, windows long so the demo does not go stale). **There are no fictional pass holders:** every pass is a real purchase and every entry a real gate decision. The browser keeps nothing (the old localStorage store is gone; `data/store.ts` only fetches and caches). **Migration 0011 is applied to local Postgres and to hosted Supabase (owner's go-ahead, 2026-12-13); pushed to `develop` the same day.**
- **API:** `GET /api/b1pass/events` (public catalogue with sold counts), `GET /api/b1pass/me/passes` (own passes and own entries), `GET /api/b1pass/organizer/{org}` (all passes and entries of a venue: signed-in accounts only, holder names masked, no emails), `POST /api/b1pass/gate/identify`, `POST /api/b1pass/gate/manual` (signed in), `GET /api/b1pass/gate/{event}/holders`, and the purchase `POST /api/wallet/pass-purchase`. Organizer access is an open demo for any signed-in BioOne account (real staff RBAC, section 12, is not built); event editing and pass cancelling were dropped from the organizer.
- **Purchase is paid from the real B1Pay wallet:** the browser sends only `event_id`, `type_id`, one face frame, an optional PIN and an `Idempotency-Key`; the server reads the price, checks the face 1:1 against the signed-in customer, applies the B1Pay PIN rule / lock / biometric pause / balance, and in one transaction locks the ticket type (the last ticket goes to one buyer), debits the wallet, writes the ledger row ("B1Pass · <event>", category `service`, method `face` / `face_pin`, `terminal_id` `b1pass-web`) and inserts the pass (`ref` = `BP-` + first 8 characters of the transaction id). The same key never charges or issues twice. B1Pass keeps no balance of its own; the dashboard chip reads `GET /api/wallet`. A demo-mode (non-API) session or a non-B1Pay member cannot buy.
- **Gate** (`gate/DemoGate.tsx`, `data/gate.ts`): setup is a photo grid of venues plus an entrance. The kiosk uses the real capture of the B1Pay POS and B1Attend terminal (`AutoCapture`, `ScanVerify`). The crop goes to `POST /api/b1pass/gate/identify`; **the server builds the candidate list itself** (holders of a non-cancelled pass for the event, max 500), runs the existing palm / face 1:N search (`service: "b1pay"`), then in one transaction checks the pass (unknown, no pass, used one-time ticket, expired, not yet valid, wrong entrance, cancelled), spends a one-time ticket and logs the entry (granted or denied, method `palm` / `face` / `manual`). Limits: one modality per scan (not palm 1:N then face 1:1), holders must also be B1Pay members with palm / face consent, the identify endpoint is open like the POS (set `TERMINAL_KEY` to require a key), real camera not checked in the preview pane. Voice lines use `public/voice/b1pass/*.mp3` (not generated yet), then a browser voice if any.
- **Home / nav**: B1Pass is a live yellow card on Home (listed in `demoProducts`, not `activeProducts`), in the Products menu and the Solutions grid.
- **Pending:** real staff RBAC for the organizer and event editing; palm 1:N then face 1:1 at the gate; B1Pay / B1Attend regression tests beyond the full local suite (90 passed on 2026-12-13); mobile and real-camera checks.

### B1Care — implemented state (2026-12-13, frontend + backend)

Demo healthcare: book a visit, check in at a kiosk with palm / face, a doctor works a live queue and writes the record, the patient reads it in the portal. **Accent is red** (`#d62839` fill and `#c81e3a` text in light, `#f4727f` dark; icon HeartPulse; status colours stay distinct: scheduled blue, in consultation teal). Everything is fictional (BioOne Medical Center, Dr. Anu Bold / Dr. Temuulen Dorj / Dr. Saruul Enkh) and nothing is a medical device or claims compliance. AI only confirms identity: no AI diagnosis, no AI prescriptions, and a biometric match never opens a record.

- **Where**: `frontend/src/features/b1care/` (`data/api.ts` fetch + `useApi` polling hook, `dash/` patient portal, `doctor/`, `clinic/DemoClinic.tsx`, `Landing.tsx`, `care.css`, generated from `b1pass/pass.css` with a red palette, scoped `.pw.bc`, classes `bc-*`). Backend `backend/app/b1care.py`, migration `0012_b1care`, tests `backend/tests/test_b1care.py` (13; full suite 103 passed on 2026-12-13).
- **Routes**: `/b1care` (landing), `/b1care/dashboard`, `/appointments`, `/book`, `/records`, `/records/:id`, `/prescriptions` (patient portal, need any BioOne sign-in, same Glisse shell as B1Pass), `/b1care/demo-doctor[/:id[/:appointmentId]]` (inside the site shell like the teacher demo: picker, queue, consultation), `/b1care/demo-clinic` (full-screen kiosk). `safeNext` allows `b1care`; B1Care is a live card on Home (in `demoProducts`, `futureProducts` is now empty) and a live tile in the solutions grid.
- **Data** (schema `b1care`, RLS on): `clinics`, `departments`, `doctors`, `doctor_schedules` (Mon-Fri 09-13 and 14-17, 30-minute slots, Ulaanbaatar time UTC+8), `visit_types`, `doctor_visit_types`, `appointments`, `patient_profiles`, `medical_records`, `prescriptions`, `record_audit`, `checkin_logs`, `access_logs`. The users table is the existing `core.users`. Two partial unique indexes make a double booking impossible in the database (one doctor + time, one patient + time among live appointments). Booking horizon 14 days. Statuses: scheduled, checked_in, waiting, in_consultation, completed, cancelled, no_show (check-in sets `checked_in`; the doctor queue treats `checked_in` and `waiting` alike). **Migration 0012 is applied to local Postgres and to hosted Supabase (owner's go-ahead, 2026-12-13); pushed to `develop` the same day.**
- **Kiosk flow** (`POST /api/b1care/kiosk/identify` then `/kiosk/checkin`): the server builds the search list itself = patients with an appointment today at that clinic who ticked "agree to kiosk check-in" in their health profile; the existing palm / face 1:N search runs over them (`service: "b1pay"`, so the patient must also be a B1Pay member with palm / face consent, a known limitation: B1Care has no service membership of its own). A palm match returns a 120-second signed token and the kiosk then verifies the same person's face 1:1; a face match is itself the verification and asks "Is this you?". Check-in validates identity, appointment today, clinic, not cancelled, not already checked in, picks among several appointments, assigns the queue number and writes `checkin_logs` (palm / face / manual, no images). The kiosk shows a masked name, time, doctor, room and queue number only. Reception fallback (`/kiosk/{clinic}/today`, `/kiosk/manual`) needs a signed-in account and is logged as `manual`. Idle returns after 7 s and clears the patient. Voice lines are in Mongolian (`clinic/voice.ts`); the MP3s in `public/voice/b1care/` are not generated yet, so a browser voice is used if there is one.
- **Access rules**: a patient reads only their own appointments, records and prescriptions (another person's record id returns 404); a doctor (demo role: any signed-in account may open a demo doctor's dashboard, labelled as demo, it grants nothing else) sees only patients who booked with that doctor, history only from that clinic and only for a live appointment; every read or write of a record is in `access_logs`, record creation is in `record_audit`. Realtime is polling (3 s doctor queue, 5 s patient pages). No real staff RBAC or clinic-operator role exists yet (section 12).
- **Still static in the frontend**: the clinic name constant in the kiosk header (`CLINIC_NAME`, not read from `b1care.clinics`). Doctors, slots, appointments, queue, records and check-ins all come from the API.
- **Known gaps / not done**: B1Pay payment for visits (visit types have a `price` column, all 0; `appointments.payment_ref` unused); real doctor / clinic-operator accounts and RBAC; the camera, palm and face states were not checked with a real camera (the preview pane blocks it), the palm 1:N path is only tested with a stubbed palm search (no palm dataset locally); the phone and English variants of the kiosk and doctor pages were checked only by eye on the dashboard; record edits after completion are not built (audit table supports `update`).

### Shared UI conventions for B1Pass, B1Attend and B1Care (2026-12-13)

- **Active tab** in the phone bottom bar and the desktop `TabBar`: only the icon and label take the product colour (`--lg-tab-selected: var(--accent)` under `.pw.bp|ba|bc`); the pill stays Glisse's grey. Do not add a tinted or outlined pill. B1Care has four tabs, so its bar width is overridden to a quarter each.
- **Loading** is a skeleton, never a spinner or "Loading…" text: B1Pass `PageSkeleton` / `Skeleton` (`b1pass/ui.tsx`, pages gate on `state.ready` so an empty state never flashes), B1Care `Working` (now a skeleton). Spinners stay only for an action in progress (paying).
- **Link-buttons** (`.bp-btn`, `.bc-btn` on `<a>`) set their colour explicitly because wallet.css has `.pw a { color: inherit }`.
- **Search tree and scan colours** follow the product: kiosk / gate scoped `.bp-gate`, `.bc-gate`, `.ba-teacher` recolour `.sv`, `.cap` and `.st-*` (yellow, red, green).
- **Landing back link**: `/b1pass` and `/b1care` start with "← Бүх шийдлүүд" (`BackLink`, fixed, to `/#solutions`).

### Main site chrome (2026-12-11 to 2026-12-12)

- **Navbar, main site** (2026-12-13, supersedes the older pill-bar description; `app/Shell.tsx`, `components/CardNav.jsx` + `CardNav.d.ts`, `index.css` end): one React Bits CardNav on every width, `openOn="hover"`. Desktop (≥981px): menu button left, BioOne logo centre, "Нэвтрэх" + "Бүртгүүлэх" right; the open panel is three equal cards, each one column of four rows with an icon (product tones pay `#7b92ff`, attend `#34c38f`, pass `#f0c04a`, care `#f4727f`): Танилцах (Нүүр, Шийдлүүд, Хэрхэн ажилладаг вэ?, Дараагийн үеийн технологи → `/#next-technology`, id added in `ResearchCards.tsx`), Шийдлүүд (the four products), Live Demo (Demo POS, Багшийн, Зохион байгуулагчийн, Эмчийн demo); the language toggle (MN / EN) is the panel footer. Phone: logo left, buttons and menu button right; "Танилцах" is one collapsed dropdown, each solution is an accordion row that opens to "Танилцах ↗" and "▶ Demo" side by side (`PhoneExplore`, `PhoneSolutions` in `Shell.tsx`), the footer holds the language row and, signed out, a "Нэвтрэх | Бүртгүүлэх" row (`menuActions`); the page behind does not scroll while it is open. Signed in, the `utility` slot holds `NavActions` (below). **Experiment, owner's note (2026-12-13): the phone dock is on trial. If it proves awkward to use, go back to the earlier placement, the Hub and profile buttons in the top bar on the right (home: `utility` slot of `CardNav` for signed-in users; product pages: `NavActions` beside the BioOne pill, language toggle included; last commit with that layout is `d92b121`). Revert means deleting `.nav-dock` (`Shell.tsx`, `index.css`) and the phone media rules in `product-navbar.css`, and restoring the BioOne pill, the 72px wrapper and `showLanguage` on product pages.** On phones (≤700px) the account buttons leave the bar and stack as a vertical dock centred on the screen's height, 4px from the right edge (thumb reach): on the home page via `.nav-dock` in `Shell.tsx` / `index.css`, on the product pages via a media rule on `.product-nav .product-nav-group` in `product-navbar.css`. The language toggle is not on the product pages any more (`ProductNavbar` passes `showLanguage={false}`): the language is changed from the home page navbar only. On product pages the BioOne pill is hidden on phones (the bar wrapper shrinks to 16px) and the Solutions sheet carries a "BioOne нүүр хуудас" button (`.product-sheet-home`, phone only) that goes to `/`. `CardNav.jsx` got four small additions: item `node` and `hideHead`, props `menuActions` and `forceNarrow` (typed in `CardNav.d.ts`). The earlier custom `SiteNav` was removed. Not checked in a browser: the signed-out bar and the phone "Нэвтрэх | Бүртгүүлэх" row (the preview was signed in), hover opening on a real pointer.
- **`NavActions`** (`shared/NavActions.tsx`, styles in `shared/product-navbar.css`): one Glisse `Glass` container holding three equal 36×36 round buttons, built only with Glisse (`Glass`, `Button`, `Menu`), no Astryx. (1) Language toggle (EN / МН, `useLanguage`). (2) Solutions menu with a grid icon, titled "BioOne Solutions": B1Pay and B1Attend (✓ on the current one, "Идэвхжээгүй" when the account is not a member), a separator, and B1Care and B1Pass disabled with "Удахгүй". (3) Profile menu with the user's initials: "Профайл ба тохиргоо" (`/b1pay/settings` on B1Pay, otherwise `/profile`) and "Гарах" (sign out, back to `/`). The two menus appear only when someone is signed in; otherwise Register shows. Menus open below their button with Glisse's own morph animation (`.lg-menu-card` top `calc(100% + 14px)`; the trigger stays visible while open via `opacity: 1 !important`). Do not replace them with hand-made dropdowns.
- **Product navbar** (`shared/ProductNavbar.tsx`, used by `WalletShell` for B1Pay and by the B1Attend dashboard): a fixed bar (max 1080px, 72px wrapper) with a `Glass` BioOne pill on the left and `NavActions current="b1pay"|"b1attend"` on the right. The pill and the button group are both 44px tall (pill padding `0 16px`, wordmark 1rem, weight 500; kept narrow on purpose). `tone` follows the page theme via `color-scheme`. `HeaderMenus.tsx` / `header-menus.css` were deleted.
- **Single sign-on** (`shared/session.ts`, `features/b1pay/data/accounts.ts`, `features/b1attend/data/auth.ts`): B1Pay and B1Attend share one session store hydrated from `GET /api/auth/me` (httpOnly `core.sessions` cookie); signing in once opens every service the account is a member of, and signing out clears both. `/b1pay/login` and `/b1attend/login` redirect to the unified `/login` with the origin kept. Teacher demo sessions stay separate and never enter the shared store. Backend unchanged. Known gaps: a B1Pay-only account opening `/b1attend/dashboard` still sees the student dashboard (no activation page yet), and later service activation (section 4) is not implemented.
- **Home** (`features/bioone/Home.tsx`): Solutions shows B1Pay and B1Attend as active cards and two future cards, B1Pass ("Coming soon") and B1Care ("Very soon", slightly different treatment). Product accents: B1Pay blue, B1Attend green, B1Pass yellow, B1Care red.
- **Login** (`/login`, `features/account/Login.tsx`, `login.css`): two columns on desktop (form left, dark panel "One account, two products" right, with the product the user came from highlighted via `?from=`), one column on phones. It is still password-only: the mandatory 1:1 biometric step from section 5 is not on this page yet, and no simulated verification was added. The tab title is "Нэвтрэх | BioOne".

### Register and B1Care profile fields (2026-12-13)

- **Register** (`features/account/Register.tsx`, `register.css`): four solutions (B1Pay, B1Attend, B1Pass, B1Care) as compact 2×2 tiles (icon, name, one line); B1Pay shows "Автоматаар нэмэгдсэн" when B1Pass or B1Care require it. The step buttons are a sticky bottom bar (`.registration-card` uses `overflow: clip`, because `overflow: hidden` breaks `position: sticky`); on phones Continue fills the width; the "already have an account" line sits above the bar.
- **Details step**: a B1Pass section (info only: passes collect in the B1Pass wallet, tickets are paid from the B1Pay wallet; B1Pass has no balance of its own) and a B1Care section (date of birth with the new `shared/DatePick.tsx` calendar built on React Aria and `@internationalized/date`, optional sex and blood type, a note that the rest is filled in later).
- **Backend**: `POST /api/auth/register` accepts optional `b1care_birth_date` (1900-01-01 to today, else 422), `b1care_sex` (male / female / unspecified) and `b1care_blood_type`; a `b1care.patient_profiles` row is written only when something is given, and kiosk consent is never implied. Alembic `0013_b1care_sex` adds `patient_profiles.sex`. Tests: `backend/tests/test_register_birth.py`. **Migration 0013 is applied to local Postgres and to hosted Supabase (owner's go-ahead, 2026-12-13).**
- **Login panel** lists all four solutions. B1Pay wash gradient, chip and height fixes, dark-mode surface stops and a Safari focus fix (`product-navbar.css`) went in the same round.

### Profile, solutions and biometrics (2026-12-13)

- **Memberships**: `core.services` now holds `b1pay`, `b1attend`, `b1pass`, `b1care` (Alembic `0014_pass_care_services`; **applied to local Postgres and to hosted Supabase (owner's go-ahead, 2026-12-13)**, as was `0013`). B1Pass and B1Care add no biometric consent of their own: palm and face search for both still runs on the B1Pay consent, so both need an active B1Pay membership (API answer `b1pay_required`).
- **Register** sends `extras: ["b1pass","b1care"]` (needs `b1pay`, else 422) and the B1Care starting profile; the extras become `core.user_services` rows. The B1Attend part of the form already asks for university, student ID (checked per university in `universities.ts`) and program; the backend refuses B1Attend without it (`student_profile_required`).
- **Hub** (`NavActions`) lists only the solutions the account has, plus an "Add a solution" link to `/profile#services`. The sheet no longer shows locked or "coming soon" tiles.
- **Profile** (`/profile`, `features/account/Profile.tsx`, `/api/auth/profile`): personal details (existing), "Your solutions" (the four, with Active or Add; adding opens a short form with only what that solution still needs, its own consent for B1Pay and B1Attend, and the password again; `POST /api/auth/services`, errors `bad_credentials`, `already_active`, `b1pay_required`, `palm_consent_required`, `pin_required`, `student_profile_required`, `account_unavailable`), and "Palm and face" (status and a Change/Register link to `/register?enroll=b1attend&only=palm|face`).
- **Once a day**: each modality may be replaced once per 24 hours (`ensure_change_allowed` in `api.py`, called from `store_palm_template` and `store_face_template`; HTTP 429 `biometric_change_limit`). The first hour after the account is made is free so a failed registration can be repeated; admin enrollment is not limited. `/api/auth/me` and `/api/auth/profile` return `biometric_next_change` per modality, and the profile and the enroll page show when it is allowed again.
- **Account centre (later the same day)**: `/profile` is redesigned (identity header with photo and solution chips, personal details card, solutions, a short palm/face summary) and shares tabs (`AccountTabs`) with the new **`/profile/biometrics`** (`ProfileBiometrics.tsx`, `account.css`): palm and face cards (status, last updated, Update/Register behind the password re-entry, `PalmCapture` / `FaceCapture`, the once-a-day limit shown). Palm and face are no longer changed inside B1Pay: `/b1pay/biometrics` keeps only the PIN, payment rules and pause switch, with a link to `/profile/biometrics` (`EnrollFlow.tsx` was deleted). The profile menu in `NavActions` now has only "Manage account", "Biometrics and security" and "Sign out". API: `biometric_updated_at` per modality next to `biometric_next_change` in `/api/auth/me` and `/api/auth/profile`. Checked in a browser with a local test account (profile, biometrics page, menu); the capture flow itself needs a real camera and was not run.
- **Dark account pages**: `/profile` and `/profile/biometrics` sit on the home page's dark `GradientASCII` (`AccountBackdrop`) with glass cards; one neutral ramp and one blue accent (`#3b6df0`), service colours only on the small icon. `DatePick` has a `dark` / `accent` prop for it (`date-picker.css`, `.dp-dark`).
- **Data loading (2026-12-13)**: the hosted database is ~0.35 s away per query, so the app now avoids round trips. Frontend: `shared/query.ts` is one stale-while-revalidate cache for API reads (`useQuery`, `fetchQuery`, `setQueryData`, emptied when the signed-in account changes); used by the account profile (`features/account/profileData.ts`, shared by `/profile`, `/profile/biometrics` and B1Pay settings), the B1Pay wallet / finance / transaction detail and every B1Care `useApi` read, so a route visited a moment ago shows at once and refreshes behind. B1Pass and B1Attend already keep one shared store. Backend: no `pool_pre_ping` (pool_recycle 180 and TCP keepalives instead, `db.py`), `session_user_id` trusts a session for 10 s (`security.SESSION_CHECK_TTL`; `forget_sessions()` runs on logout, password change / reset and suspension), and `account_summary` is one SQL statement instead of about ten. Not measured against the hosted database yet; the load-time gain is expected, not timed.
- **Account frame**: `/profile` and `/profile/biometrics` are children of `AccountLayout` (one `GradientASCII` backdrop and the tabs stay mounted; the Shell page-fade key treats `/profile*` as one page, so switching tabs does not replay the fade or restart the animation). The hub's profile button and the profile menu show the saved profile photo (`Account.avatar`) instead of initials.
- **Tests**: `backend/tests/test_services.py` (7); full suite 113 passed on 2026-12-13 against local Postgres. Not done: disabling a solution and revoking its consent, B1Pay activation on a hosted database, checking the profile on a phone.

### Backgrounds, product landings, register and login (2026-12-13, frontend only)

- **One background everywhere outside the dashboards**: the home page's `GradientASCII` (`shared/SiteBackdrop.tsx`, styles `shared/site-backdrop.css`). It is used on `/profile*`, `/login`, `/register` and the four product landing pages. It is absolutely positioned, one viewport tall, scrolls with the page and fades into `#060c19` at the bottom (not `fixed`). The `.container` of a page is capped at about 1324 px, so the ground uses `max-width: none; width: 100%` on `.registration.with-ascii` and a full-width wrapper elsewhere; otherwise it shows only in a centred column when zoomed out. **The four dashboards keep the Aurora background and must not get the ASCII.**
- **Per-product colours**: `SiteBackdrop` / `PageBackdrop` take `product` (`pay` blue, `attend` green, `pass` yellow, `care` red) and swap the four gradient stops. Landings pass it; profile, login, register and home stay blue.
- **Product landings** (B1Pay, B1Attend via `shared/ProductLanding.tsx`, B1Pass and B1Care via the new `shared/MinimalLanding.tsx` + `minimal-landing.css`): one layout, intro on the left (Glisse `Glass` back pill, product name, h1, description, Register) and one glass panel on the right (58 % opaque, blurred, per-product tone). B1Pass and B1Care lost their long multi-section pages (steps, use cases, security list, CTA band, sample card); the key points moved into the panel's four benefits, the demo links and the foot line. `bp-land` / `bc-land` rules in `pass.css` / `care.css` are now unused and can be deleted.
- **Login and register**: dark glass cards (`rgb(10 18 36 / 72%)`, blur) in `register.css` (end of file, `.with-ascii …`) and `login.css` (`.login-page.with-ascii …`; login.css needs the higher specificity because its white-card rule loads later). The register form sections keep each service's accent (B1Pay blue, B1Attend green, B1Pass yellow, B1Care red); the B1Care date picker is `<DatePick dark accent=…>`. The "Added automatically" pill was removed from the B1Pay tile (the tile stays ticked and locked when B1Pass or B1Care need it); the Continue button sits on the right. The login aside rows show the product dot on the name line and "B1" in the product colour.
- **Profile**: the identity header's avatar is a Glisse `Menu` trigger (choose a photo, take a photo in a Glisse `Modal`, remove) in `AvatarPicker.tsx`; no service chips in the header; "Personal details" starts collapsed on every width. Photos are cropped to a 160 px JPEG (`avatarImage.ts`). `.product-nav-photo` (round hub avatar) lives in `product-navbar.css`.
- **B1Pass skeleton** now uses the shared `pw-skel` shimmer like the other dashboards.
- **Not checked**: a real camera for the avatar capture; phone widths of the new landings, login and register; the register steps after "details" in the dark theme; `mongolian.ts` still holds some unused keys ("Added automatically", "Upload a photo", "Add photo", "Edit photo").
- **Release note**: no migration in this round (0013 and 0014 were already applied to hosted Supabase). Backend tests: 113 passed on local Postgres with `PYTHONPATH=../ai-engine` (the editable `bioone-ai` install is missing from `backend/.venv`; `uv run --no-sync` plus that path works).

### Demo audit fixes (2026-12-20)

- **B1Attend**: a check-in session left open is treated as closed 4 hours after it opened (`SESSION_MAX_HOURS`, `closed_sql()` in `backend/app/attend.py`); opening a new session closes stale ones of that course. Before this, sessions opened on 2026-12-04 still showed "attendance open" and took new check-ins. Test: `test_session_left_open_on_another_day_ends_by_itself`.
- **Mongolian dates**: browsers have no Mongolian month names (`mn-MN` falls back to "Dec 13"), so `shared/mnDate.ts` writes `2026.12.13` and short weekdays (Да, Мя…). Used by B1Pass, B1Care and B1Pay `format.ts` and the B1Pay finance week chart.
- **B1Pass**: an event that has started but is still open shows "<date> хүртэл нээлттэй" instead of a past start date (`useWhen().span`). The seed catalogue is stored in English; `useCatalog()` in `b1pass/format.ts` shows Mongolian titles, descriptions and pass type names (no database change).
- **B1Pay copy**: the landing, product text and `mongolian.ts` now describe palm OR face; Palm/Face labels and B1Pass/B1Care service chips are translated; four Mongolian strings that sat in `pay2English` moved to `pay2Mongolian`.
- Checked in the browser with a local account: all four landings, dashboards, B1Care booking end to end, teacher, organizer and doctor pickers, gate and kiosk start screens. Not checked: anything behind the camera (blocked in the preview pane). Full suite 120 passed locally.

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

- Main site clearly presents B1Pay and B1Attend as the only active solutions; future cards are Coming Soon.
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
