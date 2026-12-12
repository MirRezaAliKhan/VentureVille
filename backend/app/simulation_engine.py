from __future__ import annotations

import copy
import math
from typing import Any

from . import benchmarks
from .financial import calculate_unit_economics
from .schemas import BusinessInput, SimMode, SimTurnRequest

MICRO_LOAN_AMOUNT = 15_000.0
MICRO_LOAN_MONTHS = 10
MICRO_LOAN_RATE = benchmarks.loan_annual_rate()["annual_pct"]
MICRO_LOAN_EMI = float(round(benchmarks.instalment(MICRO_LOAN_AMOUNT, MICRO_LOAN_RATE, MICRO_LOAN_MONTHS, 12)))

CHALLENGE_LEVELS: list[dict[str, Any]] = [
    {
        "mode": "cash_crunch",
        "level": 1,
        "title": "Level 1 · Survive a 3-Month Cash Crunch",
        "badge": "Cash Flow & Working Capital",
        "max_turns": 6,
        "difficulty": "Beginner",
        "goal_summary": "Keep ending cash positive every month for 6 months while surviving delayed collections and tight runway.",
        "starting_cash_factor": 0.65,
        "collection_delay_fraction": 0.35,
        "competitor_aggressiveness": 0.35,
        "initial_churn": 0.14,
        "initial_quality": 64.0,
    },
    {
        "mode": "pmf_quest",
        "level": 2,
        "title": "Level 2 · Find Product-Market Fit",
        "badge": "Imperfect Info & Validation",
        "max_turns": 8,
        "difficulty": "Intermediate",
        "goal_summary": "Uncover hidden buyer willingness-to-pay via research, cut monthly churn below 10%, and achieve LTV:CAC >= 3.0x.",
        "starting_cash_factor": 1.0,
        "collection_delay_fraction": 0.12,
        "competitor_aggressiveness": 0.45,
        "initial_churn": 0.24,
        "initial_quality": 52.0,
    },
    {
        "mode": "price_war",
        "level": 3,
        "title": "Level 3 · Defend Against a Price War",
        "badge": "Competitive Strategy & Positioning",
        "max_turns": 8,
        "difficulty": "Advanced",
        "goal_summary": "An aggressive rival slashes prices by 25%. Protect contribution margins and market share without racing to bankruptcy.",
        "starting_cash_factor": 1.15,
        "collection_delay_fraction": 0.10,
        "competitor_aggressiveness": 0.85,
        "initial_churn": 0.16,
        "initial_quality": 66.0,
    },
    {
        "mode": "scale_equity",
        "level": 4,
        "title": "Level 4 · Scale Without Burnout or Over-Dilution",
        "badge": "Hiring, Ops & Funding Trade-Offs",
        "max_turns": 12,
        "difficulty": "Founder Boss",
        "goal_summary": "Grow revenue 2x while keeping founder burnout < 70%, equity >= 70%, and positive operating cash flow.",
        "starting_cash_factor": 1.25,
        "collection_delay_fraction": 0.15,
        "competitor_aggressiveness": 0.60,
        "initial_churn": 0.15,
        "initial_quality": 68.0,
    },
    {
        "mode": "sandbox",
        "level": 5,
        "title": "Open Sandbox · Full 12-Month Venture Simulator",
        "badge": "Your Live Venture",
        "max_turns": 12,
        "difficulty": "Open-Ended",
        "goal_summary": "Run your active venture month-by-month with dynamic seasonality, dilemmas, funding choices, and branching timelines.",
        "starting_cash_factor": 1.0,
        "collection_delay_fraction": 0.10,
        "competitor_aggressiveness": 0.50,
        "initial_churn": 0.15,
        "initial_quality": 65.0,
    },
]

SEASONALITY_CYCLE: list[tuple[str, float]] = [
    ("Semester Kickoff", 1.06),
    ("Regular Campus Month", 1.00),
    ("Mid-Sem Exam Lull", 0.80),
    ("Cultural Fest Surge", 1.28),
    ("Post-Fest Normalization", 0.96),
    ("Final Exam Dip", 0.78),
    ("Summer / Break Slowdown", 0.84),
    ("Freshers Orientation Boom", 1.24),
    ("Steady Demand", 1.02),
    ("Diwali / Holiday Peak", 1.26),
    ("Project Deadlines Lull", 0.88),
    ("Year-End Campus Rush", 1.16),
]

DILEMMA_DECK: list[dict[str, Any]] = [
    {
        "id": "bulk_club_order",
        "title": "Campus Fest Bulk Order Dilemma",
        "category": "Pricing & Cash Flow",
        "prompt": "The Student Council wants 140 units for TechFest next week, but demands a 22% bulk discount AND 30-day credit payment.",
        "choices": [
            {
                "id": "accept_terms",
                "label": "Accept discount + 30-day credit",
                "tradeoff": "+45% volume boost, thinner margin, receivables delayed 1 month.",
                "effects": {"demand_bonus": 0.35, "price_mod": -0.10, "cash_delay_add": 0.25, "brand_delta": 6, "burnout_delta": 8},
            },
            {
                "id": "counter_advance",
                "label": "Counter: 12% discount with 50% upfront UPI",
                "tradeoff": "+20% volume, protects cash flow and brand authority.",
                "effects": {"demand_bonus": 0.18, "price_mod": -0.05, "cash_delay_add": -0.05, "brand_delta": 8, "burnout_delta": 4},
            },
            {
                "id": "decline_focus_margin",
                "label": "Decline & focus on full-price repeat buyers",
                "tradeoff": "Zero cash strain, higher margin, slightly slower growth.",
                "effects": {"demand_bonus": 0.0, "price_mod": 0.0, "cash_delay_add": 0.0, "brand_delta": 2, "burnout_delta": -3},
            },
        ],
    },
    {
        "id": "rival_price_slash",
        "title": "Competitor Slashes Prices by 25%",
        "category": "Competitive Strategy",
        "prompt": "A rival team in the next hostel just launched aggressive flyers cutting prices 25% below yours to steal your core buyers.",
        "choices": [
            {
                "id": "match_price",
                "label": "Match their price cut immediately",
                "tradeoff": "Defends volume short-term, severely compresses unit contribution.",
                "effects": {"demand_bonus": 0.12, "price_mod": -0.18, "brand_delta": -3, "quality_delta": -2},
            },
            {
                "id": "value_bundle",
                "label": "Hold price & add a low-cost loyalty perk/bundle",
                "tradeoff": "Small cost bump (+₹4/u), preserves margin, boosts retention.",
                "effects": {"demand_bonus": 0.06, "unit_cost_delta": 4.0, "churn_delta": -0.04, "brand_delta": 9},
            },
            {
                "id": "niche_premium",
                "label": "Reposition on reliability, hygiene & speed",
                "tradeoff": "Minor short-term volume dip, builds durable high-LTV brand.",
                "effects": {"demand_bonus": -0.06, "quality_delta": 6, "churn_delta": -0.05, "brand_delta": 10},
            },
        ],
    },
    {
        "id": "supplier_cost_spike",
        "title": "Supplier Raw Material Spike (+20%)",
        "category": "Supply Chain & Unit Economics",
        "prompt": "Your primary supplier blames wholesale inflation and raises input prices 20% effective immediately.",
        "choices": [
            {
                "id": "absorb_cost",
                "label": "Absorb the full hike to keep buyers happy",
                "tradeoff": "Maintains volume, cuts contribution per unit.",
                "effects": {"unit_cost_mult": 1.18, "brand_delta": 3},
            },
            {
                "id": "switch_supplier",
                "label": "Spend ₹1,200 qualifying 2 backup wholesale suppliers",
                "tradeoff": "One-time search cost, caps hike to +4% permanently.",
                "effects": {"cash_delta": -1200.0, "unit_cost_mult": 1.04, "quality_delta": 2, "burnout_delta": 5},
            },
            {
                "id": "pass_through",
                "label": "Raise price 8% + communicate quality commitment",
                "tradeoff": "Protects margin; minor temporary churn bump.",
                "effects": {"unit_cost_mult": 1.15, "price_mod": 0.08, "churn_delta": 0.02, "brand_delta": 1},
            },
        ],
    },
    {
        "id": "viral_capacity_crunch",
        "title": "Campus Reel Goes Viral (2x Demand Spike)",
        "category": "Operations & Fulfilment",
        "prompt": "A student creator's review hit 45k views overnight! Orders are surging way beyond your normal fulfilment capacity.",
        "choices": [
            {
                "id": "overwork_fulfill_all",
                "label": "Pull all-nighters to fulfil every single order",
                "tradeoff": "Huge revenue spike, severe burnout (+18) and quality slip.",
                "effects": {"demand_bonus": 0.55, "burnout_delta": 18, "quality_delta": -7, "morale_delta": -10},
            },
            {
                "id": "cap_waitlist",
                "label": "Cap daily batches & open a prepaid waitlist",
                "tradeoff": "Steady +25% sales, zero quality drop, builds scarcity trust.",
                "effects": {"demand_bonus": 0.25, "brand_delta": 10, "quality_delta": 3, "churn_delta": -0.03},
            },
            {
                "id": "temp_helpers",
                "label": "Hire 2 temporary campus helpers for ₹2,200",
                "tradeoff": "Captures +42% surge safely with healthy morale.",
                "effects": {"demand_bonus": 0.42, "cash_delta": -2200.0, "capacity_bonus": 140, "morale_delta": 4},
            },
        ],
    },
    {
        "id": "quality_refund_crisis",
        "title": "Batch Defect & Group Chat Complaint",
        "category": "Customer Trust & Churn",
        "prompt": "12 orders went out late with damaged packaging and a buyer posted a complaint in the main hostel WhatsApp group.",
        "choices": [
            {
                "id": "instant_refund_apology",
                "label": "Issue instant refunds + free replacement voucher (₹1,500)",
                "tradeoff": "Immediate cash hit, turns detractors into loyal advocates.",
                "effects": {"cash_delta": -1500.0, "brand_delta": 11, "churn_delta": -0.04, "quality_delta": 4},
            },
            {
                "id": "partial_credit",
                "label": "Offer 25% credit on next order only",
                "tradeoff": "Low immediate cost, moderate brand recovery.",
                "effects": {"cash_delta": -400.0, "brand_delta": -2, "churn_delta": 0.02},
            },
            {
                "id": "ignore_complaint",
                "label": "Treat it as an isolated incident and move on",
                "tradeoff": "Saves cash today, damages trust and spikes churn.",
                "effects": {"brand_delta": -14, "churn_delta": 0.08, "demand_bonus": -0.12},
            },
        ],
    },
    {
        "id": "angel_term_sheet",
        "title": "Alumni Angel Offers ₹35,000 for 18% Equity",
        "category": "Funding & Governance",
        "prompt": "An alumni founder loves your traction and offers ₹35,000 cash + mentorship, asking for 18% equity and aggressive monthly growth targets.",
        "choices": [
            {
                "id": "accept_angel_offer",
                "label": "Accept ₹35,000 for 18% equity",
                "tradeoff": "Instant war chest, dilutes equity 18%, adds investor growth pressure.",
                "effects": {"cash_delta": 35000.0, "equity_delta": -18.0, "investor_pressure_delta": 25, "brand_delta": 6},
            },
            {
                "id": "negotiate_milestone",
                "label": "Negotiate ₹20,000 for 8% equity with mentor KPIs",
                "tradeoff": "Balanced capital without over-dilution.",
                "effects": {"cash_delta": 20000.0, "equity_delta": -8.0, "investor_pressure_delta": 12, "brand_delta": 5},
            },
            {
                "id": "stay_bootstrapped",
                "label": "Decline politely & stay 100% bootstrapped",
                "tradeoff": "Full ownership and low pressure; growth funded by cash flow.",
                "effects": {"investor_pressure_delta": -5, "morale_delta": 4},
            },
        ],
    },
    {
        "id": "team_burnout_warning",
        "title": "Exam Week Staffing Crunch",
        "category": "Team & Operations",
        "prompt": "Mid-semester exams start Monday. Your helpers are stressed and asking for lighter shifts right as fulfilment work piles up.",
        "choices": [
            {
                "id": "flexible_shifts",
                "label": "Give flexible study shifts + ₹1,000 exam-week bonus",
                "tradeoff": "Small cash cost, jumps morale +14 and reduces burnout.",
                "effects": {"cash_delta": -1000.0, "morale_delta": 14, "burnout_delta": -12, "quality_delta": 3},
            },
            {
                "id": "push_through",
                "label": "Insist on normal hours to protect revenue",
                "tradeoff": "Saves cash, hurts morale (-15) and raises error/churn rate.",
                "effects": {"morale_delta": -15, "burnout_delta": 12, "churn_delta": 0.04},
            },
            {
                "id": "scheduled_batch_days",
                "label": "Switch to 3 fixed delivery days/week during exams",
                "tradeoff": "Slight demand dip (-8%), slashes burnout and keeps unit margin high.",
                "effects": {"demand_bonus": -0.08, "burnout_delta": -14, "morale_delta": 8},
            },
        ],
    },
    {
        "id": "exclusive_campus_deal",
        "title": "Hostel Canteen Exclusive Shelf Offer",
        "category": "Distribution & Channels",
        "prompt": "The hostel canteen manager offers prime counter placement for a ₹3,000/mo shelf fee + 10% commission, giving access to 500 daily walkers.",
        "choices": [
            {
                "id": "take_shelf_deal",
                "label": "Sign the canteen counter deal",
                "tradeoff": "Strong recurring demand boost (+28%), adds ₹3,000 fixed + margin fee.",
                "effects": {"demand_bonus": 0.28, "cash_delta": -3000.0, "brand_delta": 8, "unit_cost_delta": 5.0},
            },
            {
                "id": "pilot_commission_only",
                "label": "Propose a 2-week commission-only pilot (zero upfront fee)",
                "tradeoff": "Zero fixed risk, +16% volume boost with clean unit test.",
                "effects": {"demand_bonus": 0.16, "brand_delta": 5, "unit_cost_delta": 4.0},
            },
            {
                "id": "stay_direct_whatsapp",
                "label": "Stay direct-to-customer & own the buyer relationship",
                "tradeoff": "Keep 100% margin & buyer data; rely on own GTM channels.",
                "effects": {"brand_delta": 3, "churn_delta": -0.02},
            },
        ],
    },
]

MICRO_LESSON_LIBRARY: dict[str, dict[str, str]] = {
    "cash_vs_profit": {
        "id": "cash_vs_profit",
        "title": "Why Profitable Businesses Still Go Bankrupt",
        "concept": "Cash Flow vs. Accounting Profit",
        "formula": "Ending Cash = Opening Cash + Cash Collected - Cash Paid - Debt EMI",
        "explanation": "Profit records sales when earned, not when cash hits your bank. Payment delays, upfront stock, and fixed costs can drain your bank balance even when unit margins look healthy.",
        "actionable_tip": "Collect UPI advances or shorten credit cycles before increasing order volume.",
    },
    "ltv_cac_churn": {
        "id": "ltv_cac_churn",
        "title": "The Leaky Bucket: Fix Churn Before Scaling Ads",
        "concept": "LTV : CAC & Monthly Churn",
        "formula": "LTV = Contribution per Customer / Monthly Churn Rate · Target LTV:CAC >= 3.0x",
        "explanation": "When churn is high, customers leave faster than they pay back what you spent to acquire them. Pouring paid ad budget into a leaky product magnifies losses.",
        "actionable_tip": "Invest in product quality or customer interviews first to push churn below 10%, then scale paid acquisition.",
    },
    "diminishing_ad_returns": {
        "id": "diminishing_ad_returns",
        "title": "Paid Ads Hit Diminishing Returns",
        "concept": "Marginal CAC Curve",
        "formula": "Acquired Users ∝ √(Paid Ad Spend) in saturated local markets",
        "explanation": "Your first ₹1,000 of ads reaches eager buyers; your fifth ₹1,000 bids against yourself on colder audiences, driving blended CAC up sharply.",
        "actionable_tip": "Diversify into compounding organic content, direct campus outreach, and referral partnerships.",
    },
    "capacity_burnout": {
        "id": "capacity_burnout",
        "title": "Growth Without Capacity Breaks Quality",
        "concept": "Operational Bottlenecks & Founder Burnout",
        "formula": "Utilization = Demand / (Base Capacity + Helpers × Helper Capacity)",
        "explanation": "Running above 100% capacity causes missed orders, late deliveries, rising churn, and founder burnout—destroying the exact demand you worked hard to create.",
        "actionable_tip": "Hire part-time fulfilment help or use prepaid batch caps before demand exceeds capacity.",
    },
    "equity_vs_debt": {
        "id": "equity_vs_debt",
        "title": "Equity Dilution vs. Debt Obligations",
        "concept": "Capital Structure Trade-Offs",
        "formula": "Founder Value = Valuation × Equity Retained %",
        "explanation": "Loans preserve 100% ownership but add mandatory monthly EMI payments that hurt runway in slow months. Equity avoids debt payments but permanently dilutes ownership and adds investor growth pressure.",
        "actionable_tip": "Only raise external capital once unit economics are positive and you have a repeatable growth channel.",
    },
    "imperfect_info": {
        "id": "imperfect_info",
        "title": "Validate Before Guessing Market Pricing",
        "concept": "Information Value & Customer Discovery",
        "formula": "Value of Research > Cost of Wrong Price × Unsold Volume",
        "explanation": "Real markets never hand founders a spreadsheet of true demand elasticity. Small, cheap experiments (customer interviews, A/B price tests) prevent expensive mistakes.",
        "actionable_tip": "Run Customer Interviews or an A/B Price Test early to reveal true willingness-to-pay and optimal price bands.",
    },
    "price_war_positioning": {
        "id": "price_war_positioning",
        "title": "Don't Fight a Price War on Commodity Terms",
        "concept": "Contribution Margin Defense",
        "formula": "Break-Even Volume = Fixed Costs / (Price - Variable Cost)",
        "explanation": "A 20% price cut often destroys 50%+ of your contribution margin, requiring more than double the sales just to earn the same profit.",
        "actionable_tip": "Defend with quality, loyalty bundles, pickup convenience, or a subscription pivot rather than blind discounting.",
    },
}


def get_challenge_levels() -> list[dict[str, Any]]:
    return CHALLENGE_LEVELS


def _level_config(mode: SimMode) -> dict[str, Any]:
    for lvl in CHALLENGE_LEVELS:
        if lvl["mode"] == mode:
            return lvl
    return CHALLENGE_LEVELS[-1]


def _money(val: float) -> float:
    return round(float(val), 2)


def _clamp(val: float, low: float, high: float) -> float:
    return max(low, min(high, val))


def init_simulation_state(
    business: BusinessInput,
    mode: SimMode = "sandbox",
    seed: int = 1602,
) -> tuple[dict[str, Any], dict[str, Any]]:
    cfg = _level_config(mode)
    unit = calculate_unit_economics(business)

    base_price = float(business.selling_price)
    base_demand = max(40.0, float(business.monthly_sales))
    base_unit_cost = max(5.0, float(unit["cash_variable_cost_per_unit"]))
    base_fixed = max(500.0, float(unit["monthly_cash_fixed_costs"]))
    starting_cash = max(
        2500.0,
        float(business.available_cash or 5000.0) * float(cfg["starting_cash_factor"]),
    )
    if mode == "cash_crunch":
        starting_cash = max(2000.0, min(starting_cash, base_fixed * 0.75))

    # Deterministic hidden market truths (imperfect information)
    offset = ((seed % 17) - 8) / 100.0  # -0.08 to +0.08
    true_optimal_price = round(base_price * (1.08 + offset), 2)
    if mode == "pmf_quest":
        true_optimal_price = round(base_price * 1.14, 2)
    price_elasticity = 1.45 if mode != "price_war" else 1.85

    base_capacity = max(120.0, round(base_demand * (1.15 if mode != "scale_equity" else 0.95)))
    initial_customers = max(20, int(round(base_demand * 0.45)))

    first_dilemma = DILEMMA_DECK[0 if mode != "price_war" else 1]

    state: dict[str, Any] = {
        "mode": mode,
        "level_title": cfg["title"],
        "goal_summary": cfg["goal_summary"],
        "seed": seed,
        "turn": 0,
        "max_turns": cfg["max_turns"],
        "status": "active",
        "venture_name": business.name,
        "category": business.category,
        "business_model": business.business_model,
        # Visible financial & operational state
        "cash": _money(starting_cash),
        "starting_cash": _money(starting_cash),
        "receivables_pending": 0.0,
        "cumulative_revenue": 0.0,
        "cumulative_profit": 0.0,
        "selling_price": _money(base_price),
        "unit_variable_cost": _money(base_unit_cost),
        "base_fixed_costs": _money(base_fixed),
        "collection_delay_fraction": float(cfg["collection_delay_fraction"]),
        # Customers & SaaS / repeat metrics
        "active_customers": initial_customers,
        "monthly_churn_rate": float(cfg["initial_churn"]),
        "ltv": 0.0,
        "cac": 0.0,
        "ltv_cac_ratio": 0.0,
        # Operations & team
        "team_helpers": 0,
        "helper_monthly_salary": round(max(1800.0, base_fixed * 0.32), 2),
        "base_capacity": base_capacity,
        "capacity_per_helper": round(max(90.0, base_demand * 0.45)),
        "product_quality": float(cfg["initial_quality"]),
        "brand_trust": 58.0,
        "organic_equity": 10.0,
        "morale": 78.0,
        "burnout": 28.0,
        # Funding & governance
        "equity_retained_pct": 100.0,
        "debt_balance": 0.0,
        "monthly_emi": 0.0,
        "investor_pressure": 0.0,
        "funding_rounds_taken": [],
        "active_pivot": "none",
        # Competitor & dynamic market state
        "competitor_price": _money(base_price * (0.78 if mode == "price_war" else 0.98)),
        "competitor_aggressiveness": float(cfg["competitor_aggressiveness"]),
        # Hidden parameters (revealed via market research)
        "hidden_market": {
            "true_optimal_price": true_optimal_price,
            "price_elasticity": price_elasticity,
            "market_demand_ceiling": round(base_demand * 2.4),
            "competitor_floor_price": _money(base_unit_cost * 1.12),
        },
        "research_unlocked": {
            "customer_interviews": False,
            "ab_price_test": False,
            "competitor_audit": False,
        },
        "active_dilemma": first_dilemma,
        "resolved_dilemmas": [],
        "triggered_lessons": ["imperfect_info"],
        "last_post_mortem": None,
        "valuation_estimate": _money(starting_cash * 1.5),
    }

    scorecard = compute_scorecard(state, [])
    return state, scorecard


def _public_market_intel(state: dict[str, Any]) -> dict[str, Any]:
    unlocked = state["research_unlocked"]
    hidden = state["hidden_market"]
    next_season_name, next_season_mult = SEASONALITY_CYCLE[state["turn"] % len(SEASONALITY_CYCLE)]
    return {
        "next_month_season": next_season_name,
        "seasonality_multiplier": next_season_mult,
        "competitor_price": state["competitor_price"],
        "willingness_to_pay_hint": (
            f"Confirmed optimal price band: ₹{hidden['true_optimal_price'] * 0.94:,.0f} – ₹{hidden['true_optimal_price'] * 1.06:,.0f}"
            if unlocked["ab_price_test"]
            else "Unknown (Run A/B Price Test to uncover exact elasticity)"
        ),
        "customer_insight": (
            f"Buyers prioritize reliability & quality; churn drops sharply above quality 72. Market ceiling ~{hidden['market_demand_ceiling']} units/mo."
            if unlocked["customer_interviews"]
            else "Unverified (Run Customer Interviews to uncover churn drivers & demand ceiling)"
        ),
        "competitor_intel": (
            f"Rival aggressiveness: {int(state['competitor_aggressiveness'] * 100)}%. Their unit-cost floor is ~₹{hidden['competitor_floor_price']:,.0f}."
            if unlocked["competitor_audit"]
            else "Unknown (Run Competitor Audit to uncover rival cost floor & aggression)"
        ),
        "research_unlocked": unlocked,
    }


def compute_scorecard(state: dict[str, Any], history: list[dict[str, Any]]) -> dict[str, Any]:
    if not history:
        return {
            "overall": 50,
            "archetype": "Aspiring Founder",
            "axes": [
                {"axis": "Financial Discipline", "key": "financial_discipline", "score": 50},
                {"axis": "Customer Satisfaction", "key": "customer_satisfaction", "score": 55},
                {"axis": "Sustainability", "key": "sustainability", "score": 50},
                {"axis": "Risk Management", "key": "risk_management", "score": 50},
                {"axis": "Adaptability", "key": "adaptability", "score": 45},
            ],
            "goal_status": "in_progress",
            "goal_note": state["goal_summary"],
        }

    profitable_turns = sum(1 for h in history if h["net_profit"] > 0)
    cash_positive_turns = sum(1 for h in history if h["ending_cash"] > 0)
    n = len(history)
    last = history[-1]

    # 1. Financial Discipline (profitability, cash discipline, LTV:CAC)
    ltv_cac_bonus = min(30.0, last["ltv_cac_ratio"] * 9.0)
    fin_score = _clamp(
        25.0 + (profitable_turns / n) * 35.0 + ltv_cac_bonus + (10.0 if state["cash"] >= state["starting_cash"] else -10.0),
        5.0,
        100.0,
    )

    # 2. Customer Satisfaction (quality, low churn, brand trust)
    cust_score = _clamp(
        state["product_quality"] * 0.45 + state["brand_trust"] * 0.35 + max(0.0, (0.25 - state["monthly_churn_rate"]) * 120.0),
        5.0,
        100.0,
    )

    # 3. Sustainability (low burnout, high morale, equity retention, manageable debt)
    debt_penalty = min(20.0, state["debt_balance"] / max(state["starting_cash"], 1000.0) * 8.0)
    sust_score = _clamp(
        (100.0 - state["burnout"]) * 0.35 + state["morale"] * 0.30 + state["equity_retained_pct"] * 0.35 - debt_penalty,
        5.0,
        100.0,
    )

    # 4. Risk Management (cash positive streak, research used, no chronic overload)
    research_count = sum(1 for v in state["research_unlocked"].values() if v)
    overload_turns = sum(1 for h in history if h["capacity_utilization_pct"] > 105)
    risk_score = _clamp(
        (cash_positive_turns / n) * 55.0 + research_count * 12.0 + (15.0 if last["runway_months"] is None or last["runway_months"] >= 4 else 0.0) - overload_turns * 7.0,
        5.0,
        100.0,
    )

    # 5. Adaptability (dilemmas navigated, pivots/channel diversification)
    dilemmas_resolved = len(state["resolved_dilemmas"])
    channels_used = sum(
        1
        for k in ("marketing_paid_ads", "marketing_organic_content", "marketing_direct_sales", "marketing_partnerships")
        if last["decision"].get(k, 0) > 0
    )
    adapt_score = _clamp(
        35.0 + min(30.0, dilemmas_resolved * 8.0) + channels_used * 7.5 + (10.0 if state["active_pivot"] != "none" else 0.0),
        5.0,
        100.0,
    )

    overall = round((fin_score + cust_score + sust_score + risk_score + adapt_score) / 5.0)
    if state["status"] == "bankrupt":
        archetype = "Lessons-Learned Operator (Cash Depleted)"
    elif overall >= 80:
        archetype = "Resilient Scale-Ready Founder"
    elif fin_score >= 75 and sust_score >= 70:
        archetype = "Disciplined Bootstrapper"
    elif cust_score >= 75:
        archetype = "Customer-Obsessed Builder"
    elif adapt_score >= 75:
        archetype = "Agile Strategist"
    else:
        archetype = "Iterating Early Founder"

    # Evaluate level-specific goal status
    mode = state["mode"]
    goal_met = False
    if state["status"] == "bankrupt":
        goal_status = "failed"
        goal_note = "Cash dropped below ₹0. Review the causal post-mortem and rewind to test a safer branch."
    else:
        if mode == "cash_crunch":
            goal_met = state["turn"] >= state["max_turns"] and cash_positive_turns == n
        elif mode == "pmf_quest":
            goal_met = state["monthly_churn_rate"] <= 0.10 and last["ltv_cac_ratio"] >= 3.0 and research_count >= 1
        elif mode == "price_war":
            goal_met = state["turn"] >= 4 and last["contribution_margin_pct"] >= 20.0 and last["net_profit"] > 0
        elif mode == "scale_equity":
            goal_met = state["burnout"] < 70 and state["equity_retained_pct"] >= 70 and last["net_profit"] > 0 and state["turn"] >= 6
        else:
            goal_met = state["turn"] >= state["max_turns"] and state["cash"] > state["starting_cash"]

        goal_status = "achieved" if goal_met else ("completed" if state["status"] == "completed" else "in_progress")
        goal_note = (
            f"Objective Achieved! {state['goal_summary']}"
            if goal_met
            else state["goal_summary"]
        )

    return {
        "overall": int(overall),
        "archetype": archetype,
        "axes": [
            {"axis": "Financial Discipline", "key": "financial_discipline", "score": round(fin_score)},
            {"axis": "Customer Satisfaction", "key": "customer_satisfaction", "score": round(cust_score)},
            {"axis": "Sustainability", "key": "sustainability", "score": round(sust_score)},
            {"axis": "Risk Management", "key": "risk_management", "score": round(risk_score)},
            {"axis": "Adaptability", "key": "adaptability", "score": round(adapt_score)},
        ],
        "goal_status": goal_status,
        "goal_note": goal_note,
    }


def step_simulation(
    state: dict[str, Any],
    history: list[dict[str, Any]],
    decision: SimTurnRequest,
    active_shocks: list[dict[str, Any]] | None = None,
) -> tuple[dict[str, Any], list[dict[str, Any]], dict[str, Any], dict[str, Any]]:
    if state["status"] in {"completed", "bankrupt"}:
        raise ValueError(f"Simulation is already {state['status']}. Rewind or start a new branch to keep experimenting.")

    st = copy.deepcopy(state)
    hist = copy.deepcopy(history)
    turn_idx = st["turn"] + 1
    st["turn"] = turn_idx

    causal_factors: list[dict[str, str]] = []
    triggered_lesson_ids: list[str] = []

    # 1. Resolve Active Dilemma Choice
    dilemma_effects: dict[str, float] = {}
    resolved_dilemma_title = None
    active_dilemma = st.get("active_dilemma")
    if active_dilemma and decision.dilemma_choice_id:
        chosen = next(
            (c for c in active_dilemma["choices"] if c["id"] == decision.dilemma_choice_id),
            None,
        )
        if chosen:
            dilemma_effects = dict(chosen.get("effects", {}))
            resolved_dilemma_title = f"{active_dilemma['title']} → {chosen['label']}"
            st["resolved_dilemmas"].append(
                {
                    "turn": turn_idx,
                    "dilemma": active_dilemma["title"],
                    "choice": chosen["label"],
                }
            )
            causal_factors.append(
                {
                    "severity": "info",
                    "cause": f"Dilemma choice: {chosen['label']}",
                    "effect": chosen["tradeoff"],
                }
            )

    # 2. Apply Funding & Equity Actions
    funding_cash_in = 0.0
    if decision.funding_action == "micro_loan":
        funding_cash_in = MICRO_LOAN_AMOUNT
        st["debt_balance"] = _money(st["debt_balance"] + MICRO_LOAN_EMI * MICRO_LOAN_MONTHS)
        st["monthly_emi"] = _money(st["monthly_emi"] + MICRO_LOAN_EMI)
        st["funding_rounds_taken"].append({"turn": turn_idx, "type": "Micro-Loan", "amount": MICRO_LOAN_AMOUNT})
        triggered_lesson_ids.append("equity_vs_debt")
        causal_factors.append(
            {
                "severity": "moderate",
                "cause": f"Took ₹{MICRO_LOAN_AMOUNT:,.0f} Micro-Loan",
                "effect": (
                    f"Preserved 100% equity, but added ₹{MICRO_LOAN_EMI:,.0f}/month mandatory EMI for "
                    f"{MICRO_LOAN_MONTHS} months ({MICRO_LOAN_RATE:.1f}% a year)."
                ),
            }
        )
    elif decision.funding_action == "angel_round":
        funding_cash_in = 40000.0
        st["equity_retained_pct"] = _money(max(20.0, st["equity_retained_pct"] - 12.0))
        st["investor_pressure"] = _clamp(st["investor_pressure"] + 20.0, 0.0, 100.0)
        st["funding_rounds_taken"].append({"turn": turn_idx, "type": "Campus Angel", "amount": 40000.0, "dilution": 12.0})
        triggered_lesson_ids.append("equity_vs_debt")
        causal_factors.append(
            {
                "severity": "moderate",
                "cause": "Raised ₹40,000 Angel Round",
                "effect": f"Extended runway significantly; founder equity diluted to {st['equity_retained_pct']}%.",
            }
        )
    elif decision.funding_action == "vc_seed":
        funding_cash_in = 100000.0
        st["equity_retained_pct"] = _money(max(15.0, st["equity_retained_pct"] - 22.0))
        st["investor_pressure"] = _clamp(st["investor_pressure"] + 38.0, 0.0, 100.0)
        st["funding_rounds_taken"].append({"turn": turn_idx, "type": "Pre-Seed VC", "amount": 100000.0, "dilution": 22.0})
        triggered_lesson_ids.append("equity_vs_debt")
        causal_factors.append(
            {
                "severity": "high",
                "cause": "Raised ₹1,00,000 Pre-Seed VC",
                "effect": f"Major growth capital added; equity diluted to {st['equity_retained_pct']}% with high growth expectations.",
            }
        )

    # 3. Apply Market Research Actions (Imperfect Information Unlock)
    research_cost = 0.0
    if decision.research_action == "customer_interviews":
        research_cost = 400.0
        st["research_unlocked"]["customer_interviews"] = True
        st["product_quality"] = _clamp(st["product_quality"] + 4.0, 10.0, 100.0)
        st["monthly_churn_rate"] = _clamp(st["monthly_churn_rate"] - 0.02, 0.03, 0.55)
        causal_factors.append(
            {
                "severity": "positive",
                "cause": "Ran Customer Discovery Interviews (₹400)",
                "effect": "Revealed true churn drivers & demand ceiling, and lifted product-market fit (+4 quality).",
            }
        )
    elif decision.research_action == "ab_price_test":
        research_cost = 750.0
        st["research_unlocked"]["ab_price_test"] = True
        causal_factors.append(
            {
                "severity": "positive",
                "cause": "Executed A/B Pricing Test (₹750)",
                "effect": f"Uncovered optimal price band around ₹{st['hidden_market']['true_optimal_price']:,.0f}.",
            }
        )
    elif decision.research_action == "competitor_audit":
        research_cost = 600.0
        st["research_unlocked"]["competitor_audit"] = True
        causal_factors.append(
            {
                "severity": "positive",
                "cause": "Completed Competitor Audit (₹600)",
                "effect": f"Revealed rival cost floor (~₹{st['hidden_market']['competitor_floor_price']:,.0f}) & aggressiveness.",
            }
        )

    # 4. Strategic Pivot
    pivot_cost = 0.0
    if decision.pivot_action != "none" and decision.pivot_action != st["active_pivot"]:
        pivot_cost = 1200.0
        st["active_pivot"] = decision.pivot_action
        if decision.pivot_action == "subscription":
            st["monthly_churn_rate"] = _clamp(st["monthly_churn_rate"] - 0.05, 0.03, 0.50)
            causal_factors.append(
                {
                    "severity": "positive",
                    "cause": "Pivoted to Weekly/Monthly Subscription Model (₹1,200)",
                    "effect": "Slashed monthly churn by 5pp and stabilized repeat revenue.",
                }
            )
        elif decision.pivot_action == "premium_bundle":
            st["product_quality"] = _clamp(st["product_quality"] + 8.0, 10.0, 100.0)
            st["unit_variable_cost"] = _money(st["unit_variable_cost"] * 1.07)
            causal_factors.append(
                {
                    "severity": "positive",
                    "cause": "Pivoted to Premium Curated Bundles (₹1,200)",
                    "effect": "Lifted perceived quality (+8) and pricing power with +7% packaging/unit cost.",
                }
            )
        elif decision.pivot_action == "b2b_bulk":
            st["collection_delay_fraction"] = _clamp(st["collection_delay_fraction"] + 0.15, 0.0, 0.6)
            st["hidden_market"]["market_demand_ceiling"] = round(st["hidden_market"]["market_demand_ceiling"] * 1.25)
            causal_factors.append(
                {
                    "severity": "moderate",
                    "cause": "Pivoted to Campus B2B / Club Catering (₹1,200)",
                    "effect": "Expanded demand ceiling +25%, but increased invoice payment delay (+15%).",
                }
            )

    # 5. Apply Team Hiring & Product Quality Investment
    hiring_cost = 0.0
    if decision.team_hires_delta > 0:
        hiring_cost = decision.team_hires_delta * 600.0
        st["team_helpers"] = min(10, st["team_helpers"] + decision.team_hires_delta)
        st["burnout"] = _clamp(st["burnout"] - decision.team_hires_delta * 8.0, 5.0, 100.0)
    elif decision.team_hires_delta < 0:
        removed = min(st["team_helpers"], abs(decision.team_hires_delta))
        st["team_helpers"] = max(0, st["team_helpers"] - removed)
        if removed > 0:
            st["morale"] = _clamp(st["morale"] - removed * 7.0, 10.0, 100.0)

    if decision.product_quality_investment > 0:
        quality_gain = min(14.0, math.sqrt(decision.product_quality_investment / 200.0) * 3.5)
        st["product_quality"] = _clamp(st["product_quality"] + quality_gain, 10.0, 100.0)
    else:
        st["product_quality"] = _clamp(st["product_quality"] - 1.2, 10.0, 100.0)

    # Apply dilemma direct state deltas
    st["unit_variable_cost"] = _money(
        max(1.0, st["unit_variable_cost"] * dilemma_effects.get("unit_cost_mult", 1.0) + dilemma_effects.get("unit_cost_delta", 0.0))
    )
    st["product_quality"] = _clamp(st["product_quality"] + dilemma_effects.get("quality_delta", 0.0), 10.0, 100.0)
    st["brand_trust"] = _clamp(st["brand_trust"] + dilemma_effects.get("brand_delta", 0.0), 10.0, 100.0)
    st["morale"] = _clamp(st["morale"] + dilemma_effects.get("morale_delta", 0.0), 10.0, 100.0)
    st["burnout"] = _clamp(st["burnout"] + dilemma_effects.get("burnout_delta", 0.0), 5.0, 100.0)
    st["equity_retained_pct"] = _money(_clamp(st["equity_retained_pct"] + dilemma_effects.get("equity_delta", 0.0), 10.0, 100.0))
    st["investor_pressure"] = _clamp(st["investor_pressure"] + dilemma_effects.get("investor_pressure_delta", 0.0), 0.0, 100.0)
    dilemma_cash = float(dilemma_effects.get("cash_delta", 0.0))

    # 6. Apply Active Instructor / Incubator Shocks
    shock_demand_mult = 1.0
    shock_cost_mult = 1.0
    shock_price_pressure = 0.0
    shock_names: list[str] = []
    for sh in active_shocks or []:
        if sh.get("active", True):
            shock_demand_mult *= float(sh.get("demand_multiplier", 1.0))
            shock_cost_mult *= float(sh.get("cost_multiplier", 1.0))
            shock_price_pressure += float(sh.get("price_pressure", 0.0))
            shock_names.append(sh["title"])
    if shock_names:
        causal_factors.append(
            {
                "severity": "high",
                "cause": f"Active Incubator Market Shock: {', '.join(shock_names)}",
                "effect": f"Demand ×{shock_demand_mult:.2f}, Unit Cost ×{shock_cost_mult:.2f}.",
            }
        )

    # 7. Dynamic Market Demand, GTM Channels & Diminishing Returns
    effective_price = max(1.0, decision.selling_price * (1.0 + dilemma_effects.get("price_mod", 0.0)))
    st["selling_price"] = _money(decision.selling_price)
    effective_unit_cost = _money(st["unit_variable_cost"] * shock_cost_mult)

    season_name, season_mult = SEASONALITY_CYCLE[(turn_idx - 1) % len(SEASONALITY_CYCLE)]
    hidden = st["hidden_market"]
    opt_price = hidden["true_optimal_price"] * (1.0 - shock_price_pressure)
    elasticity = hidden["price_elasticity"]

    # Price competitiveness against true optimal price AND live competitor price
    quality_price_bonus = (st["product_quality"] - 60.0) / 250.0  # up to +16% willingness-to-pay
    adjusted_opt_price = opt_price * (1.0 + quality_price_bonus)
    price_ratio = effective_price / max(1.0, adjusted_opt_price)
    price_factor = _clamp(price_ratio ** (-elasticity), 0.25, 2.2)

    comp_ratio = st["competitor_price"] / max(1.0, effective_price)
    comp_factor = _clamp(0.75 + 0.25 * comp_ratio, 0.55, 1.35)

    # GTM channels:
    # - Paid ads: diminishing returns sqrt(spend)
    paid_acquired = round(math.sqrt(max(0.0, decision.marketing_paid_ads) / 35.0) * 6.5 * price_factor)
    # - Organic content: builds compounding organic_equity
    st["organic_equity"] = _clamp(st["organic_equity"] * 0.92 + math.sqrt(max(0.0, decision.marketing_organic_content) / 100.0) * 4.5, 5.0, 100.0)
    organic_acquired = round(st["organic_equity"] * 0.85 * (st["brand_trust"] / 65.0))
    # - Direct sales: effective but adds founder burnout
    direct_acquired = round((decision.marketing_direct_sales / 45.0) * 1.1)
    if decision.marketing_direct_sales > 1500:
        st["burnout"] = _clamp(st["burnout"] + 6.0, 5.0, 100.0)
    # - Partnerships: strong campus conversion
    partner_acquired = round(math.sqrt(max(0.0, decision.marketing_partnerships) / 50.0) * 5.2 * (st["brand_trust"] / 60.0))

    raw_new_customers = max(2, int(round((paid_acquired + organic_acquired + direct_acquired + partner_acquired + 12) * season_mult * comp_factor * shock_demand_mult * (1.0 + dilemma_effects.get("demand_bonus", 0.0)))))

    # Churn calculation driven by quality, morale, price gouging, and dilemma
    churn_quality_adj = (65.0 - st["product_quality"]) * 0.0028
    churn_price_adj = max(0.0, (price_ratio - 1.15) * 0.12)
    churn_morale_adj = max(0.0, (60.0 - st["morale"]) * 0.0015)
    churn_rate = _clamp(
        st["monthly_churn_rate"] + churn_quality_adj * 0.35 + churn_price_adj + churn_morale_adj + dilemma_effects.get("churn_delta", 0.0),
        0.03,
        0.55,
    )
    st["monthly_churn_rate"] = round(churn_rate, 4)

    churned_customers = int(round(st["active_customers"] * churn_rate))
    retained_customers = max(0, st["active_customers"] - churned_customers)
    total_demand_units = min(
        int(hidden["market_demand_ceiling"] * season_mult * shock_demand_mult),
        max(5, retained_customers + raw_new_customers),
    )

    # 8. Operations Capacity & Bottleneck Check
    burnout_efficiency = 1.0 if st["burnout"] < 70 else _clamp(1.0 - (st["burnout"] - 70) * 0.008, 0.72, 1.0)
    effective_capacity = max(
        40,
        int(round((st["base_capacity"] + st["team_helpers"] * st["capacity_per_helper"] + dilemma_effects.get("capacity_bonus", 0.0)) * burnout_efficiency)),
    )
    capacity_utilization_pct = _money((total_demand_units / max(1, effective_capacity)) * 100.0)
    units_sold = min(total_demand_units, effective_capacity)
    unfulfilled_demand = max(0, total_demand_units - units_sold)

    if capacity_utilization_pct > 100:
        st["burnout"] = _clamp(st["burnout"] + 11.0, 5.0, 100.0)
        st["brand_trust"] = _clamp(st["brand_trust"] - 5.0, 10.0, 100.0)
        st["monthly_churn_rate"] = round(_clamp(st["monthly_churn_rate"] + 0.03, 0.03, 0.55), 4)
        triggered_lesson_ids.append("capacity_burnout")
        causal_factors.append(
            {
                "severity": "critical",
                "cause": f"Capacity bottleneck ({capacity_utilization_pct:.0f}% utilization)",
                "effect": f"Lost {unfulfilled_demand} ready orders, raised founder burnout to {st['burnout']:.0f}%, and bumped churn +3pp.",
            }
        )
    elif capacity_utilization_pct < 65:
        st["burnout"] = _clamp(st["burnout"] - 4.0, 5.0, 100.0)

    st["active_customers"] = max(5, retained_customers + min(raw_new_customers, units_sold))

    # 9. Financial Engine (Separate Accounting Profit vs Cash Flow)
    total_marketing = (
        decision.marketing_paid_ads
        + decision.marketing_organic_content
        + decision.marketing_direct_sales
        + decision.marketing_partnerships
    )
    payroll_cost = st["team_helpers"] * st["helper_monthly_salary"]
    fixed_total = st["base_fixed_costs"] + payroll_cost
    revenue = units_sold * effective_price
    cogs = units_sold * effective_unit_cost
    gross_profit = revenue - cogs
    operating_expenses = fixed_total + total_marketing + decision.product_quality_investment + research_cost + pivot_cost + hiring_cost
    net_profit = gross_profit - operating_expenses

    # Cash Flow (accounts for collection delay + prior receivables + debt EMI + funding)
    delay_frac = _clamp(st["collection_delay_fraction"] + dilemma_effects.get("cash_delay_add", 0.0), 0.0, 0.65)
    cash_collected_now = revenue * (1.0 - delay_frac) + st["receivables_pending"]
    new_receivables = revenue * delay_frac
    st["receivables_pending"] = _money(new_receivables)

    emi_paid = min(st["debt_balance"], st["monthly_emi"]) if st["debt_balance"] > 0 else 0.0
    st["debt_balance"] = _money(max(0.0, st["debt_balance"] - emi_paid))
    if st["debt_balance"] <= 0:
        st["monthly_emi"] = 0.0

    cash_outflows = cogs + operating_expenses + emi_paid
    net_cash_flow = cash_collected_now + funding_cash_in + dilemma_cash - cash_outflows
    opening_cash = st["cash"]
    ending_cash = _money(opening_cash + net_cash_flow)
    st["cash"] = ending_cash
    st["cumulative_revenue"] = _money(st["cumulative_revenue"] + revenue)
    st["cumulative_profit"] = _money(st["cumulative_profit"] + net_profit)

    # 10. Startup Unit Metrics (CAC, LTV, LTV:CAC, Runway, Contribution Margin)
    contribution_per_unit = effective_price - effective_unit_cost
    contribution_margin_pct = _money((contribution_per_unit / effective_price) * 100.0 if effective_price > 0 else 0.0)
    cac = _money(total_marketing / max(1, raw_new_customers)) if total_marketing > 0 else 0.0
    ltv = _money(max(0.0, contribution_per_unit) / max(0.03, st["monthly_churn_rate"]))
    ltv_cac_ratio = _money(ltv / cac) if cac > 0 else (9.9 if ltv > 0 else 0.0)

    monthly_burn = max(0.0, cash_outflows - cash_collected_now)
    runway_months = _money(ending_cash / monthly_burn) if monthly_burn > 0 and ending_cash > 0 else (0.0 if ending_cash <= 0 else None)

    st["cac"] = cac
    st["ltv"] = ltv
    st["ltv_cac_ratio"] = ltv_cac_ratio
    annualized_rev = revenue * 12.0
    st["valuation_estimate"] = _money(max(st["starting_cash"], annualized_rev * (1.2 + st["brand_trust"] / 120.0) + max(0.0, ending_cash)))

    # 11. Causal Diagnostics & Just-in-Time Micro-Lessons
    if net_profit > 0 and net_cash_flow < 0:
        triggered_lesson_ids.append("cash_vs_profit")
        causal_factors.append(
            {
                "severity": "critical",
                "cause": "Profitable month, negative cash flow",
                "effect": f"Earned ₹{net_profit:,.0f} profit, yet cash fell ₹{abs(net_cash_flow):,.0f} due to ₹{new_receivables:,.0f} delayed receivables / EMI.",
            }
        )
    if decision.marketing_paid_ads >= 2500 and cac > 0 and ltv_cac_ratio < 2.5:
        triggered_lesson_ids.append("diminishing_ad_returns")
        causal_factors.append(
            {
                "severity": "high",
                "cause": f"Paid ad diminishing returns (₹{decision.marketing_paid_ads:,.0f} spent)",
                "effect": f"Blended CAC climbed to ₹{cac:,.0f} while LTV is ₹{ltv:,.0f} (LTV:CAC {ltv_cac_ratio:.1f}x < 3.0x).",
            }
        )
    if st["monthly_churn_rate"] >= 0.16 and total_marketing > 1500:
        triggered_lesson_ids.append("ltv_cac_churn")
        causal_factors.append(
            {
                "severity": "high",
                "cause": f"High churn ({st['monthly_churn_rate'] * 100:.1f}%) during marketing push",
                "effect": f"Lost {churned_customers} existing customers while spending ₹{total_marketing:,.0f} on acquisition.",
            }
        )
    if contribution_margin_pct < 15.0:
        triggered_lesson_ids.append("price_war_positioning")
        causal_factors.append(
            {
                "severity": "critical",
                "cause": f"Compressed unit margin ({contribution_margin_pct:.1f}%)",
                "effect": f"Contribution is only ₹{contribution_per_unit:,.1f}/unit at ₹{effective_price:,.0f} price vs ₹{effective_unit_cost:,.0f} unit cost.",
            }
        )
    if season_mult <= 0.85:
        causal_factors.append(
            {
                "severity": "moderate",
                "cause": f"Seasonality dip: {season_name}",
                "effect": f"Campus footfall contracted to {int(season_mult * 100)}% of baseline demand.",
            }
        )
    elif season_mult >= 1.20:
        causal_factors.append(
            {
                "severity": "positive",
                "cause": f"Seasonality boom: {season_name}",
                "effect": f"Market demand surged to {int(season_mult * 100)}% of baseline.",
            }
        )

    # 12. Dynamic Competitor Reaction for Next Turn
    if effective_price < st["competitor_price"] * 0.92 and st["competitor_aggressiveness"] >= 0.5:
        new_comp = max(hidden["competitor_floor_price"], st["competitor_price"] * 0.93)
        if new_comp < st["competitor_price"]:
            st["competitor_price"] = _money(new_comp)
            causal_factors.append(
                {
                    "severity": "high",
                    "cause": "Competitor retaliated to your price cut",
                    "effect": f"Rival lowered their price to ₹{st['competitor_price']:,.0f} for next month.",
                }
            )
    elif units_sold > st["base_capacity"] * 0.95 and st["competitor_aggressiveness"] >= 0.7:
        st["competitor_price"] = _money(max(hidden["competitor_floor_price"], st["competitor_price"] * 0.97))

    # Deduplicate triggered lessons and persist on state
    unique_new_lessons = list(dict.fromkeys(triggered_lesson_ids))
    for lid in unique_new_lessons:
        if lid not in st["triggered_lessons"]:
            st["triggered_lessons"].append(lid)

    # Check bankruptcy or end-of-run completion
    if ending_cash < 0:
        st["status"] = "bankrupt"
        triggered_lesson_ids.append("cash_vs_profit")
        causal_factors.insert(
            0,
            {
                "severity": "critical",
                "cause": "Cash balance dropped below ₹0 (Insolvency)",
                "effect": "Business ran out of working capital. Rewind to an earlier month to test a higher-margin or lower-burn branch.",
            },
        )
    elif turn_idx >= st["max_turns"]:
        st["status"] = "completed"

    # Pick next turn dilemma card
    if st["status"] == "active":
        next_dilemma = DILEMMA_DECK[(turn_idx + (st["seed"] % len(DILEMMA_DECK))) % len(DILEMMA_DECK)]
        st["active_dilemma"] = next_dilemma
    else:
        st["active_dilemma"] = None

    post_mortem_summary = (
        f"Month {turn_idx} ({season_name}): Sold {units_sold:,} units at ₹{effective_price:,.0f} "
        f"for ₹{revenue:,.0f} revenue, ₹{net_profit:,.0f} profit, and ₹{ending_cash:,.0f} ending cash. "
        + (causal_factors[0]["effect"] if causal_factors else "Steady execution with balanced unit economics.")
    )

    turn_record: dict[str, Any] = {
        "turn": turn_idx,
        "label": f"M{turn_idx}",
        "season": season_name,
        "season_multiplier": season_mult,
        "decision": decision.model_dump(),
        "resolved_dilemma": resolved_dilemma_title,
        "units_sold": units_sold,
        "total_demand": total_demand_units,
        "unfulfilled_demand": unfulfilled_demand,
        "effective_price": _money(effective_price),
        "effective_unit_cost": effective_unit_cost,
        "revenue": _money(revenue),
        "gross_profit": _money(gross_profit),
        "net_profit": _money(net_profit),
        "opening_cash": _money(opening_cash),
        "net_cash_flow": _money(net_cash_flow),
        "ending_cash": ending_cash,
        "runway_months": runway_months,
        "contribution_per_unit": _money(contribution_per_unit),
        "contribution_margin_pct": contribution_margin_pct,
        "active_customers": st["active_customers"],
        "new_customers": raw_new_customers,
        "churned_customers": churned_customers,
        "churn_rate_pct": _money(st["monthly_churn_rate"] * 100.0),
        "cac": cac,
        "ltv": ltv,
        "ltv_cac_ratio": ltv_cac_ratio,
        "capacity_utilization_pct": capacity_utilization_pct,
        "product_quality": _money(st["product_quality"]),
        "brand_trust": _money(st["brand_trust"]),
        "morale": _money(st["morale"]),
        "burnout": _money(st["burnout"]),
        "equity_retained_pct": st["equity_retained_pct"],
        "debt_balance": st["debt_balance"],
        "competitor_price": st["competitor_price"],
        "causal_factors": causal_factors,
        "post_mortem_summary": post_mortem_summary,
        "triggered_lessons": [MICRO_LESSON_LIBRARY[lid] for lid in unique_new_lessons if lid in MICRO_LESSON_LIBRARY],
        # Snapshot for exact Rewind / What-If Branching!
        "state_snapshot": copy.deepcopy(st),
    }

    st["last_post_mortem"] = {
        "turn": turn_idx,
        "summary": post_mortem_summary,
        "causal_factors": causal_factors,
        "triggered_lessons": turn_record["triggered_lessons"],
    }

    hist.append(turn_record)
    scorecard = compute_scorecard(st, hist)
    return st, hist, scorecard, turn_record


def serialize_sim_session(
    session_id: int,
    title: str,
    mode: str,
    branch_name: str,
    parent_session_id: int | None,
    branch_from_turn: int | None,
    state: dict[str, Any],
    history: list[dict[str, Any]],
    scorecard: dict[str, Any],
) -> dict[str, Any]:
    # Strip heavy nested snapshots & hidden market truths from client payload
    clean_history = [
        {k: v for k, v in item.items() if k != "state_snapshot"}
        for item in history
    ]
    public_state = {k: v for k, v in state.items() if k != "hidden_market"}
    lessons = [
        MICRO_LESSON_LIBRARY[lid]
        for lid in state.get("triggered_lessons", [])
        if lid in MICRO_LESSON_LIBRARY
    ]
    return {
        "id": session_id,
        "title": title,
        "mode": mode,
        "branch_name": branch_name,
        "parent_session_id": parent_session_id,
        "branch_from_turn": branch_from_turn,
        "status": state["status"],
        "current_turn": state["turn"],
        "max_turns": state["max_turns"],
        "state": public_state,
        "market_intel": _public_market_intel(state),
        "history": clean_history,
        "scorecard": scorecard,
        "micro_lessons": lessons,
    }
