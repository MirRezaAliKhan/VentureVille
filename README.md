# VentureVille

**From Your First Idea to Your First Earning.**

VentureVille is a full-stack entrepreneurship decision-intelligence platform built for **Datanyx '26** (Domain: EdTech · Problem Statement ID: **1602**). It helps first-time student founders turn an initial idea into a financially audited, risk-tested, and execution-ready plan toward their first genuine paying customer.

Every financial metric, break-even threshold, sensitivity shock, Monte Carlo distribution, cash-flow horizon, and readiness score is computed by deterministic backend functions. The AI layer explains structured results—it never invents numbers—and automatically falls back to a local rule-based mentor so the platform runs 100% locally without paid API keys.

## Quick Start (Windows PowerShell)

Prerequisites: **Node.js 20+** and **Python 3.11+**.

```powershell
cd backend
python -m pip install -r requirements-dev.txt
cd ..
.\start.ps1          # development: Vite on :5173 (proxies /api) + API on :8000
.\start.ps1 -Prod    # production: builds the frontend and serves everything on :8000
```

- **Frontend Workspace:** `http://localhost:5173` (dev) or `http://localhost:8000` (prod)
- **Interactive OpenAPI Docs:** `http://localhost:8000/docs`

No registration or API key is required to explore the **Campus Bites** competition demonstration. Each browser gets its own isolated guest workspace. Optional founder and incubator accounts can be created anytime from the header.

## Production Deployment

- **Single port:** FastAPI serves the built `frontend/dist` with SPA routing; the frontend calls same-origin `/api`.
- **Configuration:** all settings come from environment variables or `.env` (see `.env.example`). With `ENVIRONMENT=production` the server refuses to start unless `AUTH_SECRET_KEY` is a random value of 32+ characters.
- **Hardening:** CSP and security headers, `X-Request-ID` tracing, JSON logs, gzip, 1 MB body limit, safe 500 responses, per-IP login/registration rate limits, per-workspace simulation/mentor limits.
- **Probes:** `GET /api/health` (liveness) and `GET /api/ready` (database + frontend bundle).
- **Privacy:** live consented ventures are visible only to signed-in incubator accounts.
- **Docker:** `docker compose up --build` (set `AUTH_SECRET_KEY` in `.env`; SQLite persists in a volume). `docker compose --profile postgres up` adds PostgreSQL.
- **CI:** `.github/workflows/ci.yml` runs backend tests, frontend lint/tests/build, and a container smoke test.

Rate limits are in-memory, so run a single app instance (or put a shared limiter in front) when scaling horizontally.

## Automated Verification

```powershell
# Backend unit, simulation, auth, privacy & API tests
cd backend
python -m pytest -q

# Frontend Vitest suite, linter & production bundle
cd ..\frontend
npm test
npm run lint
npm run build
```

Regenerate the reproducible synthetic dataset corpus (`seed=1602`):

```powershell
$env:PYTHONPATH="backend"
python backend\scripts\generate_datasets.py
```

## Complete Feature Set

- **Landing Page & Interactive Preview:** Live Campus Bites cost slider, GUESSS India entrepreneurship context (marked pending verification against the original report), student & incubator value propositions, and 1-click registration-free demo access.
- **Natural-Language Idea Analyzer & 16 Starter Templates:** Extracts illustrative pricing, budget, channels, validation assumptions, and risks across 16 product, service, and digital models—every suggestion editable or rejectable.
- **Hidden Cost & Unit Economics Engine:** Supports per-unit, per-order, percentage-of-price, monthly recurring, and one-time startup costs; separates cash contribution from economic contribution (unpaid founder time); prevents double-counting of refunds, CAC, and inventory; renders waterfall, donut, comparison bar, and audit tables.
- **Break-Even Simulator:** Operating and cash break-even units, daily/weekly targets, startup capital payback period, minimum viable price, maximum sustainable variable cost, margin of safety, and safe handling of zero/negative contribution.
- **Interactive What-If Simulator & Virtual Business Sandbox:** Real-time sliders, Optimistic / Base / Pessimistic scenario presets, persisted custom scenarios, and multi-strategy comparison (Pickup Hub vs Delivery, Pre-Order Batch Drop vs Upfront Stock, Marketplace vs Direct, Premium Bundle) ranked by founder objective.
- **Monte Carlo & Risk Intelligence:** 5,000-trial seeded NumPy triangular simulations with configurable min/likely/max bounds, P5–P95 intervals, profit histogram, one-at-a-time sensitivity tornado chart, critical thresholds, and 2D price × demand profit heatmap.
- **Cash Flow & Runway Forecaster:** 30-day, 90-day, 6-month, and 12-month projections with collection delays, supplier credit terms, scheduled inventory outlays, shortage warnings, and working-capital buffers.
- **Explainable Readiness Rubric & Adaptive First-Sale Roadmap:** 100-point transparent rubric keeping critical blockers visible regardless of total score, paired with dependency-aware milestones, evidence notes, and the **First Sale** achievement badge.
- **Actuals Tracker & Drift Alerts:** Records real sales, expenses, refunds, and other income with automated early warnings (`budget_overrun`, `pre_validation_inventory`, `cac_drift`, `cash_low`, `revenue_lag`).
- **Context-Aware AI Business Mentor:** Supports Google Gemini, OpenAI, and a full keyless local rule-based mentor grounded strictly in calculated model outputs.
- **Reports, Exports & Consent-Protected Incubator Cohort:** Printable executive feasibility dossier (saveable as PDF), multi-sheet CSV exports, PBKDF2 + HMAC-SHA256 authentication, and an E-Cell / Incubator cohort dashboard that strictly excludes private founder ventures unless explicit sharing consent is enabled.

## Commercial Sustainability Roadmap

Documented commercial pathways (intentionally decoupled from competition judging workflows):
- Free core simulation & first-sale roadmap for students
- Institutional campus E-Cell & startup incubator cohort licences
- Sponsored university innovation & pre-incubation cohorts

## Epistemic & Financial Guardrails

All outputs are conditional on user-supplied assumptions. Simulated probabilities reflect scenario ranges—not empirically calibrated startup survival rates. Template and synthetic datasets are illustrative educational tools, not survey data or financial/legal advice.

## Documentation Index

- [ARCHITECTURE.md](ARCHITECTURE.md) — System design, relational schema, and security controls
- [DATA_SCIENCE_METHODOLOGY.md](DATA_SCIENCE_METHODOLOGY.md) — Formulas, stochastic simulation, sensitivity, and rubric rules
- [DATASET_DOCUMENTATION.md](DATASET_DOCUMENTATION.md) — Synthetic dataset schema, generation method, and provenance
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) — FastAPI endpoint reference and authentication headers
- [DEMO_SCRIPT.md](DEMO_SCRIPT.md) — Five-minute competition presentation walkthrough
- [JUDGES_QA.md](JUDGES_QA.md) — Technical and domain Q&A preparation
"# Aether-core" 
