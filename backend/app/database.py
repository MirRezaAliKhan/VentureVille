from __future__ import annotations

import json
import os
from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker
from sqlalchemy.pool import NullPool

from .config import get_settings


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


DATABASE_URL = get_settings().database_url
IS_SQLITE = DATABASE_URL.startswith("sqlite")
# Serverless (Vercel) must not keep pooled connections across freezes.
_engine_kwargs: dict = {"pool_pre_ping": True}
if IS_SQLITE:
    _engine_kwargs["connect_args"] = {"check_same_thread": False, "timeout": 15}
elif os.getenv("VERCEL"):
    _engine_kwargs["poolclass"] = NullPool
engine = create_engine(DATABASE_URL, **_engine_kwargs)

if IS_SQLITE:

    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_connection, _record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA busy_timeout=15000")
        cursor.close()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(260))
    role: Mapped[str] = mapped_column(String(30), default="founder", index=True)
    institution: Mapped[str] = mapped_column(String(160), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    ventures: Mapped[list["Venture"]] = relationship(back_populates="user")


class Venture(Base):
    __tablename__ = "ventures"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    owner_key: Mapped[str] = mapped_column(String(80), default="demo", index=True)
    name: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(80), default="Other")
    description: Mapped[str] = mapped_column(Text, default="")
    stage: Mapped[str] = mapped_column(String(40), default="Controlled Pilot")
    location: Mapped[str] = mapped_column(String(120), default="Campus / Local")
    sales_channel: Mapped[str] = mapped_column(String(80), default="Direct outreach")
    share_with_incubator: Mapped[bool] = mapped_column(Boolean, default=False)
    assumptions_json: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )

    user: Mapped[User | None] = relationship(back_populates="ventures")
    transactions: Mapped[list["Transaction"]] = relationship(
        back_populates="venture", cascade="all, delete-orphan"
    )
    scenarios: Mapped[list["VentureScenario"]] = relationship(
        back_populates="venture", cascade="all, delete-orphan"
    )
    milestones: Mapped[list["Milestone"]] = relationship(
        back_populates="venture", cascade="all, delete-orphan"
    )
    mentor_messages: Mapped[list["MentorMessage"]] = relationship(
        back_populates="venture", cascade="all, delete-orphan"
    )
    readiness_assessment: Mapped["ReadinessAssessment | None"] = relationship(
        back_populates="venture", cascade="all, delete-orphan", uselist=False
    )

    def assumptions(self) -> dict:
        return json.loads(self.assumptions_json)


class VentureScenario(Base):
    __tablename__ = "venture_scenarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    venture_id: Mapped[int] = mapped_column(ForeignKey("ventures.id"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    scenario_type: Mapped[str] = mapped_column(String(40), default="custom")
    assumptions_json: Mapped[str] = mapped_column(Text)
    metrics_json: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    venture: Mapped[Venture] = relationship(back_populates="scenarios")


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    venture_id: Mapped[int | None] = mapped_column(ForeignKey("ventures.id"), nullable=True, index=True)
    owner_key: Mapped[str] = mapped_column(String(80), default="demo", index=True)
    run_type: Mapped[str] = mapped_column(String(40), default="monte_carlo")
    seed: Mapped[int] = mapped_column(Integer, default=1602)
    iterations: Mapped[int] = mapped_column(Integer, default=5000)
    parameters_json: Mapped[str] = mapped_column(Text, default="{}")
    results_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class ReadinessAssessment(Base):
    __tablename__ = "readiness_assessments"

    id: Mapped[int] = mapped_column(primary_key=True)
    venture_id: Mapped[int] = mapped_column(ForeignKey("ventures.id"), unique=True, index=True)
    checks_json: Mapped[str] = mapped_column(Text, default="{}")
    score: Mapped[int] = mapped_column(Integer, default=0)
    classification: Mapped[str] = mapped_column(String(60), default="Not ready")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )

    venture: Mapped[Venture] = relationship(back_populates="readiness_assessment")


class Milestone(Base):
    __tablename__ = "milestones"

    id: Mapped[int] = mapped_column(primary_key=True)
    venture_id: Mapped[int] = mapped_column(ForeignKey("ventures.id"), index=True)
    step_order: Mapped[int] = mapped_column(Integer)
    day_target: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(60))
    priority: Mapped[str] = mapped_column(String(20), default="high")
    estimated_cost: Mapped[float] = mapped_column(Float, default=0.0)
    completed: Mapped[bool] = mapped_column(Boolean, default=False)
    evidence_note: Mapped[str] = mapped_column(Text, default="")
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    venture: Mapped[Venture] = relationship(back_populates="milestones")


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[int] = mapped_column(primary_key=True)
    venture_id: Mapped[int] = mapped_column(ForeignKey("ventures.id"), index=True)
    transaction_date: Mapped[date] = mapped_column(Date)
    description: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(80))
    transaction_type: Mapped[str] = mapped_column(String(30))
    amount: Mapped[float] = mapped_column(Float)
    quantity: Mapped[float | None] = mapped_column(Float, nullable=True)
    payment_status: Mapped[str] = mapped_column(String(20), default="paid")
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    venture: Mapped[Venture] = relationship(back_populates="transactions")


class MentorMessage(Base):
    __tablename__ = "mentor_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    venture_id: Mapped[int] = mapped_column(ForeignKey("ventures.id"), index=True)
    role: Mapped[str] = mapped_column(String(20))
    provider: Mapped[str] = mapped_column(String(40), default="local-rule-based")
    message: Mapped[str] = mapped_column(Text)
    evidence_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    venture: Mapped[Venture] = relationship(back_populates="mentor_messages")


class SimSession(Base):
    __tablename__ = "sim_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_key: Mapped[str] = mapped_column(String(80), default="demo", index=True)
    venture_id: Mapped[int | None] = mapped_column(ForeignKey("ventures.id"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(160))
    mode: Mapped[str] = mapped_column(String(40), default="sandbox")
    branch_name: Mapped[str] = mapped_column(String(80), default="Main Timeline")
    parent_session_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    branch_from_turn: Mapped[int | None] = mapped_column(Integer, nullable=True)
    current_turn: Mapped[int] = mapped_column(Integer, default=0)
    max_turns: Mapped[int] = mapped_column(Integer, default=12)
    status: Mapped[str] = mapped_column(String(30), default="active")
    state_json: Mapped[str] = mapped_column(Text, default="{}")
    history_json: Mapped[str] = mapped_column(Text, default="[]")
    scorecard_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )


class ArenaRoom(Base):
    __tablename__ = "arena_rooms"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(24), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(80), default="Campus Food & Snacks")
    current_round: Mapped[int] = mapped_column(Integer, default=0)
    max_rounds: Mapped[int] = mapped_column(Integer, default=8)
    market_state_json: Mapped[str] = mapped_column(Text, default="{}")
    players_json: Mapped[str] = mapped_column(Text, default="[]")
    history_json: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )


class CohortShock(Base):
    __tablename__ = "cohort_shocks"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(140))
    shock_type: Mapped[str] = mapped_column(String(40), default="custom")
    description: Mapped[str] = mapped_column(Text, default="")
    demand_multiplier: Mapped[float] = mapped_column(Float, default=1.0)
    cost_multiplier: Mapped[float] = mapped_column(Float, default=1.0)
    price_pressure: Mapped[float] = mapped_column(Float, default=0.0)
    active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    created_by: Mapped[str] = mapped_column(String(120), default="Incubator Mentor")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class TycoonGame(Base):
    __tablename__ = "tycoon_games"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_key: Mapped[str] = mapped_column(String(80), default="demo", index=True)
    startup_name: Mapped[str] = mapped_column(String(100))
    archetype: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(20), default="active")
    week: Mapped[int] = mapped_column(Integer, default=1)
    state_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )


class StakeholderMessage(Base):
    __tablename__ = "stakeholder_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_key: Mapped[str] = mapped_column(String(80), default="demo", index=True)
    venture_id: Mapped[int | None] = mapped_column(ForeignKey("ventures.id"), nullable=True, index=True)
    persona: Mapped[str] = mapped_column(String(30), index=True)
    role: Mapped[str] = mapped_column(String(20))
    message: Mapped[str] = mapped_column(Text)
    evaluation_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


def _migrate_sqlite_columns() -> None:
    if not IS_SQLITE:
        return

    expected_columns: dict[str, list[tuple[str, str]]] = {
        "ventures": [
            ("user_id", "INTEGER"),
            ("stage", "VARCHAR(40) DEFAULT 'Controlled Pilot'"),
            ("location", "VARCHAR(120) DEFAULT 'Campus / Local'"),
            ("sales_channel", "VARCHAR(80) DEFAULT 'Direct outreach'"),
            ("share_with_incubator", "BOOLEAN DEFAULT 0"),
        ],
        "transactions": [
            ("created_at", "DATETIME"),
        ],
    }

    with engine.begin() as conn:
        for table_name, additions in expected_columns.items():
            existing = {
                row[1]
                for row in conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
            }
            if not existing:
                continue
            for col_name, col_ddl in additions:
                if col_name not in existing:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_ddl}"))


def initialize_database() -> None:
    Base.metadata.create_all(engine)
    _migrate_sqlite_columns()
