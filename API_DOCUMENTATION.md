# API Documentation

Interactive Swagger / OpenAPI documentation is served automatically at `http://localhost:8000/docs` and ReDoc at `http://localhost:8000/redoc`.

## Authentication & Workspace Isolation

- **Anonymous Demo / Custom Workspace:** Send `X-Workspace-Key: demo` (default) or an alphanumeric workspace key (`3–80` chars). Note: keys prefixed with `user:` are reserved for authenticated accounts and return `HTTP 403` without a valid Bearer token.
- **Authenticated Founder / Incubator Session:** Register via `POST /api/auth/register` or sign in via `POST /api/auth/login` to receive a signed HS256 Bearer token, then pass `Authorization: Bearer <token>`.

## Endpoint Reference

### System & Authentication
- `GET /api/health` — Service health, version, and active AI mentor provider status.
- `POST /api/auth/register` — Create a `founder` or `incubator` account (PBKDF2-SHA256 hashed) and auto-seed a starter venture for founders.
- `POST /api/auth/login` — Authenticate credentials and issue a Bearer access token.
- `GET /api/auth/me` — Inspect current authenticated user or workspace principal.

### Discovery, Templates & Ventures
- `GET /api/demo` — Preloaded **Campus Bites** competition benchmark with unit economics, break-even, and sensitivity results.
- `GET /api/templates` — All 16 editable starter business templates with illustrative disclaimers.
- `POST /api/ideas/analyze` — Deterministic natural-language idea extraction, hidden-cost discovery, validation checklist, and draft business generation.
- `POST /api/costs/discover` — Category- and sales-channel-aware hidden cost discovery plus anti-double-counting rules.
- `GET /api/ventures` · `POST /api/ventures` · `PUT /api/ventures/{venture_id}` · `DELETE /api/ventures/{venture_id}` — CRUD operations scoped strictly to the caller's workspace.
- `PATCH /api/ventures/{venture_id}/consent` — Toggle explicit `share_with_incubator` permission.

### Deterministic Financial & Simulation Engines
- `POST /api/financials/unit-economics` — Gross/net revenue, cash vs. economic variable costs, contribution margins, monthly surplus, and startup ROI.
- `POST /api/financials/break-even` — Economic and cash break-even units, daily/weekly pace, payback months, minimum viable price, maximum sustainable variable cost, and chart series.
- `POST /api/financials/sensitivity` — One-at-a-time fragility ranking, mitigations, critical thresholds, and $5 \times 5$ price × demand profit heatmap.
- `POST /api/financials/monte-carlo` — Seeded NumPy triangular simulation (`100–50,000` iterations, default `5,000`), percentiles, histogram, cash shortfall risk, and plain-language summary.
- `POST /api/financials/cash-flow` — Multi-month cash receipts, payments, collection delays, supplier credit, shortage month detection, and runway.
- `POST /api/sandbox/compare` — Virtual Business Sandbox comparing strategic alternatives against a chosen founder objective (`balanced`, `max_profit`, `min_risk`, `min_capital`, `fastest_recovery`, `lowest_breakeven`).
- `POST /api/scenarios` · `GET /api/ventures/{venture_id}/scenarios` — Save and retrieve named What-If scenarios.

### Execution, Actuals, Mentor, Cohort & Reports
- `POST /api/readiness` · `GET /api/ventures/{venture_id}/readiness` — Calculate and persist 100-point explainable Business Readiness Score.
- `POST /api/roadmap` · `GET /api/ventures/{venture_id}/roadmap` · `PATCH /api/milestones/{milestone_id}` — Adaptive First-Sale Roadmap and milestone evidence updates.
- `POST /api/transactions` · `GET /api/ventures/{venture_id}/transactions` · `DELETE /api/transactions/{transaction_id}` — Record sales, expenses, refunds, and other income; returns planned-vs-actual variance, First Sale status, and spending drift alerts.
- `POST /api/mentor` · `GET /api/ventures/{venture_id}/mentor-history` — Evidence-grounded AI Business Mentor (Gemini / OpenAI / local rule-based fallback).
- `GET /api/incubator/cohort` — Aggregated cohort view combining clearly labelled demo ventures with explicitly opted-in founder ventures.
- `POST /api/reports/feasibility` — Printable executive HTML/PDF feasibility dossier.
- `POST /api/reports/csv/{kind}` — Download CSV exports for `unit-economics`, `cash-flow`, `sensitivity`, or `transactions`.

## Status Codes
- `200 / 201 / 204`: Success
- `400`: Invalid business operation (e.g., deleting shared demo venture or unsupported CSV kind)
- `401 / 403`: Invalid/expired Bearer token or unauthorized workspace header spoof attempt
- `404`: Resource not found in caller's workspace
- `409`: Duplicate registration email
- `422`: Schema or mathematical constraint violation (e.g., `recoverable_return_rate > refund_rate`)
- `429`: Per-workspace simulation or mentor rate limit exceeded
