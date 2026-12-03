# Architecture

## Implemented frontend

Vite builds a single React application. React Router maps browser paths to nested feature routes. The shared shell provides navigation, skip navigation, route titles and focus handling. BioOne owns the homepage and solutions directory. The former `/about` path redirects to the homepage. Each product folder in `frontend/src/features/` owns its metadata, route, layout and overview component. Each product exposes its route and metadata through its feature route module. The ordered registry in `app/products.ts` supplies both the public directory and the route list composed in `app/routes.ts`.

Shared presentation lives in `src/shared/`. A product layout supplies its metadata to the common product landing and renders its own detail section through an outlet. The entry stylesheet defines the dark design system: a near-black green-tinted palette, bone text, a chartreuse signal accent, hairline borders, editorial type and a responsive twelve-column Bento grid. Geist, Instrument Serif and Geist Mono load from Google Fonts. Motion handles route transitions and interactive panel changes. GSAP ScrollTrigger animates the process progress rule. Native scrolling is used without Lenis so anchor links, focus handling and reduced-motion preferences stay predictable. The palm visualization is a synthetic SVG image with a CSS scan band, not a camera feed or a recognition model. The technology monitor and face diagram are also SVG and HTML schematics. Product landing pages share `ProductLanding`, `ProductDetail`, `ProductGlyph` and `PageHero`, and each one labels its prototype boundaries.

For production, serve `frontend/dist/` from the origin root. Configure the host to serve existing assets directly and rewrite application navigation requests to `index.html` so bookmarked product URLs load. Unknown application URLs render an in-app missing-page view.

## Planned service boundaries

| Module | Responsibility |
| --- | --- |
| backend/ | FastAPI owns product APIs, authorization, consent, retention and orchestration. PostgreSQL stores application records and pgvector supports template similarity queries. |
| ai-engine/ | Python module shared across products for OpenCV preprocessing, MediaPipe landmarks, PyTorch embeddings, matching and liveness evaluation. |
| B1Engine frontend feature | Public overview of engine capabilities and scope. Executable models belong in ai-engine/. |

For a future verification request, the API will authorize the operation and pass transient RGB input to the engine. The engine will assess capture quality and liveness and compute a template. The API will apply the relevant decision policy and return a bounded result. Enrollment and verification require separate authorization. A similarity score alone cannot establish identity.

## Decisions

One frontend keeps navigation and accessibility consistent across products while feature ownership permits independent development. Recognition belongs behind the API so clients cannot assert a successful match. Keeping persistence under backend ownership gives retention and deletion one enforcement point. The foundation uses static pages so reviewing the platform requires neither camera access nor service credentials.

The frontend renders Mongolian by default. The language provider in `app/LanguageProvider.tsx` owns persistence and document language settings. Its shared React context translates display text and accessibility labels using the Mongolian catalog with English source messages. The header switches language in place across all routes. Only the selected language code is persisted in browser local storage.

## Biometrics and payments

Backend: FastAPI + Postgres (`backend/app/api.py`, `face.py`, `pay.py`). Shared engines live in `ai-engine/bioone_ai/` (palm: numpy HOG + cosine; face: OpenCV YuNet + SFace). See [AI_MODELS.md](AI_MODELS.md) for evaluation results and [PAYMENT_FLOW.md](PAYMENT_FLOW.md) for the payment session flow.
