# Architecture

## System Overview

VentureVille uses a clean two-tier architecture separating presentation from deterministic mathematical and statistical computation:

- **`frontend/`**: React 19 + TypeScript + Vite 8 single-page application with route-level lazy code splitting (`OverviewView`, `LaunchpadView`, `EconomicsView`, `SandboxView`, `RiskView`, `CashFlowView`, `ReadinessView`, `RoadmapView`, `TrackerView`, `MentorView`, `ReportsIncubatorView`), Recharts interactive visualisations, Framer Motion transitions, Lucide icons, and light/dark CSS custom-property theming.
- **`backend/app/financial.py`**: Pure, stateless, independently testable calculation engines for unit economics, break-even thresholds, sensitivity analysis, NumPy Monte Carlo simulation, cash-flow forecasting, readiness scoring, hidden-cost discovery, natural-language heuristic extraction, sandbox strategy ranking, and ledger drift detection.
- **`backend/app/auth.py`**: PBKDF2-HMAC-SHA256 password hashing (310,000 iterations, random 16-byte salt), signed HS256 Bearer tokens, and workspace isolation (`X-Workspace-Key` for anonymous demo sessions vs `user:<id>` principals enforced exclusively via verified Bearer tokens).
- **`backend/app/mentor.py`**: Provider adapter supporting Google Gemini, OpenAI, and a deterministic local rule-based mentor that consumes structured calculation evidence and never invents financial figures.
- **`backend/app/reports.py`**: Print-optimised HTML/PDF executive feasibility dossier generator (with strict HTML escaping) and RFC-4180 CSV exporters.
- **`backend/app/database.py`**: SQLAlchemy 2.0 ORM persistence targeting SQLite (`firstrupee.db`) out of the box and compatible with PostgreSQL via `DATABASE_URL`.
- **`datasets/`**: Reproducible CSV datasets generated via `backend/scripts/generate_datasets.py` with fixed NumPy seed `1602`.

## Relational Data Model

The SQLAlchemy schema models eight relational entities:

1. `users`: Founder and incubator accounts (`email`, `full_name`, `password_hash`, `role`, `institution`).
2. `ventures`: Core business metadata, explicit `share_with_incubator` consent flag, ownership keys, and versioned assumption payloads.
3. `venture_scenarios`: Saved Optimistic, Base, Pessimistic, and custom What-If snapshots with calculated summary metrics.
4. `simulation_runs`: Audit log of executed Monte Carlo runs (`seed`, `iterations`, configured triangular bounds, and summary percentiles).
5. `readiness_assessments`: Persisted founder validation checklist states and resulting rubric scores per venture.
6. `milestones`: Dependency-ordered First-Sale Roadmap steps, target days, estimated budgets, completion timestamps, and founder evidence notes.
7. `transactions`: Recorded sales, expenses, refunds, and other income entries driving planned-vs-actual variance and drift alerts.
8. `mentor_messages`: Per-venture conversational history storing both founder questions and evidence-backed mentor replies.

## Security, Privacy, and Reliability Controls

- **Strict Input Validation:** Pydantic v2 models enforce `extra="forbid"`, numeric bounds, email normalization, ordered triangular parameters (`minimum <= likely <= maximum`), and `recoverable_return_rate <= refund_rate`.
- **Ownership & Consent Isolation:** Every venture, scenario, milestone, readiness check, mentor log, and transaction query verifies `venture.owner_key == principal.owner_key`. Unauthenticated requests attempting to spoof `X-Workspace-Key: user:*` receive `HTTP 403`. Private ventures are excluded from `/api/incubator/cohort` unless `share_with_incubator=True`.
- **Mathematical Safety:** Zero net revenue, zero sales, and zero/negative unit contribution are handled explicitly without division-by-zero or misleading negative break-even units.
- **Rate Limiting & Secret Isolation:** Simulation, sandbox, and mentor routes enforce sliding-window per-workspace rate limits (`HTTP 429`). AI keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`) and `AUTH_SECRET_KEY` reside strictly in backend environment variables.

## Production Deployment Path

1. Set `DATABASE_URL` to managed PostgreSQL and `AUTH_SECRET_KEY` to a cryptographically random 32+ byte secret.
2. Serve the compiled `frontend/dist` bundle via a CDN or reverse proxy (Nginx / Caddy / Cloudflare) and run `uvicorn app.main:app` behind Gunicorn/Uvicorn workers.
3. Add Alembic migrations and Redis-backed rate limiting when scaling horizontally across multiple backend instances.
