from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CostKind = Literal["per_unit", "per_order", "percentage", "monthly", "startup"]
UserRole = Literal["founder", "incubator"]
SandboxObjective = Literal[
    "balanced",
    "max_profit",
    "min_risk",
    "min_capital",
    "fastest_recovery",
    "lowest_breakeven",
]


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=5, max_length=160)
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    role: UserRole = "founder"
    institution: str = Field(default="", max_length=160)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Enter a valid email address.")
        return cleaned


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class CostItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=100)
    amount: float = Field(ge=0, le=100_000_000)
    kind: CostKind = "per_unit"
    category: str = Field(default="Other", max_length=60)
    is_cash: bool = True


class BusinessInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(default="Untitled venture", min_length=1, max_length=120)
    description: str = Field(default="", max_length=3000)
    category: str = Field(default="Other", max_length=80)
    business_model: str = Field(default="Product sales", max_length=80)
    target_customers: str = Field(default="College students & local buyers", max_length=200)
    location: str = Field(default="Campus / Local", max_length=120)
    sales_channel: str = Field(default="Direct outreach", max_length=80)
    stage: str = Field(default="Controlled Pilot", max_length=40)
    working_hours_weekly: float = Field(default=14, ge=0, le=120)
    share_with_incubator: bool = False

    selling_price: float = Field(gt=0, le=100_000_000)
    monthly_sales: float = Field(ge=0, le=10_000_000)
    monthly_fixed_costs: float = Field(ge=0, le=1_000_000_000)
    startup_investment: float = Field(default=0, ge=0, le=1_000_000_000)
    available_cash: float = Field(default=0, ge=0, le=1_000_000_000)
    discount_rate: float = Field(default=0, ge=0, le=1)
    refund_rate: float = Field(default=0, ge=0, le=1)
    recoverable_return_rate: float = Field(default=0, ge=0, le=1)
    return_shipping_cost: float = Field(default=0, ge=0, le=1_000_000)
    units_per_order: float = Field(default=1.0, gt=0, le=10_000)
    costs: list[CostItem] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def validate_return_rates(self) -> "BusinessInput":
        if self.recoverable_return_rate > self.refund_rate:
            raise ValueError("recoverable_return_rate cannot exceed refund_rate")
        return self


class VariableRange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    minimum: float
    likely: float
    maximum: float

    @model_validator(mode="after")
    def ordered(self) -> "VariableRange":
        if not self.minimum <= self.likely <= self.maximum:
            raise ValueError("Values must satisfy minimum <= likely <= maximum")
        return self


class MonteCarloRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    business: BusinessInput
    venture_id: int | None = None
    iterations: int = Field(default=5000, ge=100, le=50_000)
    seed: int = Field(default=1602, ge=0)
    variables: dict[str, VariableRange] = Field(default_factory=dict)


class CashFlowRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    available_cash: float = Field(ge=0)
    startup_investment: float = Field(default=0, ge=0)
    monthly_revenue: float = Field(ge=0)
    monthly_cash_expenses: float = Field(ge=0)
    months: int = Field(default=12, ge=1, le=60)
    revenue_growth_rate: float = Field(default=0, ge=-1, le=2)
    payment_delay_months: int = Field(default=0, ge=0, le=12)
    supplier_credit_months: int = Field(default=0, ge=0, le=6)
    one_time_payments: dict[int, float] = Field(default_factory=dict)


class ReadinessChecks(BaseModel):
    model_config = ConfigDict(extra="forbid")

    target_audience_identified: bool = False
    customer_interviews_completed: bool = False
    demand_tested: bool = False
    purchase_commitments: bool = False
    paying_customer: bool = False
    hidden_costs_reviewed: bool = False
    supplier_quotes_collected: bool = False
    recurring_expenses_calculated: bool = False
    mvp_prepared: bool = False
    sales_channel_identified: bool = False
    fulfilment_defined: bool = False
    compliance_checked: bool = False
    sensitivity_completed: bool = False
    contingency_budget: bool = False
    runway_reviewed: bool = False
    mitigation_actions_identified: bool = False


class ReadinessInput(ReadinessChecks):
    business: BusinessInput
    venture_id: int | None = None


class MilestoneUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    completed: bool
    evidence_note: str = Field(default="", max_length=1000)


class ScenarioSaveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    venture_id: int
    name: str = Field(min_length=1, max_length=100)
    scenario_type: str = Field(default="custom", max_length=40)
    business: BusinessInput


class SandboxScenarioInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=100)
    summary: str = Field(default="", max_length=300)
    business: BusinessInput


class SandboxCompareRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    base: BusinessInput
    objective: SandboxObjective = "balanced"
    scenarios: list[SandboxScenarioInput] = Field(default_factory=list, max_length=10)


class CostDiscoveryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: str = Field(default="Other", max_length=80)
    business_model: str = Field(default="Product sales", max_length=80)
    sales_channel: str = Field(default="Direct outreach", max_length=80)
    selling_price: float = Field(default=100, gt=0, le=100_000_000)


class TransactionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    venture_id: int
    transaction_date: date = Field(default_factory=date.today)
    description: str = Field(min_length=1, max_length=200)
    category: str = Field(max_length=80)
    transaction_type: Literal["sale", "expense", "refund", "other_income"]
    amount: float = Field(gt=0, le=1_000_000_000)
    quantity: float | None = Field(default=None, gt=0)
    payment_status: Literal["paid", "pending"] = "paid"
    notes: str = Field(default="", max_length=1000)


class IdeaAnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    idea: str = Field(min_length=10, max_length=3000)
    budget: float | None = Field(default=None, ge=0)
    location: str | None = Field(default=None, max_length=120)
    working_hours_weekly: float | None = Field(default=None, ge=0, le=120)


class MentorRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=2, max_length=1000)
    business: BusinessInput
    venture_id: int | None = None


class VentureConsentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    share_with_incubator: bool


SimMode = Literal["sandbox", "cash_crunch", "pmf_quest", "price_war", "scale_equity"]
FundingAction = Literal["none", "micro_loan", "angel_round", "vc_seed"]
ResearchAction = Literal["none", "customer_interviews", "ab_price_test", "competitor_audit"]
PivotAction = Literal["none", "subscription", "premium_bundle", "b2b_bulk"]
StakeholderPersona = Literal["customer", "investor", "supplier"]


class SimStartRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: SimMode = "sandbox"
    venture_id: int | None = None
    business: BusinessInput
    branch_name: str = Field(default="Main Timeline", min_length=1, max_length=80)
    seed: int = Field(default=1602, ge=0, le=999_999)


class SimTurnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    selling_price: float = Field(gt=0, le=100_000_000)
    marketing_paid_ads: float = Field(default=0, ge=0, le=10_000_000)
    marketing_organic_content: float = Field(default=0, ge=0, le=10_000_000)
    marketing_direct_sales: float = Field(default=0, ge=0, le=10_000_000)
    marketing_partnerships: float = Field(default=0, ge=0, le=10_000_000)
    product_quality_investment: float = Field(default=0, ge=0, le=10_000_000)
    team_hires_delta: int = Field(default=0, ge=-5, le=10)
    funding_action: FundingAction = "none"
    research_action: ResearchAction = "none"
    pivot_action: PivotAction = "none"
    dilemma_choice_id: str | None = Field(default=None, max_length=60)


class SimBranchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    from_turn: int = Field(ge=0, le=60)
    branch_name: str = Field(default="What-If Branch B", min_length=1, max_length=80)


class StakeholderRoleplayRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    persona: StakeholderPersona
    message: str = Field(min_length=2, max_length=1500)
    business: BusinessInput
    venture_id: int | None = None
    turn_number: int = Field(default=1, ge=1, le=50)


class ArenaCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=120)
    category: str = Field(default="Campus Food & Snacks", max_length=80)
    player_name: str = Field(min_length=2, max_length=80)
    venture_name: str = Field(min_length=2, max_length=100)
    base_price: float = Field(default=100.0, gt=0, le=1_000_000)
    base_unit_cost: float = Field(default=62.0, ge=0, le=1_000_000)
    max_rounds: int = Field(default=8, ge=3, le=16)


class ArenaJoinRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    player_name: str = Field(min_length=2, max_length=80)
    venture_name: str = Field(min_length=2, max_length=100)


class ArenaMoveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    player_id: str = Field(min_length=1, max_length=60)
    price: float = Field(gt=0, le=1_000_000)
    ad_spend: float = Field(default=1200.0, ge=0, le=10_000_000)
    quality_spend: float = Field(default=600.0, ge=0, le=10_000_000)
    channel: Literal["direct", "pickup_hub", "marketplace", "campus_ambassador"] = "direct"


class TycoonNewGame(BaseModel):
    model_config = ConfigDict(extra="forbid")

    archetype: Literal["chai_cart", "merch_studio", "phone_kiosk"]
    startup_name: str = Field(default="", max_length=100)


class TycoonItemRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    item_id: str = Field(min_length=1, max_length=40)


class TycoonSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    price: float | None = Field(default=None, gt=0, le=100_000)
    par_level: int | None = Field(default=None, ge=0, le=2_000)


class CohortShockCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=3, max_length=140)
    shock_type: Literal["inflation", "demand_dip", "fest_surge", "fee_hike", "competitor_entry", "custom"] = "custom"
    description: str = Field(default="", max_length=600)
    demand_multiplier: float = Field(default=1.0, ge=0.3, le=2.5)
    cost_multiplier: float = Field(default=1.0, ge=0.5, le=2.5)
    price_pressure: float = Field(default=0.0, ge=-0.4, le=0.4)
