<div align="center">

# BioOne

**One account. One identity. Endless possibilities.**

A unified biometric ecosystem powered by RGB palmprint and 2D face recognition.

![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![ONNX](https://img.shields.io/badge/ONNX-005CED?style=flat-square&logo=onnx&logoColor=white)

**National University of Mongolia · AI Capstone Project**

[Solutions](#solutions) · [Architecture](#architecture) · [AI Research](#ai-research) · [Getting Started](#getting-started) · [Documentation](#documentation)

</div>

---

## Overview

BioOne explores how ordinary RGB cameras can support a shared biometric identity across everyday services. Users create one account, enroll their palmprint and face, and choose the services they want to use.

The platform combines a shared biometric engine with independent product experiences. It requires neither a dedicated palm-vein scanner nor an infrared camera.

## Solutions

| Product | Experience | Scope |
| :--- | :--- | :--- |
| 🔵 **B1Pay** | Pay with your palm and face | Demo wallet, merchant POS, transaction history and risk-based PIN |
| 🟢 **B1Attend** | Check in to class | Student attendance, schedules and teacher rosters |
| 🟡 **B1Pass** | Access events and memberships | Digital passes, ticket marketplace and gate check-in |
| 🔴 **B1Care** | Simplify clinic check-in | Appointments, patient records and doctor demonstration |

All four services are capstone prototypes. Payments use fictional money; healthcare workflows are demonstrations, not clinical systems.

## Architecture

```mermaid
flowchart TD
    U["User / RGB camera"] --> F["React + TypeScript"]
    F --> P["B1Pay"]
    F --> A["B1Attend"]
    F --> T["B1Pass"]
    F --> C["B1Care"]
    P --> API["FastAPI · shared identity & service APIs"]
    A --> API
    T --> API
    C --> API
    API --> E["BioOne AI Engine"]
    API --> DB[("PostgreSQL")]
    E --> H["Palm · HOG + cosine"]
    E --> S["Face · YuNet + SFace"]
    classDef core fill:#2563eb,color:#fff,stroke:#2563eb
    class API,E core
```

### Technology stack

| Layer | Technologies |
| :--- | :--- |
| Frontend | React, TypeScript, Vite, React Router |
| UI & motion | Astryx, Tailwind CSS, GSAP, Motion, Three.js |
| Backend | Python 3.12, FastAPI, SQLAlchemy |
| Database | PostgreSQL, Alembic |
| Computer vision | OpenCV, MediaPipe, NumPy |
| ML research | HOG, Logistic Regression, Siamese CNN, pretrained ONNX models |
| Deployment | Docker, Railway backend |

## AI Research

### Palmprint recognition — 1:N identification

```mermaid
flowchart LR
    A["RGB frame"] --> B["96×96 palm ROI"]
    B --> C["Quality & lighting normalization"]
    C --> D["HOG · 4356 dimensions"]
    D --> E["L2 normalization"]
    E --> F["Cosine search"]
    F --> G["Match / reject"]
```

The current engine (`palm-hog-cosine-v2`) extracts handcrafted features. Enrollment does not require retraining. The backend can compare the mean template and available enrollment samples using separate thresholds.

**Tongji evaluation:** 12,000 ROI images, 600 palm identities, two capture sessions. The final evaluation below uses 100 held-out palm identities; thresholds are selected on the calibration split.

| Method | Rank-1 | FAR | FRR |
| :--- | ---: | ---: | ---: |
| HOG + cosine (mean template) | 95.3% | 0.093% | 8.9% |
| HOG + cosine (max of 10 vectors) | **97.4%** | **0.061%** | **5.1%** |
| HOG + pairwise Logistic Regression | 95.6% | 0.173% | 7.6% |

### Face recognition — 1:1 verification

YuNet detects a face and landmarks. SFace aligns the image and extracts a 128-dimensional embedding; cosine similarity verifies the candidate.

| Metric | LFW evaluation |
| :--- | ---: |
| Evaluation pairs | 6,000 |
| Equal error rate | 5.52% |
| False acceptance rate | 0.1% |
| False rejection rate | 6.7% |

The face models are pretrained, not trained by the BioOne team. These results are offline research benchmarks, **not measured webcam accuracy**. The face FAR estimate is based on only 3,000 impostor pairs. See [AI model documentation](docs/AI_MODELS.md) and [raw evaluation reports](research/results/) for protocols and limitations.

### B1Pay authentication flow

```mermaid
flowchart TD
    A["Select merchant & amount"] --> B["Palm identification · 1:N"]
    B --> C["Face verification · 1:1"]
    C --> D{"Server requires PIN?"}
    D -->|Yes| E["PIN verification"]
    D -->|No| F["Confirm demo payment"]
    E --> F
    F --> G["Debit wallet & issue receipt"]
```

The default PIN threshold is 100,000 MNT; cumulative spending and security policies can also require a PIN. Failed or expired sessions cannot complete payment. See [payment flow](docs/PAYMENT_FLOW.md).

## Repository structure

```text
BioOne/
├── frontend/           # React application
│   └── src/features/   # Account, admin and four products
├── backend/            # FastAPI, authentication and service APIs
│   ├── app/
│   ├── alembic/        # Database migrations
│   └── tests/
├── ai-engine/          # Shared palm and face recognition
│   └── bioone_ai/
├── research/results/   # Evaluation reports and metrics
├── docs/              # Architecture, research and security
├── Dockerfile
└── railway.toml
```

## Getting started

### Prerequisites

- Git, Node.js and npm (compatible with the frontend package)
- Python 3.12 and [uv](https://docs.astral.sh/uv/)
- PostgreSQL or a hosted development database
- RGB camera for biometric demonstrations

### 1. Clone

```bash
git clone https://github.com/badar-uugan/BioOne.git
cd BioOne
git switch develop
```

### 2. Backend

```bash
cd backend
cp .env.example .env
uv sync
```

Configure `DATABASE_URL` and deployment-specific secrets in `.env`. For local macOS development, `scripts/dev_db.sh` provides a disposable PostgreSQL instance (requires PostgreSQL 16; set `PGBIN` if needed).

```bash
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000
```

Face inference requires the YuNet and SFace ONNX checkpoints under `ai-engine/checkpoints/face/`. The [Dockerfile](Dockerfile) downloads and verifies both weights for container deployments. Without the required checkpoints, face endpoints fail closed.

### 3. Frontend

In a separate terminal, from the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. Development API calls are proxied to FastAPI on port 8000.

### 4. Checks

```bash
# frontend/
npm run lint
npm run build

# backend/ (with a configured test database)
uv run pytest
```

### AI experiments

See [ai-engine/README.md](ai-engine/README.md) for dataset preparation and experiment commands. Datasets and model weights are not committed to Git; check their licenses before use.

## Security & privacy

- Raw biometric frames are processed transiently; stored biometric templates remain sensitive personal data.
- Service membership and consent scope biometric searches.
- Passwords and PINs use Argon2 hashing; payment sessions use server-side authorization and idempotency.
- Liveness detection is not implemented. Presentation attacks and real-world camera performance remain open research problems.
- Keep real biometric samples, credentials and personal information out of Git.

BioOne is a research prototype, not a production authentication, banking or healthcare system.

## Documentation

| Document | Description |
| :--- | :--- |
| [Architecture](docs/ARCHITECTURE.md) | System design and service boundaries |
| [AI models](docs/AI_MODELS.md) | Recognition pipelines, metrics and limitations |
| [Payment flow](docs/PAYMENT_FLOW.md) | POS session, PIN and transaction logic |
| [Security](docs/SECURITY.md) | Privacy, authentication and security boundaries |
| [AI engine](ai-engine/README.md) | Research environment and experiments |
| [Project specification](AGENTS.md) | Project direction and development rules |

## Development workflow

Use the existing `develop` branch for team development. Review changes and run the relevant checks before merging into `main`. Follow the repository's [development instructions](AGENTS.md).

---

<div align="center">

**BioOne** · Built for research, designed around identity.

National University of Mongolia · 2026

</div>
