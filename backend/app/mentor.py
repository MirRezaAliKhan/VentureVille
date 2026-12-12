from __future__ import annotations

import json
import logging
from typing import Any

import httpx

from .config import get_settings
from .financial import (
    calculate_break_even,
    calculate_unit_economics,
    cash_flow_forecast,
    readiness_score,
    sensitivity_analysis,
)
from .schemas import BusinessInput, CashFlowRequest, ReadinessInput

logger = logging.getLogger("firstrupee.mentor")

SYSTEM_PROMPT = """You are the VentureVille mentor, a rigorous and encouraging mentor for first-time student entrepreneurs.
Use ONLY the structured financial evidence supplied. Never invent market survey statistics or unverified numbers.
Always cite exact rupee figures from the supplied evidence, distinguish cash vs economic contribution,
and recommend low-cost validation before committing inventory or fixed expenses. Keep answers concise (under 180 words)."""


def build_rule_based_mentor_reply(question: str, business: BusinessInput) -> tuple[str, dict[str, Any], list[str]]:
    unit = calculate_unit_economics(business)
    be = calculate_break_even(business)
    risks = sensitivity_analysis(business)
    cf = cash_flow_forecast(
        CashFlowRequest(
            available_cash=business.available_cash,
            startup_investment=unit["startup_investment"],
            monthly_revenue=unit["monthly_revenue"],
            monthly_cash_expenses=unit["cash_variable_cost_per_unit"] * business.monthly_sales
            + unit["monthly_cash_fixed_costs"],
            months=6,
        )
    )
    ready = readiness_score(
        ReadinessInput(
            business=business,
            target_audience_identified=True,
            hidden_costs_reviewed=True,
            recurring_expenses_calculated=True,
            sales_channel_identified=True,
            sensitivity_completed=True,
            runway_reviewed=True,
        )
    )

    q = question.lower()
    top_risk = risks["risks"][0] if risks["risks"] else None

    if "price" in q or "charge" in q:
        answer = (
            f"At ₹{business.selling_price:,.0f}/unit, your net revenue is ₹{unit['expected_net_revenue_per_unit']:,.0f} "
            f"and your true economic contribution is ₹{unit['economic_contribution_per_unit']:,.0f}/sale "
            f"({unit['contribution_margin_pct']}% margin) versus ₹{unit['cash_contribution_per_unit']:,.0f} cash contribution. "
            f"At {business.monthly_sales:.0f} monthly units, your minimum viable break-even price is "
            f"₹{be['minimum_viable_price']:,.2f}. Test a ₹{round(business.selling_price * 1.1):,.0f} bundle on 5 paid pre-orders before discounting."
        )
        actions = [
            f"Never price below ₹{be['minimum_viable_price']:,.0f} at current volume.",
            "Test willingness-to-pay with 5 real customer reservations.",
        ]
    elif "supplier" in q or "ingredient" in q or "material" in q or "increase" in q:
        buffer = risks["critical_thresholds"]["max_unit_cost_increase_before_loss"]
        answer = (
            f"Your current unit cost buffer before falling into a monthly economic loss is ₹{buffer:,.2f}/unit "
            f"(at {business.monthly_sales:.0f} sales/month). {risks['insight']} "
            f"Lock quotes from 2–3 local suppliers and standardize portion/material specs before scaling batch sizes."
        )
        actions = [
            "Collect 3 written supplier quotes at pilot batch sizes.",
            f"Keep total economic variable cost below ₹{be['maximum_sustainable_variable_cost']:,.2f}/unit.",
        ]
    elif "inventory" in q or "stock" in q or "buy more" in q:
        answer = (
            f"Hold off on bulk inventory until paid demand is proven. Your available cash is ₹{business.available_cash:,.0f} "
            f"against ₹{unit['startup_investment']:,.0f} startup outlay, leaving Month-1 closing cash at "
            f"₹{cf['horizons']['day_30']:,.0f}. Run a pre-order or small-batch drop first so customer cash funds stock."
        )
        actions = [
            "Cap initial stock/sample spend under 10–15% of available cash.",
            "Collect paid reservations before ordering bulk materials.",
        ]
    elif "readiness" in q or "score" in q or "ready" in q:
        weakest = ", ".join(ready["weaknesses"][:2]) if ready["weaknesses"] else "live paid order evidence"
        answer = (
            f"Your baseline readiness rubric is {ready['score']}/100 ({ready['classification']}). "
            f"Financial viability contributes {ready['breakdown']['financial_viability']}/25 points, "
            f"while your biggest open gaps are {weakest}. "
            + (f"Critical alert: {ready['critical_risks'][0]}" if ready["critical_risks"] else "Complete customer interviews and one paid order to unlock pilot readiness.")
        )
        actions = [item["action"] for item in ready["improvement_actions"][:3]]
    elif "margin" in q or "reduce" in q or "cost" in q or "expense" in q:
        largest_cost = max(unit["cost_breakdown"], key=lambda c: c["per_unit"]) if unit["cost_breakdown"] else None
        cost_note = (
            f"Your largest per-unit cost is {largest_cost['name']} at ₹{largest_cost['per_unit']:,.0f}/unit. "
            if largest_cost
            else ""
        )
        answer = (
            f"{cost_note}{risks['insight']} To lift your {unit['contribution_margin_pct']}% economic margin, "
            "compare campus pickup vs delivery, eliminate early wastage via pre-orders, and avoid paid ads until repeat referrals work."
        )
        actions = [
            "Test a pickup/batch option in the What-If Sandbox.",
            "Audit packaging, delivery, and wastage per order.",
        ]
    elif "first" in q or "customer" in q or "sale" in q:
        answer = (
            f"To make your first sale on {business.name} without risking your ₹{business.available_cash:,.0f} budget: "
            f"(1) pick one narrow segment ({business.target_customers}), (2) interview 5 buyers about the problem, "
            f"and (3) pitch a paid reservation at ₹{business.selling_price:,.0f} for a specific delivery slot. "
            "Polite compliments do not count—only paid commitments validate demand."
        )
        actions = [
            "Speak to 5 target buyers today without pitching features first.",
            "Ask for 3 paid pre-orders before spending on bulk inventory.",
        ]
    elif "profitable" in q or "profit" in q or "viable" in q:
        be_text = f"{be['units']} units/month (₹{be['revenue']:,.0f})" if be["achievable"] else "unachievable with non-positive contribution"
        answer = (
            f"Under your stated assumptions, {business.name} earns ₹{unit['economic_contribution_per_unit']:,.0f} "
            f"economic contribution per unit (vs ₹{unit['founder_original_estimated_profit']:,.0f} before hidden costs) "
            f"and ₹{unit['monthly_economic_profit']:,.0f}/month operating surplus after ₹{unit['effective_monthly_fixed_costs']:,.0f} fixed costs. "
            f"Operating break-even is {be_text}."
        )
        actions = [
            f"Verify you can realistically sell ≥ {be['units'] or 'break-even'} units/month.",
            "Stress-test demand -25% and price -10% in Risk Intelligence.",
        ]
    else:
        answer = (
            f"Your #1 priority Assumption to validate: {risks['insight']} "
            f"Right now {business.name} models ₹{unit['economic_contribution_per_unit']:,.0f}/unit contribution, "
            f"₹{unit['monthly_economic_profit']:,.0f}/month economic profit, and "
            f"{f"{be['units']} units" if be['units'] is not None else 'no'} break-even. "
            "Replace your top assumption with real buyer evidence this week."
        )
        actions = [
            top_risk["mitigation"] if top_risk else "Itemize all variable and hidden costs.",
            "Record your first real expense and paid sale in Actuals Tracker.",
        ]

    evidence = {
        "business_name": business.name,
        "selling_price": business.selling_price,
        "expected_monthly_sales": business.monthly_sales,
        "founder_perceived_profit_per_unit": unit["founder_original_estimated_profit"],
        "cash_contribution_per_sale": unit["cash_contribution_per_unit"],
        "contribution_per_sale": unit["economic_contribution_per_unit"],
        "contribution_margin_pct": unit["contribution_margin_pct"],
        "monthly_profit": unit["monthly_economic_profit"],
        "monthly_cash_profit": unit["monthly_cash_profit"],
        "break_even_units": be["units"],
        "minimum_viable_price": be["minimum_viable_price"],
        "month1_closing_cash": cf["horizons"]["day_30"],
        "leading_sensitivity": top_risk,
    }
    return answer, evidence, actions


async def external_mentor(question: str, evidence: dict) -> tuple[str, str] | None:
    settings = get_settings()
    if not settings.external_ai_configured:
        return None
    provider = settings.ai_provider
    prompt = f"Structured deterministic financial evidence:\n{json.dumps(evidence, indent=2)}\n\nFounder question: {question}"
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            if provider == "openai":
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                    json={
                        "model": settings.openai_model,
                        "messages": [
                            {"role": "system", "content": SYSTEM_PROMPT},
                            {"role": "user", "content": prompt},
                        ],
                        "temperature": 0.2,
                        "max_tokens": 350,
                    },
                )
                response.raise_for_status()
                return "openai", response.json()["choices"][0]["message"]["content"]
            if provider == "gemini":
                response = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{settings.gemini_model}:generateContent",
                    headers={"x-goog-api-key": settings.gemini_api_key},
                    json={
                        "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 350},
                    },
                )
                response.raise_for_status()
                return "gemini", response.json()["candidates"][0]["content"]["parts"][0]["text"]
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
        logger.warning("External %s mentor unavailable, using rule-based fallback: %s", provider, type(exc).__name__)
        return None
    return None


STAKEHOLDER_PERSONAS: dict[str, dict[str, str]] = {
    "customer": {
        "name": "Riya · Skeptical Hostel Buyer",
        "role": "Target Customer Interview",
        "bio": "Price-sensitive college student who already buys from the campus canteen and Swiggy. Won't pay unless you solve a real pain point.",
        "opening": "Honestly, I already have the canteen downstairs and Zomato on my phone. Why would I switch to your offer?",
    },
    "investor": {
        "name": "Vikram · Campus Angel Investor",
        "role": "Seed Pitch & Diligence",
        "bio": "Ex-founder investing ₹25k–₹1L micro-checks. Obsessed with true unit contribution, hidden costs, payback period, and real paid proof.",
        "opening": "I like student grit, but pitch decks always hide packaging, wastage, and CAC. Walk me through your real unit economics and why you deserve capital now.",
    },
    "supplier": {
        "name": "Mahesh · Wholesale Input Supplier",
        "role": "Supplier Cost & Credit Negotiation",
        "bio": "Runs the local wholesale depot. Demands upfront cash on small batches unless you negotiate volume commitments or recurring schedules.",
        "opening": "Small pilot batches cost me extra packing effort. My standard rate is cash-on-delivery with zero discount. What terms are you proposing?",
    },
}


def build_stakeholder_roleplay_reply(
    persona: str,
    message: str,
    business: BusinessInput,
    turn_number: int = 1,
) -> tuple[str, dict[str, Any], dict[str, Any]]:
    unit = calculate_unit_economics(business)
    be = calculate_break_even(business)
    risks = sensitivity_analysis(business)
    m = message.lower()

    has_numbers = any(ch.isdigit() for ch in message)
    has_question = "?" in message
    mentions_pilot = any(w in m for w in ("pilot", "pre-order", "preorder", "sample", "trial", "test", "batch", "weekly"))
    mentions_margin = any(w in m for w in ("margin", "contribution", "cost", "break-even", "breakeven", "unit", "profit", "cac", "ltv", "runway"))
    mentions_pain = any(w in m for w in ("problem", "pain", "frustrat", "wait", "time", "fresh", "quality", "convenien", "why", "how often", "currently"))
    mentions_terms = any(w in m for w in ("credit", "days", "moq", "quote", "discount", "backup", "recurring", "schedule", "upfront", "volume", "contract"))

    clarity = 62 + (14 if len(message.strip()) >= 45 else 4) + (10 if has_numbers else 0)
    evidence_use = 50 + (22 if has_numbers else 0) + (18 if mentions_margin or mentions_pilot else 0)
    leverage = 55 + (18 if has_question else 0) + (15 if mentions_pain or mentions_terms or mentions_pilot else 0)
    clarity = min(98, clarity)
    evidence_use = min(98, evidence_use)
    leverage = min(98, leverage)
    overall = round((clarity + evidence_use + leverage) / 3)

    if persona == "customer":
        if has_question and mentions_pain:
            reply = (
                f"Fair question! Honestly, late-night hostel options after 10 PM are terrible and delivery apps charge ₹40+ extra. "
                f"If {business.name} delivers fresh reliably around ₹{business.selling_price:,.0f}, I'd seriously try it—especially if I can pre-order with my roommates."
            )
            coaching = "Great discovery! Asking open-ended problem questions instead of pitching features uncovered real willingness-to-pay."
            deal_hint = "Warm Prospect · Ready for a paid pre-order ask"
            leverage = min(98, leverage + 10)
        elif mentions_pilot or any(w in m for w in ("pay", "upi", "book", "order", "reserve", "price")):
            reply = (
                f"₹{business.selling_price:,.0f} is doable for me if the portion and quality beat the canteen. "
                f"If you do a small trial batch this Friday with a UPI pre-order link, count me in for 2 units."
            )
            coaching = "Strong move testing real commitment instead of settling for polite compliments."
            deal_hint = "Converted · Secured 2 paid trial reservations!"
        else:
            reply = (
                f"That sounds nice in theory, but lots of campus clubs pitch similar ideas. "
                f"At ₹{business.selling_price:,.0f}, what specific headache of mine does {business.name} solve better than what I already buy today?"
            )
            coaching = "Avoid pitching features first. Ask about their current habits, frustrations, and what they actually spent money on last week."
            deal_hint = "Skeptical · Ask a discovery question or propose a low-friction paid trial"
    elif persona == "investor":
        if mentions_margin and has_numbers:
            reply = (
                f"Good—you actually know your numbers. Your ₹{unit['economic_contribution_per_unit']:,.0f}/unit economic contribution "
                f"({unit['contribution_margin_pct']}% margin) and {be['units'] or 'N/A'}-unit break-even are realistic. "
                f"My next concern is your #1 risk ({risks['risks'][0]['assumption'] if risks['risks'] else 'demand validation'}). "
                f"How many genuine paid customers have you closed so far, and what exact milestone will my capital unlock?"
            )
            coaching = "Strong analytical pitch! Backing claims with exact contribution margin and break-even builds immediate investor credibility."
            deal_hint = "Interested · Ready to discuss milestone-linked term sheet"
            evidence_use = min(98, evidence_use + 10)
        elif any(w in m for w in ("equity", "valuation", "raise", "fund", "loan", "capital", "money")):
            reply = (
                f"Before we talk valuation, look at your cash profile: you have ₹{business.available_cash:,.0f} cash against ₹{unit['startup_investment']:,.0f} startup outlay, "
                f"and monthly operating surplus is ₹{unit['monthly_economic_profit']:,.0f}. Why dilute equity right now instead of proving 50 paid repeat orders first?"
            )
            coaching = "Investors reward capital efficiency. Explain exact use-of-funds, payback months, and why non-dilutive pre-orders aren't enough."
            deal_hint = "Probing · Defend capital efficiency & unit economics"
        else:
            reply = (
                f"I hear the vision for {business.name}, but I don't invest in hype. Tell me your exact selling price (₹{business.selling_price:,.0f}), "
                f"true variable cost after hidden fees (₹{unit['economic_variable_cost_per_unit']:,.0f}), and how you survive if demand drops 25%."
            )
            coaching = "Anchor your pitch in hard numbers: net contribution per unit, break-even volume, and downside mitigation."
            deal_hint = "Not Convinced Yet · Cite real unit economics & validation proof"
    else:  # supplier
        if mentions_terms and (has_numbers or mentions_pilot):
            target_unit_cost = max(5.0, round(unit["direct_cost_per_unit"] * 0.90, 2))
            reply = (
                f"Alright, you came prepared. If {business.name} commits to a predictable weekly batch pickup for 4 weeks, "
                f"I can bring your core unit input closer to ₹{target_unit_cost:,.0f} (about 8–10% off) and give you 7-day settlement credit after your second paid order."
            )
            coaching = "Excellent negotiation! Trading predictable batch schedules and repeat volume for unit discounts + supplier credit protects cash runway."
            deal_hint = "Deal Unlocked · ~8–10% unit cost savings + 7-day credit terms"
            leverage = min(98, leverage + 10)
        elif any(w in m for w in ("cheaper", "discount", "lower", "less", "reduce")):
            reply = (
                f"Everyone asks for a discount on Day 1. Your monthly volume is only ~{business.monthly_sales:.0f} units right now. "
                f"Give me a reason—weekly recurring schedule, pickup at my warehouse, or tiered pricing once you cross {int(business.monthly_sales * 1.5)} units."
            )
            coaching = "Never ask for a flat discount without offering a win-win lever (volume tier, scheduled pickup, or multi-week commitment)."
            deal_hint = "Counter-Offer Needed · Propose a tiered volume or recurring schedule"
        else:
            reply = (
                f"I can supply materials for {business.name}, but small irregular orders carry full retail pricing and 100% advance payment. "
                f"Tell me your exact batch size, frequency, and whether you're comparing other wholesale quotes."
            )
            coaching = "Mention concrete batch quantities, ask about tiered discounts + payment credit days, and signal you have backup supplier quotes."
            deal_hint = "Opening Stance · Negotiate MOQ, price tiers & credit terms"

    overall = round((clarity + evidence_use + leverage) / 3)
    evaluation = {
        "persona": persona,
        "persona_name": STAKEHOLDER_PERSONAS[persona]["name"],
        "turn_number": turn_number,
        "scores": {
            "clarity": clarity,
            "evidence_use": evidence_use,
            "negotiation_leverage": leverage,
            "overall": overall,
        },
        "coaching_tip": coaching,
        "deal_outcome_hint": deal_hint,
    }
    evidence = {
        "business_name": business.name,
        "selling_price": business.selling_price,
        "economic_contribution_per_unit": unit["economic_contribution_per_unit"],
        "contribution_margin_pct": unit["contribution_margin_pct"],
        "break_even_units": be["units"],
        "available_cash": business.available_cash,
        "direct_cost_per_unit": unit["direct_cost_per_unit"],
    }
    return reply, evaluation, evidence


async def external_stakeholder_reply(
    persona: str,
    message: str,
    evidence: dict[str, Any],
) -> tuple[str, str] | None:
    settings = get_settings()
    if not settings.external_ai_configured:
        return None
    meta = STAKEHOLDER_PERSONAS.get(persona, STAKEHOLDER_PERSONAS["customer"])
    sys_prompt = (
        f"You are roleplaying as {meta['name']} ({meta['role']}). Bio: {meta['bio']}. "
        "Stay strictly in character. Cite ONLY the supplied rupee numbers from the founder's deterministic venture evidence. "
        "Challenge weak assumptions constructively and keep replies under 110 words."
    )
    prompt = f"Venture Evidence:\n{json.dumps(evidence, indent=2)}\n\nFounder says: {message}"
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            if settings.ai_provider == "openai":
                res = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                    json={
                        "model": settings.openai_model,
                        "messages": [
                            {"role": "system", "content": sys_prompt},
                            {"role": "user", "content": prompt},
                        ],
                        "temperature": 0.4,
                        "max_tokens": 220,
                    },
                )
                res.raise_for_status()
                return "openai", res.json()["choices"][0]["message"]["content"]
            if settings.ai_provider == "gemini":
                res = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{settings.gemini_model}:generateContent",
                    headers={"x-goog-api-key": settings.gemini_api_key},
                    json={
                        "system_instruction": {"parts": [{"text": sys_prompt}]},
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 220},
                    },
                )
                res.raise_for_status()
                return "gemini", res.json()["candidates"][0]["content"]["parts"][0]["text"]
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
        logger.warning("External stakeholder roleplay fallback: %s", type(exc).__name__)
        return None
    return None
