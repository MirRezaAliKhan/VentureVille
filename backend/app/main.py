from __future__ import annotations

import json
import logging
import threading
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import get_settings
from .observability import client_ip, configure_logging, install_http_middleware
from .spa import mount_frontend
from .auth import (
    WorkspacePrincipal,
    create_access_token,
    get_db,
    hash_password,
    resolve_principal,
    verify_password,
)
from .database import (
    ArenaRoom,
    CohortShock,
    MentorMessage,
    Milestone,
    ReadinessAssessment,
    SessionLocal,
    SimSession,
    SimulationRun,
    StakeholderMessage,
    Transaction,
    TycoonGame,
    User,
    Venture,
    VentureScenario,
    initialize_database,
)
from .arena_engine import build_initial_arena, generate_room_code, resolve_arena_round
from .demo_data import DEMO_INCUBATOR_COHORT, TEMPLATES, campus_bites
from .financial import (
    analyze_business_idea,
    calculate_break_even,
    calculate_unit_economics,
    cash_flow_forecast,
    compare_sandbox_scenarios,
    discover_hidden_costs,
    evaluate_transaction_ledger,
    monte_carlo,
    readiness_score,
    sensitivity_analysis,
)
from .mentor import (
    STAKEHOLDER_PERSONAS,
    build_rule_based_mentor_reply,
    build_stakeholder_roleplay_reply,
    external_mentor,
    external_stakeholder_reply,
)
from .reports import build_executive_report_html, generate_csv_export
from .schemas import (
    ArenaCreateRequest,
    ArenaJoinRequest,
    ArenaMoveRequest,
    BusinessInput,
    CashFlowRequest,
    CohortShockCreate,
    CostDiscoveryRequest,
    IdeaAnalysisRequest,
    LoginRequest,
    MentorRequest,
    MilestoneUpdate,
    MonteCarloRequest,
    ReadinessChecks,
    ReadinessInput,
    RegisterRequest,
    SandboxCompareRequest,
    ScenarioSaveRequest,
    SimBranchRequest,
    SimStartRequest,
    SimTurnRequest,
    StakeholderRoleplayRequest,
    TransactionCreate,
    TycoonItemRequest,
    TycoonNewGame,
    TycoonSettings,
    VentureConsentUpdate,
)
from . import benchmarks, simulation_engine, strategies, tycoon_engine
from .simulation_engine import (
    compute_scorecard,
    get_challenge_levels,
    init_simulation_state,
    serialize_sim_session,
    step_simulation,
)

Db = Annotated[Session, Depends(get_db)]
Principal = Annotated[WorkspacePrincipal, Depends(resolve_principal)]

APP_VERSION = "2.1.0"
settings = get_settings()
configure_logging(settings.log_level, json_logs=settings.is_production)
logger = logging.getLogger("firstrupee.app")

request_windows: dict[str, deque[datetime]] = defaultdict(deque)
rate_limit_lock = threading.Lock()


def is_anonymous_workspace(owner_key: str) -> bool:
    return owner_key == "demo" or owner_key.startswith("guest-")


def _default_roadmap_specs(business: BusinessInput) -> tuple[int, list[tuple[int, str, float, str, str]]]:
    cat = f"{business.category} {business.business_model}".lower()
    if any(k in cat for k in ("saas", "software", "app", "manufacturing")):
        days = [1, 3, 6, 10, 14, 18, 21]
    elif any(k in cat for k in ("service", "tutor", "freelance", "photo", "marketing", "event")):
        days = [1, 2, 4, 6, 8, 11, 14]
    else:
        days = [1, 2, 3, 4, 5, 6, 7]

    sample_budget = round(min(500.0, max(0.0, business.available_cash * 0.1)), 2)
    specs = [
        (days[0], "Define one narrow target customer segment", 0.0, "validation", "high"),
        (days[1], "Conduct 5 structured customer problem interviews", 0.0, "validation", "high"),
        (days[2], "Verify supplier quotes, fees, and hidden unit costs", 0.0, "finance", "high"),
        (days[3], "Prepare smallest paid-ready sample or pilot offer", sample_budget, "product", "high"),
        (days[4], "Pitch 10 prospects and secure paid reservations", 0.0, "sales", "high"),
        (days[5], "Fulfil your first genuine paid order (first sale)", 0.0, "sales", "high"),
        (days[6], "Log actual revenue/expenses and recalibrate model", 0.0, "learning", "medium"),
    ]
    return days[-1], specs


def _ensure_venture_milestones(db: Session, venture: Venture, business: BusinessInput) -> list[Milestone]:
    existing = db.scalars(
        select(Milestone)
        .where(Milestone.venture_id == venture.id)
        .order_by(Milestone.step_order)
    ).all()
    if existing:
        return list(existing)

    _, specs = _default_roadmap_specs(business)
    created: list[Milestone] = []
    for idx, (day_target, title, est_cost, cat, prio) in enumerate(specs, start=1):
        row = Milestone(
            venture_id=venture.id,
            step_order=idx,
            day_target=day_target,
            title=title,
            category=cat,
            priority=prio,
            estimated_cost=est_cost,
            completed=False,
            evidence_note="",
        )
        db.add(row)
        created.append(row)
    db.commit()
    for row in created:
        db.refresh(row)
    return created


def seed_starter_venture(
    db: Session, owner_key: str, *, user_id: int | None = None, share_with_incubator: bool = False
) -> Venture:
    starter = campus_bites()
    row = Venture(
        user_id=user_id,
        owner_key=owner_key,
        name=starter.name,
        category=starter.category,
        description=starter.description,
        stage=starter.stage,
        location=starter.location,
        sales_channel=starter.sales_channel,
        share_with_incubator=share_with_incubator,
        assumptions_json=starter.model_copy(update={"share_with_incubator": share_with_incubator}).model_dump_json(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    _ensure_venture_milestones(db, row, starter)
    return row


def seed_demo_venture() -> None:
    with SessionLocal() as db:
        if not db.scalar(select(Venture).where(Venture.owner_key == "demo")):
            seed_starter_venture(db, "demo")


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_database()
    seed_demo_venture()
    logger.info(
        "VentureVille started",
        extra={"path": f"env={settings.environment} ai={settings.ai_provider} frontend={frontend_mounted}"},
    )
    yield


app = FastAPI(
    title="VentureVille API",
    version=APP_VERSION,
    description="Deterministic decision intelligence for first-time student entrepreneurs.",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url=None,
)

app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Workspace-Key", "X-Request-ID"],
    expose_headers=["X-Request-ID", "Content-Disposition"],
    max_age=600,
)
install_http_middleware(app, production=settings.is_production)


def enforce_rate_limit(key: str, maximum: int = 30, message: str | None = None) -> None:
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(minutes=1)
    with rate_limit_lock:
        window = request_windows[key]
        while window and window[0] < cutoff:
            window.popleft()
        if len(window) >= maximum:
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                message or "Rate limit exceeded. Try again in one minute.",
                headers={"Retry-After": "60"},
            )
        window.append(now)
        if len(request_windows) > 10_000:
            stale = [k for k, w in request_windows.items() if not w or w[-1] < cutoff]
            for k in stale:
                del request_windows[k]


def venture_payload(row: Venture) -> dict:
    raw = row.assumptions()
    # Normalize any legacy persisted ventures missing newer optional fields
    normalized = BusinessInput(**raw).model_dump()
    normalized["share_with_incubator"] = bool(row.share_with_incubator)
    return {
        "id": row.id,
        **normalized,
        "owner_key": row.owner_key,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


def _owned_venture(db: Session, venture_id: int, principal: WorkspacePrincipal) -> Venture:
    row = db.get(Venture, venture_id)
    if not row or row.owner_key != principal.owner_key:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Venture not found in this workspace.")
    return row


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "VentureVille",
        "version": APP_VERSION,
        "environment": settings.environment,
        "ai_provider": settings.ai_provider if settings.external_ai_configured else "local-rule-based",
        "external_ai_configured": settings.external_ai_configured,
    }


@app.get("/api/ready")
def ready(db: Db, response: Response) -> dict:
    try:
        db.execute(text("SELECT 1"))
        database_ok = True
    except Exception:
        logger.exception("Readiness probe database check failed")
        database_ok = False
    if not database_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return {
        "status": "ready" if database_ok else "degraded",
        "checks": {"database": database_ok, "frontend_bundle": frontend_mounted},
    }


@app.get("/api/datasets")
def datasets_overview() -> dict:
    info = benchmarks.status()
    return {
        **info,
        "indicators": benchmarks.indicator_catalogue(),
        "series": benchmarks.chart_series(),
        "loan_rate": benchmarks.loan_annual_rate(),
        "files": sorted(benchmarks.DOWNLOADABLE),
    }


@app.get("/api/datasets/checks")
def datasets_checks() -> dict:
    checks = benchmarks.model_checks()
    counts: dict[str, int] = {}
    for c in checks:
        counts[c["status"]] = counts.get(c["status"], 0) + 1
    return {"loaded": benchmarks.status()["loaded"], "counts": counts, "items": checks}


@app.get("/api/datasets/files/{name}")
def datasets_file(name: str) -> FileResponse:
    path = benchmarks.DATA_DIR / name
    if name not in benchmarks.DOWNLOADABLE or not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dataset file not found.")
    media = "text/csv" if name.endswith(".csv") else "application/json"
    return FileResponse(path, media_type=media, filename=name)


@app.post("/api/auth/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Db, request: Request) -> dict:
    enforce_rate_limit(
        f"auth:{client_ip(request)}",
        settings.rate_limit_auth_per_minute,
        "Too many sign-in attempts. Please wait a minute and try again.",
    )
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists.")

    user = User(
        email=payload.email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        institution=payload.institution.strip(),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    if user.role == "founder":
        seed_starter_venture(db, f"user:{user.id}", user_id=user.id)

    token = create_access_token(user_id=user.id, email=user.email, role=payload.role)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role,
            "institution": user.institution,
        },
    }


@app.post("/api/auth/login")
def login(payload: LoginRequest, db: Db, request: Request) -> dict:
    enforce_rate_limit(
        f"auth:{client_ip(request)}",
        settings.rate_limit_auth_per_minute,
        "Too many sign-in attempts. Please wait a minute and try again.",
    )
    user = db.scalar(select(User).where(User.email == payload.email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password.")
    role = "incubator" if user.role == "incubator" else "founder"
    token = create_access_token(user_id=user.id, email=user.email, role=role)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": role,
            "institution": user.institution,
        },
    }


@app.get("/api/auth/me")
def current_user(principal: Principal) -> dict:
    return {
        "authenticated": principal.is_authenticated,
        "owner_key": principal.owner_key,
        "user": {
            "id": principal.user_id,
            "email": principal.email,
            "full_name": principal.full_name,
            "role": principal.role,
            "institution": principal.institution,
        }
        if principal.is_authenticated
        else None,
    }


@app.get("/api/demo")
def demo(db: Db) -> dict:
    demo_row = db.scalar(select(Venture).where(Venture.owner_key == "demo"))
    business = campus_bites()
    return {
        "venture_id": demo_row.id if demo_row else None,
        "business": business,
        "unit_economics": calculate_unit_economics(business),
        "break_even": calculate_break_even(business),
        "sensitivity": sensitivity_analysis(business),
    }


@app.get("/api/templates")
def templates() -> dict:
    return {
        "items": TEMPLATES,
        "count": len(TEMPLATES),
        "disclaimer": "All template values are illustrative estimates and must be validated locally.",
    }


@app.post("/api/ideas/analyze")
def analyze_idea(request: IdeaAnalysisRequest) -> dict:
    return analyze_business_idea(request)


@app.post("/api/costs/discover")
def costs_discover(request: CostDiscoveryRequest) -> dict:
    return discover_hidden_costs(request)


@app.post("/api/financials/unit-economics")
def unit_economics(business: BusinessInput) -> dict:
    return calculate_unit_economics(business)


@app.post("/api/financials/break-even")
def break_even(business: BusinessInput) -> dict:
    return calculate_break_even(business)


@app.post("/api/financials/sensitivity")
def sensitivity(business: BusinessInput) -> dict:
    return sensitivity_analysis(business)


@app.post("/api/financials/monte-carlo")
def simulation(request: MonteCarloRequest, db: Db, principal: Principal) -> dict:
    enforce_rate_limit(f"monte-carlo:{principal.owner_key}", settings.rate_limit_simulation_per_minute)
    result = monte_carlo(request)
    if request.venture_id is not None:
        venture = db.get(Venture, request.venture_id)
        if venture and venture.owner_key == principal.owner_key:
            db.add(
                SimulationRun(
                    venture_id=venture.id,
                    owner_key=principal.owner_key,
                    run_type="monte_carlo",
                    seed=request.seed,
                    iterations=request.iterations,
                    parameters_json=json.dumps(
                        {k: v.model_dump() for k, v in request.variables.items()}
                    ),
                    results_json=json.dumps(
                        {
                            "probability_of_profit_pct": result["probability_of_profit_pct"],
                            "expected_profit": result["expected_profit"],
                            "median_profit": result["median_profit"],
                        }
                    ),
                )
            )
            db.commit()
    return result


@app.post("/api/financials/cash-flow")
def cash_flow(request: CashFlowRequest) -> dict:
    return cash_flow_forecast(request)


@app.post("/api/sandbox/compare")
def sandbox_compare(request: SandboxCompareRequest, principal: Principal) -> dict:
    enforce_rate_limit(f"sandbox:{principal.owner_key}", settings.rate_limit_simulation_per_minute)
    return compare_sandbox_scenarios(request)


@app.post("/api/readiness")
def readiness(request: ReadinessInput, db: Db, principal: Principal) -> dict:
    result = readiness_score(request)
    if request.venture_id is not None:
        venture = db.get(Venture, request.venture_id)
        if venture and venture.owner_key == principal.owner_key:
            checks = ReadinessChecks(
                **{k: getattr(request, k) for k in ReadinessChecks.model_fields}
            )
            existing = db.scalar(
                select(ReadinessAssessment).where(
                    ReadinessAssessment.venture_id == venture.id
                )
            )
            if existing:
                existing.checks_json = checks.model_dump_json()
                existing.score = result["score"]
                existing.classification = result["classification"]
            else:
                db.add(
                    ReadinessAssessment(
                        venture_id=venture.id,
                        checks_json=checks.model_dump_json(),
                        score=result["score"],
                        classification=result["classification"],
                    )
                )
            db.commit()
    return result


@app.get("/api/ventures/{venture_id}/readiness")
def get_venture_readiness(venture_id: int, db: Db, principal: Principal) -> dict:
    venture = _owned_venture(db, venture_id, principal)
    business = BusinessInput(**venture.assumptions())
    saved = db.scalar(
        select(ReadinessAssessment).where(ReadinessAssessment.venture_id == venture.id)
    )
    if saved:
        checks = json.loads(saved.checks_json)
    else:
        checks = ReadinessChecks(
            target_audience_identified=True,
            hidden_costs_reviewed=True,
            recurring_expenses_calculated=True,
            sales_channel_identified=True,
            sensitivity_completed=True,
            runway_reviewed=True,
        ).model_dump()
    result = readiness_score(ReadinessInput(business=business, **checks))
    return {"checks": checks, "result": result}


@app.post("/api/roadmap")
def roadmap(business: BusinessInput) -> dict:
    timeline_days, specs = _default_roadmap_specs(business)
    return {
        "timeline_days": timeline_days,
        "tasks": [
            {
                "id": index,
                "day": spec[0],
                "title": spec[1],
                "estimated_cost": spec[2],
                "category": spec[3],
                "priority": spec[4],
                "depends_on": [index - 1] if index > 1 else [],
                "completed": False,
                "evidence_note": "",
            }
            for index, spec in enumerate(specs, start=1)
        ],
        "principle": "Validate demand with low-cost paid evidence before committing major capital.",
    }


@app.get("/api/ventures/{venture_id}/roadmap")
def get_venture_roadmap(venture_id: int, db: Db, principal: Principal) -> dict:
    venture = _owned_venture(db, venture_id, principal)
    business = BusinessInput(**venture.assumptions())
    rows = _ensure_venture_milestones(db, venture, business)
    tx_rows = db.scalars(select(Transaction).where(Transaction.venture_id == venture.id)).all()
    has_paid_sale = any(t.transaction_type == "sale" and t.payment_status == "paid" for t in tx_rows)

    tasks = [
        {
            "id": r.id,
            "step_order": r.step_order,
            "day": r.day_target,
            "title": r.title,
            "estimated_cost": r.estimated_cost,
            "category": r.category,
            "priority": r.priority,
            "depends_on": [r.step_order - 1] if r.step_order > 1 else [],
            "completed": r.completed or (r.step_order == 6 and has_paid_sale),
            "evidence_note": r.evidence_note,
        }
        for r in rows
    ]
    completed_count = sum(1 for t in tasks if t["completed"])
    return {
        "timeline_days": rows[-1].day_target if rows else 7,
        "completed_count": completed_count,
        "total_count": len(tasks),
        "first_rupee_unlocked": has_paid_sale or any(t["step_order"] == 6 and t["completed"] for t in tasks),
        "tasks": tasks,
        "principle": "Validate demand with low-cost paid evidence before committing major capital.",
    }


@app.patch("/api/milestones/{milestone_id}")
def update_milestone(
    milestone_id: int, payload: MilestoneUpdate, db: Db, principal: Principal
) -> dict:
    row = db.get(Milestone, milestone_id)
    if not row:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Milestone not found.")
    _owned_venture(db, row.venture_id, principal)
    row.completed = payload.completed
    row.evidence_note = payload.evidence_note
    row.completed_at = datetime.now(timezone.utc) if payload.completed else None
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "step_order": row.step_order,
        "day": row.day_target,
        "title": row.title,
        "completed": row.completed,
        "evidence_note": row.evidence_note,
    }


@app.get("/api/ventures")
def list_ventures(db: Db, principal: Principal, request: Request) -> list[dict]:
    rows = db.scalars(
        select(Venture)
        .where(Venture.owner_key == principal.owner_key)
        .order_by(Venture.id)
    ).all()
    if not rows and is_anonymous_workspace(principal.owner_key):
        enforce_rate_limit(
            f"guest-seed:{client_ip(request)}",
            20,
            "Too many new demo workspaces from this network. Try again in one minute.",
        )
        rows = [seed_starter_venture(db, principal.owner_key)]
    return [venture_payload(row) for row in rows]


@app.post("/api/ventures", status_code=status.HTTP_201_CREATED)
def create_venture(business: BusinessInput, db: Db, principal: Principal) -> dict:
    row = Venture(
        user_id=principal.user_id,
        owner_key=principal.owner_key,
        name=business.name,
        category=business.category,
        description=business.description,
        stage=business.stage,
        location=business.location,
        sales_channel=business.sales_channel,
        share_with_incubator=business.share_with_incubator,
        assumptions_json=business.model_dump_json(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    _ensure_venture_milestones(db, row, business)
    return venture_payload(row)


@app.put("/api/ventures/{venture_id}")
def update_venture(
    venture_id: int, business: BusinessInput, db: Db, principal: Principal
) -> dict:
    row = _owned_venture(db, venture_id, principal)
    row.name = business.name
    row.category = business.category
    row.description = business.description
    row.stage = business.stage
    row.location = business.location
    row.sales_channel = business.sales_channel
    row.share_with_incubator = business.share_with_incubator
    row.assumptions_json = business.model_dump_json()
    db.commit()
    db.refresh(row)
    return venture_payload(row)


@app.patch("/api/ventures/{venture_id}/consent")
def update_venture_consent(
    venture_id: int, payload: VentureConsentUpdate, db: Db, principal: Principal
) -> dict:
    row = _owned_venture(db, venture_id, principal)
    row.share_with_incubator = payload.share_with_incubator
    assumptions = BusinessInput(**row.assumptions()).model_copy(
        update={"share_with_incubator": payload.share_with_incubator}
    )
    row.assumptions_json = assumptions.model_dump_json()
    db.commit()
    db.refresh(row)
    return venture_payload(row)


@app.delete("/api/ventures/{venture_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_venture(venture_id: int, db: Db, principal: Principal) -> Response:
    row = _owned_venture(db, venture_id, principal)
    if row.owner_key == "demo":
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "The shared Campus Bites demo venture cannot be deleted.",
        )
    db.delete(row)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post("/api/scenarios", status_code=status.HTTP_201_CREATED)
def save_scenario(payload: ScenarioSaveRequest, db: Db, principal: Principal) -> dict:
    venture = _owned_venture(db, payload.venture_id, principal)
    unit = calculate_unit_economics(payload.business)
    be = calculate_break_even(payload.business)
    metrics = {
        "selling_price": payload.business.selling_price,
        "monthly_sales": payload.business.monthly_sales,
        "contribution_per_unit": unit["economic_contribution_per_unit"],
        "monthly_economic_profit": unit["monthly_economic_profit"],
        "break_even_units": be["units"],
    }
    row = VentureScenario(
        venture_id=venture.id,
        name=payload.name,
        scenario_type=payload.scenario_type,
        assumptions_json=payload.business.model_dump_json(),
        metrics_json=json.dumps(metrics),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "name": row.name,
        "scenario_type": row.scenario_type,
        "metrics": metrics,
        "business": payload.business.model_dump(),
        "created_at": row.created_at.isoformat(),
    }


@app.get("/api/ventures/{venture_id}/scenarios")
def list_scenarios(venture_id: int, db: Db, principal: Principal) -> list[dict]:
    venture = _owned_venture(db, venture_id, principal)
    rows = db.scalars(
        select(VentureScenario)
        .where(VentureScenario.venture_id == venture.id)
        .order_by(VentureScenario.id.desc())
    ).all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "scenario_type": r.scenario_type,
            "metrics": json.loads(r.metrics_json),
            "business": json.loads(r.assumptions_json),
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@app.post("/api/transactions", status_code=status.HTTP_201_CREATED)
def add_transaction(payload: TransactionCreate, db: Db, principal: Principal) -> dict:
    venture = _owned_venture(db, payload.venture_id, principal)
    row = Transaction(**payload.model_dump())
    db.add(row)
    if payload.transaction_type == "sale" and payload.payment_status == "paid":
        venture.stage = "First Sale Achieved"
    db.commit()
    db.refresh(row)
    all_rows = db.scalars(
        select(Transaction).where(Transaction.venture_id == venture.id)
    ).all()
    analytics = evaluate_transaction_ledger(BusinessInput(**venture.assumptions()), list(all_rows))
    return {
        "id": row.id,
        **payload.model_dump(),
        "analytics": analytics,
    }


@app.get("/api/ventures/{venture_id}/transactions")
def list_transactions(venture_id: int, db: Db, principal: Principal) -> dict:
    venture = _owned_venture(db, venture_id, principal)
    rows = db.scalars(
        select(Transaction)
        .where(Transaction.venture_id == venture_id)
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
    ).all()
    items = [
        {
            "id": row.id,
            "date": row.transaction_date.isoformat(),
            "description": row.description,
            "category": row.category,
            "type": row.transaction_type,
            "amount": row.amount,
            "quantity": row.quantity,
            "status": row.payment_status,
            "notes": row.notes,
        }
        for row in rows
    ]
    analytics = evaluate_transaction_ledger(BusinessInput(**venture.assumptions()), list(rows))
    return {"items": items, **analytics}


@app.delete("/api/transactions/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(transaction_id: int, db: Db, principal: Principal) -> Response:
    row = db.get(Transaction, transaction_id)
    if not row:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Transaction not found.")
    _owned_venture(db, row.venture_id, principal)
    db.delete(row)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post("/api/mentor")
async def mentor(request: MentorRequest, db: Db, principal: Principal) -> dict:
    enforce_rate_limit(f"mentor:{principal.owner_key}", settings.rate_limit_mentor_per_minute)
    rule_answer, evidence, actions = build_rule_based_mentor_reply(
        request.question, request.business
    )
    external = await external_mentor(request.question, evidence)
    provider = external[0] if external else "local-rule-based"
    final_answer = external[1] if external else rule_answer

    if request.venture_id is not None:
        venture = db.get(Venture, request.venture_id)
        if venture and venture.owner_key == principal.owner_key:
            db.add(
                MentorMessage(
                    venture_id=venture.id,
                    role="user",
                    provider="founder",
                    message=request.question,
                    evidence_json="{}",
                )
            )
            db.add(
                MentorMessage(
                    venture_id=venture.id,
                    role="mentor",
                    provider=provider,
                    message=final_answer,
                    evidence_json=json.dumps(evidence),
                )
            )
            db.commit()

    return {
        "provider": provider,
        "answer": final_answer,
        "recommended_actions": actions,
        "evidence": evidence,
        "fallback_used": external is None,
    }


@app.get("/api/ventures/{venture_id}/mentor-history")
def mentor_history(venture_id: int, db: Db, principal: Principal) -> list[dict]:
    venture = _owned_venture(db, venture_id, principal)
    rows = db.scalars(
        select(MentorMessage)
        .where(MentorMessage.venture_id == venture.id)
        .order_by(MentorMessage.id)
    ).all()
    return [
        {
            "id": r.id,
            "role": r.role,
            "provider": r.provider,
            "text": r.message,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows[-40:]
    ]


@app.get("/api/incubator/cohort")
def incubator_cohort(
    db: Db,
    principal: Principal,
    include_demo_cohort: bool = True,
) -> dict:
    can_view_live = principal.is_authenticated and principal.role == "incubator"
    shared_rows = (
        db.scalars(
            select(Venture).where(
                Venture.share_with_incubator.is_(True),
                Venture.owner_key.like("user:%"),
            )
        ).all()
        if can_view_live
        else []
    )

    consented_ventures = []
    for v in shared_rows:
        biz = BusinessInput(**v.assumptions())
        u = calculate_unit_economics(biz)
        saved_ready = db.scalar(
            select(ReadinessAssessment).where(ReadinessAssessment.venture_id == v.id)
        )
        score = saved_ready.score if saved_ready else readiness_score(
            ReadinessInput(business=biz, target_audience_identified=True, hidden_costs_reviewed=True)
        )["score"]
        txs = db.scalars(select(Transaction).where(Transaction.venture_id == v.id)).all()
        has_sale = any(t.transaction_type == "sale" and t.payment_status == "paid" for t in txs)
        sens = sensitivity_analysis(biz)
        risk_lvl = (
            "critical"
            if u["economic_contribution_per_unit"] <= 0
            else "high"
            if u["monthly_economic_profit"] < 0
            else "moderate"
            if score < 70
            else "low"
        )
        consented_ventures.append(
            {
                "id": f"v-{v.id}",
                "name": v.name,
                "founder": v.user.full_name if v.user else "Opted-in Student Founder",
                "category": v.category,
                "stage": v.stage,
                "readiness_score": score,
                "contribution_per_unit": u["economic_contribution_per_unit"],
                "monthly_profit": u["monthly_economic_profit"],
                "first_sale_achieved": has_sale,
                "risk_level": risk_lvl,
                "top_challenge": sens["risks"][0]["assumption"] if sens["risks"] else "Validation pending",
                "is_demo_cohort": False,
            }
        )

    cohort = consented_ventures + (DEMO_INCUBATOR_COHORT if include_demo_cohort else [])
    avg_readiness = (
        round(sum(item["readiness_score"] for item in cohort) / len(cohort), 1)
        if cohort
        else 0.0
    )
    needing_help = [
        item for item in cohort if item["readiness_score"] < 55 or item["risk_level"] in {"critical", "high"}
    ]
    first_sales = sum(1 for item in cohort if item["first_sale_achieved"])

    by_cat: dict[str, int] = {}
    for item in cohort:
        by_cat[item["category"]] = by_cat.get(item["category"], 0) + 1

    return {
        "viewer_role": principal.role,
        "live_access": can_view_live,
        "consented_live_count": len(consented_ventures),
        "demo_cohort_included": include_demo_cohort,
        "summary": {
            "total_ventures": len(cohort),
            "average_readiness_score": avg_readiness,
            "ventures_needing_assistance": len(needing_help),
            "first_sale_milestones_achieved": first_sales,
        },
        "categories": [{"category": k, "count": v} for k, v in by_cat.items()],
        "ventures": cohort,
        "privacy_notice": (
            "Private founder ventures are strictly excluded unless the founder explicitly enables "
            "'Share with Incubator / Mentor' in workspace settings. Live consented ventures are visible only to "
            "signed-in incubator accounts. Demo cohort entries are clearly labelled."
        ),
    }


@app.post("/api/reports/feasibility")
def feasibility_report(business: BusinessInput) -> Response:
    html_doc = build_executive_report_html(business)
    return Response(content=html_doc, media_type="text/html")


@app.post("/api/reports/csv/{kind}")
def csv_report(
    kind: str,
    business: BusinessInput,
    db: Db,
    principal: Principal,
    venture_id: int | None = None,
) -> Response:
    extra_rows = None
    if kind == "transactions" and venture_id is not None:
        venture = _owned_venture(db, venture_id, principal)
        tx_rows = db.scalars(
            select(Transaction).where(Transaction.venture_id == venture.id)
        ).all()
        if tx_rows:
            extra_rows = [
                {
                    "date": r.transaction_date.isoformat(),
                    "description": r.description,
                    "category": r.category,
                    "type": r.transaction_type,
                    "amount": r.amount,
                    "quantity": r.quantity or "",
                    "status": r.payment_status,
                }
                for r in tx_rows
            ]
    try:
        csv_text = generate_csv_export(kind, business, extra_rows=extra_rows)
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc

    safe_slug = "".join(ch if ch.isalnum() else "-" for ch in business.name.lower()).strip("-") or "venture"
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{safe_slug}-{kind}.csv"'},
    )


# ---------------------------------------------------------------------------
# Live Turn-Based Entrepreneurship Simulation Studio (Rewind + Branching)
# ---------------------------------------------------------------------------

def _active_shocks_payload(db: Session) -> list[dict]:
    rows = db.scalars(
        select(CohortShock).where(CohortShock.active.is_(True)).order_by(CohortShock.id.desc())
    ).all()
    return [
        {
            "id": r.id,
            "title": r.title,
            "shock_type": r.shock_type,
            "description": r.description,
            "demand_multiplier": r.demand_multiplier,
            "cost_multiplier": r.cost_multiplier,
            "price_pressure": r.price_pressure,
            "active": r.active,
            "created_by": r.created_by,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


def _owned_sim_session(db: Session, session_id: int, principal: WorkspacePrincipal) -> SimSession:
    row = db.get(SimSession, session_id)
    if not row or row.owner_key != principal.owner_key:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Simulation session not found in this workspace.")
    return row


@app.get("/api/sim/levels")
def sim_levels() -> dict:
    return {
        "items": get_challenge_levels(),
        "micro_loan": {
            "amount": simulation_engine.MICRO_LOAN_AMOUNT,
            "monthly_emi": simulation_engine.MICRO_LOAN_EMI,
            "months": simulation_engine.MICRO_LOAN_MONTHS,
            "annual_pct": simulation_engine.MICRO_LOAN_RATE,
        },
    }


@app.get("/api/sim/sessions")
def list_sim_sessions(db: Db, principal: Principal) -> list[dict]:
    rows = db.scalars(
        select(SimSession)
        .where(SimSession.owner_key == principal.owner_key)
        .order_by(SimSession.id.desc())
    ).all()
    return [
        {
            "id": r.id,
            "title": r.title,
            "mode": r.mode,
            "branch_name": r.branch_name,
            "parent_session_id": r.parent_session_id,
            "branch_from_turn": r.branch_from_turn,
            "current_turn": r.current_turn,
            "max_turns": r.max_turns,
            "status": r.status,
            "scorecard": json.loads(r.scorecard_json or "{}"),
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows[:25]
    ]


@app.post("/api/sim/sessions", status_code=status.HTTP_201_CREATED)
def create_sim_session(payload: SimStartRequest, db: Db, principal: Principal) -> dict:
    enforce_rate_limit(f"sim:{principal.owner_key}", settings.rate_limit_simulation_per_minute)
    if payload.venture_id is not None:
        _owned_venture(db, payload.venture_id, principal)

    state, scorecard = init_simulation_state(payload.business, mode=payload.mode, seed=payload.seed)
    title = f"{payload.business.name} · {state['level_title'].split('·')[-1].strip()}"
    row = SimSession(
        owner_key=principal.owner_key,
        venture_id=payload.venture_id,
        title=title,
        mode=payload.mode,
        branch_name=payload.branch_name,
        parent_session_id=None,
        branch_from_turn=None,
        current_turn=0,
        max_turns=state["max_turns"],
        status=state["status"],
        state_json=json.dumps(state),
        history_json="[]",
        scorecard_json=json.dumps(scorecard),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return serialize_sim_session(
        row.id,
        row.title,
        row.mode,
        row.branch_name,
        row.parent_session_id,
        row.branch_from_turn,
        state,
        [],
        scorecard,
    )


@app.get("/api/sim/sessions/{session_id}")
def get_sim_session(session_id: int, db: Db, principal: Principal) -> dict:
    row = _owned_sim_session(db, session_id, principal)
    state = json.loads(row.state_json)
    history = json.loads(row.history_json)
    scorecard = json.loads(row.scorecard_json)
    return serialize_sim_session(
        row.id,
        row.title,
        row.mode,
        row.branch_name,
        row.parent_session_id,
        row.branch_from_turn,
        state,
        history,
        scorecard,
    )


@app.post("/api/sim/sessions/{session_id}/turn")
def advance_sim_turn(
    session_id: int, payload: SimTurnRequest, db: Db, principal: Principal
) -> dict:
    enforce_rate_limit(f"sim:{principal.owner_key}", settings.rate_limit_simulation_per_minute)
    row = _owned_sim_session(db, session_id, principal)
    state = json.loads(row.state_json)
    history = json.loads(row.history_json)
    shocks = _active_shocks_payload(db)

    try:
        next_state, next_history, scorecard, turn_record = step_simulation(
            state, history, payload, active_shocks=shocks
        )
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc

    row.current_turn = next_state["turn"]
    row.status = next_state["status"]
    row.state_json = json.dumps(next_state)
    row.history_json = json.dumps(next_history)
    row.scorecard_json = json.dumps(scorecard)
    db.commit()
    db.refresh(row)

    serialized = serialize_sim_session(
        row.id,
        row.title,
        row.mode,
        row.branch_name,
        row.parent_session_id,
        row.branch_from_turn,
        next_state,
        next_history,
        scorecard,
    )
    serialized["latest_turn"] = {k: v for k, v in turn_record.items() if k != "state_snapshot"}
    return serialized


@app.post("/api/sim/sessions/{session_id}/branch", status_code=status.HTTP_201_CREATED)
def branch_sim_session(
    session_id: int, payload: SimBranchRequest, db: Db, principal: Principal
) -> dict:
    row = _owned_sim_session(db, session_id, principal)
    history = json.loads(row.history_json)

    if payload.from_turn > len(history):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Cannot rewind to Month {payload.from_turn}; only {len(history)} months completed.",
        )

    if payload.from_turn == 0:
        # Reset back to initial state using first turn's starting assumptions if available
        current_state = json.loads(row.state_json)
        rewound_history: list[dict] = []
        rewound_state = dict(current_state)
        rewound_state["turn"] = 0
        rewound_state["status"] = "active"
        rewound_state["cash"] = rewound_state["starting_cash"]
        rewound_state["cumulative_revenue"] = 0.0
        rewound_state["cumulative_profit"] = 0.0
        rewound_state["receivables_pending"] = 0.0
        rewound_state["debt_balance"] = 0.0
        rewound_state["monthly_emi"] = 0.0
        rewound_state["equity_retained_pct"] = 100.0
        rewound_state["resolved_dilemmas"] = []
        rewound_state["last_post_mortem"] = None
    else:
        rewound_history = history[: payload.from_turn]
        snap = rewound_history[-1].get("state_snapshot")
        if not snap:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Turn snapshot unavailable for branching.")
        rewound_state = dict(snap)
        rewound_state["status"] = "active"

    scorecard = compute_scorecard(rewound_state, rewound_history)
    branch_row = SimSession(
        owner_key=principal.owner_key,
        venture_id=row.venture_id,
        title=row.title,
        mode=row.mode,
        branch_name=payload.branch_name,
        parent_session_id=row.id,
        branch_from_turn=payload.from_turn,
        current_turn=rewound_state["turn"],
        max_turns=row.max_turns,
        status=rewound_state["status"],
        state_json=json.dumps(rewound_state),
        history_json=json.dumps(rewound_history),
        scorecard_json=json.dumps(scorecard),
    )
    db.add(branch_row)
    db.commit()
    db.refresh(branch_row)
    return serialize_sim_session(
        branch_row.id,
        branch_row.title,
        branch_row.mode,
        branch_row.branch_name,
        branch_row.parent_session_id,
        branch_row.branch_from_turn,
        rewound_state,
        rewound_history,
        scorecard,
    )


# ---------------------------------------------------------------------------
# AI Stakeholder Roleplay Studio (Customer / Investor / Supplier)
# ---------------------------------------------------------------------------

@app.get("/api/stakeholder/personas")
def stakeholder_personas() -> dict:
    return {
        "items": [
            {"id": key, **meta}
            for key, meta in STAKEHOLDER_PERSONAS.items()
        ]
    }


@app.post("/api/stakeholder/roleplay")
async def stakeholder_roleplay(
    payload: StakeholderRoleplayRequest, db: Db, principal: Principal
) -> dict:
    enforce_rate_limit(f"mentor:{principal.owner_key}", settings.rate_limit_mentor_per_minute)
    rule_reply, evaluation, evidence = build_stakeholder_roleplay_reply(
        payload.persona,
        payload.message,
        payload.business,
        turn_number=payload.turn_number,
    )
    external = await external_stakeholder_reply(payload.persona, payload.message, evidence)
    provider = external[0] if external else "local-persona-engine"
    final_reply = external[1] if external else rule_reply

    if payload.venture_id is not None:
        venture = db.get(Venture, payload.venture_id)
        if venture and venture.owner_key == principal.owner_key:
            db.add(
                StakeholderMessage(
                    owner_key=principal.owner_key,
                    venture_id=venture.id,
                    persona=payload.persona,
                    role="founder",
                    message=payload.message,
                    evaluation_json="{}",
                )
            )
            db.add(
                StakeholderMessage(
                    owner_key=principal.owner_key,
                    venture_id=venture.id,
                    persona=payload.persona,
                    role="stakeholder",
                    message=final_reply,
                    evaluation_json=json.dumps(evaluation),
                )
            )
            db.commit()

    return {
        "provider": provider,
        "persona": payload.persona,
        "reply": final_reply,
        "evaluation": evaluation,
        "evidence": evidence,
    }


# ---------------------------------------------------------------------------
# Shared-Market Multiplayer Economy Arena
# ---------------------------------------------------------------------------

def _ensure_default_arena(db: Session) -> ArenaRoom:
    room = db.scalar(select(ArenaRoom).where(ArenaRoom.code == "CAMPUS-1"))
    if room:
        return room
    ms, players, hist = build_initial_arena(
        name="Campus Economy Live Arena",
        category="Campus Food & Snacks",
        player_name="Your Founder Team",
        venture_name="Campus Bites",
        base_price=100.0,
        base_unit_cost=62.0,
        max_rounds=8,
    )
    room = ArenaRoom(
        code="CAMPUS-1",
        name="Campus Economy Live Arena",
        category="Campus Food & Snacks",
        current_round=0,
        max_rounds=8,
        market_state_json=json.dumps(ms),
        players_json=json.dumps(players),
        history_json=json.dumps(hist),
    )
    db.add(room)
    try:
        db.commit()
    except IntegrityError:
        # A parallel request created the default room first.
        db.rollback()
        return db.scalars(select(ArenaRoom).where(ArenaRoom.code == "CAMPUS-1")).one()
    db.refresh(room)
    return room


def _serialize_arena(room: ArenaRoom, active_shocks: list[dict]) -> dict:
    return {
        "id": room.id,
        "code": room.code,
        "name": room.name,
        "category": room.category,
        "current_round": room.current_round,
        "max_rounds": room.max_rounds,
        "market_state": json.loads(room.market_state_json),
        "players": json.loads(room.players_json),
        "history": json.loads(room.history_json),
        "active_shocks": active_shocks,
    }


@app.get("/api/arena/rooms")
def list_arena_rooms(db: Db) -> dict:
    _ensure_default_arena(db)
    rooms = db.scalars(select(ArenaRoom).order_by(ArenaRoom.id.desc())).all()
    return {
        "items": [
            {
                "id": r.id,
                "code": r.code,
                "name": r.name,
                "category": r.category,
                "current_round": r.current_round,
                "max_rounds": r.max_rounds,
                "player_count": len(json.loads(r.players_json)),
            }
            for r in rooms[:20]
        ]
    }


@app.post("/api/arena/rooms", status_code=status.HTTP_201_CREATED)
def create_arena_room(payload: ArenaCreateRequest, db: Db, principal: Principal) -> dict:
    enforce_rate_limit(f"arena:{principal.owner_key}", settings.rate_limit_simulation_per_minute)
    code = generate_room_code()
    while db.scalar(select(ArenaRoom).where(ArenaRoom.code == code)):
        code = generate_room_code()

    ms, players, hist = build_initial_arena(
        name=payload.name,
        category=payload.category,
        player_name=payload.player_name,
        venture_name=payload.venture_name,
        base_price=payload.base_price,
        base_unit_cost=payload.base_unit_cost,
        max_rounds=payload.max_rounds,
    )
    room = ArenaRoom(
        code=code,
        name=payload.name,
        category=payload.category,
        current_round=0,
        max_rounds=payload.max_rounds,
        market_state_json=json.dumps(ms),
        players_json=json.dumps(players),
        history_json=json.dumps(hist),
    )
    db.add(room)
    db.commit()
    db.refresh(room)
    return _serialize_arena(room, _active_shocks_payload(db))


@app.get("/api/arena/rooms/{code}")
def get_arena_room(code: str, db: Db) -> dict:
    if code.upper() == "CAMPUS-1":
        _ensure_default_arena(db)
    room = db.scalar(select(ArenaRoom).where(ArenaRoom.code == code.upper()))
    if not room:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Arena room '{code}' not found.")
    return _serialize_arena(room, _active_shocks_payload(db))


@app.post("/api/arena/rooms/{code}/join")
def join_arena_room(code: str, payload: ArenaJoinRequest, db: Db) -> dict:
    room = db.scalar(select(ArenaRoom).where(ArenaRoom.code == code.upper()))
    if not room:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Arena room '{code}' not found.")
    players = json.loads(room.players_json)
    human_count = sum(1 for p in players if not p["is_ai"])
    new_id = f"human-{human_count + 1}"
    players.append(
        {
            "player_id": new_id,
            "player_name": payload.player_name,
            "venture_name": payload.venture_name,
            "is_ai": False,
            "ai_style": None,
            "cash": 12000.0,
            "cumulative_profit": 0.0,
            "cumulative_revenue": 0.0,
            "quality": 64.0,
            "brand": 60.0,
            "market_share_pct": round(100.0 / (len(players) + 1), 1),
            "satisfaction_score": 65.0,
            "sustainability_score": 70.0,
            "multi_score": 65.0,
            "pending_move": None,
        }
    )
    room.players_json = json.dumps(players)
    db.commit()
    db.refresh(room)
    res = _serialize_arena(room, _active_shocks_payload(db))
    res["joined_player_id"] = new_id
    return res


@app.post("/api/arena/rooms/{code}/move")
def play_arena_round(
    code: str, payload: ArenaMoveRequest, db: Db, principal: Principal
) -> dict:
    enforce_rate_limit(f"arena:{principal.owner_key}", settings.rate_limit_simulation_per_minute)
    room = db.scalar(select(ArenaRoom).where(ArenaRoom.code == code.upper()))
    if not room:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Arena room '{code}' not found.")
    if room.current_round >= room.max_rounds:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Arena season completed. Create a new room to play again.")

    ms = json.loads(room.market_state_json)
    players = json.loads(room.players_json)
    history = json.loads(room.history_json)
    shocks = _active_shocks_payload(db)
    next_round = room.current_round + 1

    try:
        next_ms, next_players, next_hist, round_entry = resolve_arena_round(
            ms, players, history, payload, next_round, active_shocks=shocks
        )
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc

    room.current_round = next_round
    room.market_state_json = json.dumps(next_ms)
    room.players_json = json.dumps(next_players)
    room.history_json = json.dumps(next_hist)
    db.commit()
    db.refresh(room)
    res = _serialize_arena(room, shocks)
    res["latest_round"] = round_entry
    return res


# ---------------------------------------------------------------------------
# Instructor / Incubator Market Shock Console & Student Decision Logs
# ---------------------------------------------------------------------------

@app.get("/api/incubator/shocks")
def list_cohort_shocks(db: Db) -> dict:
    rows = db.scalars(select(CohortShock).order_by(CohortShock.id.desc())).all()
    return {
        "items": [
            {
                "id": r.id,
                "title": r.title,
                "shock_type": r.shock_type,
                "description": r.description,
                "demand_multiplier": r.demand_multiplier,
                "cost_multiplier": r.cost_multiplier,
                "price_pressure": r.price_pressure,
                "active": r.active,
                "created_by": r.created_by,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows[:20]
        ]
    }


@app.post("/api/incubator/shocks", status_code=status.HTTP_201_CREATED)
def create_cohort_shock(payload: CohortShockCreate, db: Db, principal: Principal) -> dict:
    creator = principal.full_name if principal.is_authenticated else "Incubator Mentor (Demo)"
    row = CohortShock(
        title=payload.title,
        shock_type=payload.shock_type,
        description=payload.description,
        demand_multiplier=payload.demand_multiplier,
        cost_multiplier=payload.cost_multiplier,
        price_pressure=payload.price_pressure,
        active=True,
        created_by=creator,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "title": row.title,
        "shock_type": row.shock_type,
        "description": row.description,
        "demand_multiplier": row.demand_multiplier,
        "cost_multiplier": row.cost_multiplier,
        "price_pressure": row.price_pressure,
        "active": row.active,
        "created_by": row.created_by,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


@app.patch("/api/incubator/shocks/{shock_id}/toggle")
def toggle_cohort_shock(shock_id: int, db: Db) -> dict:
    row = db.get(CohortShock, shock_id)
    if not row:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cohort shock not found.")
    row.active = not row.active
    db.commit()
    db.refresh(row)
    return {"id": row.id, "active": row.active, "title": row.title}


@app.delete("/api/incubator/shocks/{shock_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_cohort_shock(shock_id: int, db: Db) -> Response:
    row = db.get(CohortShock, shock_id)
    if not row:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cohort shock not found.")
    db.delete(row)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/api/incubator/decision-logs")
def incubator_decision_logs(db: Db, principal: Principal) -> dict:
    can_view_live = principal.is_authenticated and principal.role == "incubator"
    rows = db.scalars(
        select(SimSession)
        .where(
            SimSession.owner_key.like("user:%") if can_view_live else SimSession.owner_key == principal.owner_key
        )
        .order_by(SimSession.updated_at.desc())
    ).all()

    logs = []
    for r in rows[:20]:
        st = json.loads(r.state_json or "{}")
        sc = json.loads(r.scorecard_json or "{}")
        hist = json.loads(r.history_json or "[]")
        last_turn = hist[-1] if hist else None
        logs.append(
            {
                "session_id": r.id,
                "title": r.title,
                "mode": r.mode,
                "branch_name": r.branch_name,
                "turns_completed": r.current_turn,
                "max_turns": r.max_turns,
                "status": r.status,
                "overall_score": sc.get("overall", 50),
                "archetype": sc.get("archetype", "Aspiring Founder"),
                "ending_cash": st.get("cash", 0),
                "equity_retained_pct": st.get("equity_retained_pct", 100),
                "ltv_cac_ratio": st.get("ltv_cac_ratio", 0),
                "dilemmas_resolved": st.get("resolved_dilemmas", [])[-3:],
                "latest_summary": last_turn.get("post_mortem_summary") if last_turn else "Session initialized.",
            }
        )
    return {"items": logs, "live_cohort_scope": can_view_live}


# ---------------------------------------------------------------------------
# Founder Tycoon: fake-money campus business game
# ---------------------------------------------------------------------------

def _owned_tycoon(db: Session, game_id: int, principal: WorkspacePrincipal) -> TycoonGame:
    row = db.get(TycoonGame, game_id)
    if not row or row.owner_key != principal.owner_key:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Game not found in this workspace.")
    return row


def _save_tycoon(db: Session, row: TycoonGame, state: dict) -> dict:
    row.state_json = json.dumps(state)
    row.status = state["status"]
    row.week = state["week"]
    db.commit()
    db.refresh(row)
    return tycoon_engine.serialize(row.id, state)


@app.get("/api/tycoon/strategies")
def tycoon_strategies() -> dict:
    return {"items": strategies.library()}


@app.get("/api/tycoon/archetypes")
def tycoon_archetypes() -> dict:
    return {
        "items": tycoon_engine.archetype_cards(),
        "starting_cash": tycoon_engine.STARTING_CASH,
        "total_weeks": tycoon_engine.TOTAL_WEEKS,
    }


@app.get("/api/tycoon/games")
def list_tycoon_games(db: Db, principal: Principal) -> list[dict]:
    rows = db.scalars(
        select(TycoonGame)
        .where(TycoonGame.owner_key == principal.owner_key)
        .order_by(TycoonGame.updated_at.desc())
    ).all()
    out = []
    for r in rows[:10]:
        st = json.loads(r.state_json)
        out.append(
            {
                "id": r.id,
                "startup_name": r.startup_name,
                "archetype": r.archetype,
                "status": r.status,
                "week": r.week,
                "net_worth": tycoon_engine.net_worth(st),
                "updated_at": r.updated_at.isoformat() if r.updated_at else None,
            }
        )
    return out


@app.post("/api/tycoon/games", status_code=status.HTTP_201_CREATED)
def create_tycoon_game(payload: TycoonNewGame, db: Db, principal: Principal) -> dict:
    enforce_rate_limit(f"tycoon:{principal.owner_key}", settings.rate_limit_simulation_per_minute)
    seed = int(datetime.now(timezone.utc).timestamp()) % 100_000
    state = tycoon_engine.new_game(payload.archetype, payload.startup_name, seed)
    row = TycoonGame(
        owner_key=principal.owner_key,
        startup_name=state["startup_name"],
        archetype=payload.archetype,
        status=state["status"],
        week=state["week"],
        state_json=json.dumps(state),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return tycoon_engine.serialize(row.id, state)


@app.get("/api/tycoon/games/{game_id}")
def get_tycoon_game(game_id: int, db: Db, principal: Principal) -> dict:
    row = _owned_tycoon(db, game_id, principal)
    return tycoon_engine.serialize(row.id, json.loads(row.state_json))


@app.post("/api/tycoon/games/{game_id}/assess")
def assess_tycoon_purchase(game_id: int, payload: TycoonItemRequest, db: Db, principal: Principal) -> dict:
    row = _owned_tycoon(db, game_id, principal)
    try:
        return tycoon_engine.assess(json.loads(row.state_json), payload.item_id)
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc


@app.post("/api/tycoon/games/{game_id}/buy")
def buy_tycoon_item(game_id: int, payload: TycoonItemRequest, db: Db, principal: Principal) -> dict:
    row = _owned_tycoon(db, game_id, principal)
    try:
        state, receipt = tycoon_engine.buy(json.loads(row.state_json), payload.item_id)
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc
    game = _save_tycoon(db, row, state)
    game["receipt"] = receipt
    return game


@app.post("/api/tycoon/games/{game_id}/skip")
def skip_tycoon_item(game_id: int, payload: TycoonItemRequest, db: Db, principal: Principal) -> dict:
    row = _owned_tycoon(db, game_id, principal)
    try:
        state = tycoon_engine.skip(json.loads(row.state_json), payload.item_id)
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc
    return _save_tycoon(db, row, state)


@app.post("/api/tycoon/games/{game_id}/settings")
def update_tycoon_settings(game_id: int, payload: TycoonSettings, db: Db, principal: Principal) -> dict:
    row = _owned_tycoon(db, game_id, principal)
    state = tycoon_engine.update_settings(json.loads(row.state_json), payload.price, payload.par_level)
    return _save_tycoon(db, row, state)


@app.post("/api/tycoon/games/{game_id}/advance")
def advance_tycoon_week(game_id: int, db: Db, principal: Principal) -> dict:
    enforce_rate_limit(f"tycoon:{principal.owner_key}", settings.rate_limit_simulation_per_minute)
    row = _owned_tycoon(db, game_id, principal)
    try:
        state, report = tycoon_engine.advance_week(json.loads(row.state_json))
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc
    game = _save_tycoon(db, row, state)
    game["latest_report"] = report
    return game


frontend_mounted = mount_frontend(app, settings.frontend_dist)
