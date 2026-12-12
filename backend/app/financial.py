from __future__ import annotations

import re
from dataclasses import asdict, dataclass
from math import ceil
from typing import Any

import numpy as np

from .schemas import (
    BusinessInput,
    CashFlowRequest,
    CostDiscoveryRequest,
    CostItem,
    IdeaAnalysisRequest,
    MonteCarloRequest,
    ReadinessInput,
    SandboxCompareRequest,
)

DIRECT_CATEGORIES = {"Ingredients", "Materials", "Product", "Labour", "Packaging", "Manufacturing"}
RECOVERABLE_PRODUCT_CATEGORIES = {"Ingredients", "Materials", "Product", "Inventory", "Manufacturing"}


@dataclass(frozen=True)
class UnitEconomics:
    gross_revenue_per_unit: float
    expected_net_revenue_per_unit: float
    direct_cost_per_unit: float
    customer_acquisition_cost_per_unit: float
    return_related_cost_per_unit: float
    cash_variable_cost_per_unit: float
    economic_variable_cost_per_unit: float
    gross_margin_per_unit: float
    gross_margin_pct: float
    cash_contribution_per_unit: float
    economic_contribution_per_unit: float
    cash_contribution_margin_pct: float
    contribution_margin_pct: float
    monthly_revenue: float
    effective_monthly_fixed_costs: float
    monthly_cash_fixed_costs: float
    monthly_cash_profit: float
    monthly_economic_profit: float
    founder_original_estimated_profit: float
    startup_investment: float
    estimated_monthly_roi_pct: float | None
    cost_breakdown: list[dict[str, Any]]
    fixed_and_startup_breakdown: list[dict[str, Any]]


def _money(value: float) -> float:
    return round(float(value), 2)


def variable_costs(business: BusinessInput) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for cost in business.costs:
        if cost.kind == "per_unit":
            value = cost.amount
        elif cost.kind == "per_order":
            value = cost.amount / business.units_per_order
        elif cost.kind == "percentage":
            value = business.selling_price * cost.amount
        else:
            continue
        rows.append(
            {
                "name": cost.name,
                "category": cost.category,
                "kind": cost.kind,
                "amount": cost.amount,
                "is_cash": cost.is_cash,
                "per_unit": _money(value),
            }
        )
    return rows


def fixed_and_startup_costs(business: BusinessInput) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for cost in business.costs:
        if cost.kind in {"monthly", "startup"}:
            rows.append(
                {
                    "name": cost.name,
                    "category": cost.category,
                    "kind": cost.kind,
                    "amount": _money(cost.amount),
                    "is_cash": cost.is_cash,
                }
            )
    return rows


def calculate_unit_economics(business: BusinessInput) -> dict[str, Any]:
    rows = variable_costs(business)
    non_unit_rows = fixed_and_startup_costs(business)

    # Refunded revenue is deducted once here and never counted again as an expense.
    net_revenue = (
        business.selling_price * (1 - business.discount_rate) * (1 - business.refund_rate)
    )

    recoverable_product_base = sum(
        r["per_unit"]
        for r in rows
        if r["is_cash"] and r["category"] in RECOVERABLE_PRODUCT_CATEGORIES
    )
    return_shipping_per_sale = business.return_shipping_cost * business.refund_rate
    recovered_inventory_credit = recoverable_product_base * business.recoverable_return_rate
    net_return_adjustment = return_shipping_per_sale - recovered_inventory_credit

    base_cash_cost = sum(r["per_unit"] for r in rows if r["is_cash"])
    base_economic_cost = sum(r["per_unit"] for r in rows)

    cash_cost = max(0.0, base_cash_cost + net_return_adjustment)
    economic_cost = max(0.0, base_economic_cost + net_return_adjustment)

    direct_cost = sum(r["per_unit"] for r in rows if r["category"] in DIRECT_CATEGORIES)
    cac_cost = sum(
        r["per_unit"]
        for r in rows
        if any(k in f"{r['name']} {r['category']}".lower() for k in ("acquisition", "marketing", "cac", "affiliate"))
    )
    return_related = sum(
        r["per_unit"]
        for r in rows
        if any(k in f"{r['name']} {r['category']}".lower() for k in ("return", "refund", "damage", "replacement"))
    ) + max(0.0, net_return_adjustment)

    extra_monthly_economic = sum(r["amount"] for r in non_unit_rows if r["kind"] == "monthly")
    extra_monthly_cash = sum(
        r["amount"] for r in non_unit_rows if r["kind"] == "monthly" and r["is_cash"]
    )
    extra_startup_cash = sum(
        r["amount"] for r in non_unit_rows if r["kind"] == "startup" and r["is_cash"]
    )

    effective_monthly_fixed = business.monthly_fixed_costs + extra_monthly_economic
    monthly_cash_fixed = business.monthly_fixed_costs + extra_monthly_cash
    effective_startup = business.startup_investment + extra_startup_cash

    gross_margin_unit = net_revenue - direct_cost
    cash_contribution = net_revenue - cash_cost
    economic_contribution = net_revenue - economic_cost
    monthly_revenue = net_revenue * business.monthly_sales
    monthly_cash_profit = cash_contribution * business.monthly_sales - monthly_cash_fixed
    monthly_economic_profit = (
        economic_contribution * business.monthly_sales - effective_monthly_fixed
    )

    roi = (
        monthly_economic_profit / effective_startup * 100
        if effective_startup > 0
        else None
    )
    first_direct = rows[0]["per_unit"] if rows else 0.0

    breakdown = list(rows)
    if abs(net_return_adjustment) >= 0.01:
        breakdown.append(
            {
                "name": "Net return logistics / recovery",
                "category": "Returns",
                "kind": "per_unit",
                "amount": _money(net_return_adjustment),
                "is_cash": True,
                "per_unit": _money(net_return_adjustment),
            }
        )

    result = UnitEconomics(
        gross_revenue_per_unit=_money(business.selling_price),
        expected_net_revenue_per_unit=_money(net_revenue),
        direct_cost_per_unit=_money(direct_cost),
        customer_acquisition_cost_per_unit=_money(cac_cost),
        return_related_cost_per_unit=_money(return_related),
        cash_variable_cost_per_unit=_money(cash_cost),
        economic_variable_cost_per_unit=_money(economic_cost),
        gross_margin_per_unit=_money(gross_margin_unit),
        gross_margin_pct=_money(gross_margin_unit / net_revenue * 100 if net_revenue else 0),
        cash_contribution_per_unit=_money(cash_contribution),
        economic_contribution_per_unit=_money(economic_contribution),
        cash_contribution_margin_pct=_money(
            cash_contribution / net_revenue * 100 if net_revenue else 0
        ),
        contribution_margin_pct=_money(
            economic_contribution / net_revenue * 100 if net_revenue else 0
        ),
        monthly_revenue=_money(monthly_revenue),
        effective_monthly_fixed_costs=_money(effective_monthly_fixed),
        monthly_cash_fixed_costs=_money(monthly_cash_fixed),
        monthly_cash_profit=_money(monthly_cash_profit),
        monthly_economic_profit=_money(monthly_economic_profit),
        founder_original_estimated_profit=_money(business.selling_price - first_direct),
        startup_investment=_money(effective_startup),
        estimated_monthly_roi_pct=_money(roi) if roi is not None else None,
        cost_breakdown=breakdown,
        fixed_and_startup_breakdown=non_unit_rows,
    )
    return asdict(result)


def _minimum_viable_price(business: BusinessInput, fixed_costs: float) -> float:
    pct_rate_sum = sum(c.amount for c in business.costs if c.kind == "percentage")
    fixed_unit_sum = sum(
        c.amount if c.kind == "per_unit" else c.amount / business.units_per_order
        for c in business.costs
        if c.kind in {"per_unit", "per_order"}
    )
    return_adj = business.return_shipping_cost * business.refund_rate
    fixed_burden_per_unit = fixed_costs / business.monthly_sales if business.monthly_sales > 0 else 0.0
    net_multiplier = (1 - business.discount_rate) * (1 - business.refund_rate) - pct_rate_sum
    if net_multiplier <= 0:
        return _money(fixed_unit_sum + return_adj + fixed_burden_per_unit)
    return _money((fixed_unit_sum + return_adj + fixed_burden_per_unit) / net_multiplier)


def calculate_break_even(business: BusinessInput) -> dict[str, Any]:
    unit = calculate_unit_economics(business)
    contribution = unit["economic_contribution_per_unit"]
    cash_contribution = unit["cash_contribution_per_unit"]
    net_revenue = unit["expected_net_revenue_per_unit"]
    fixed_costs = unit["effective_monthly_fixed_costs"]
    startup_inv = unit["startup_investment"]
    mvp_price = _minimum_viable_price(business, fixed_costs)
    max_var_cost = _money(
        net_revenue - (fixed_costs / business.monthly_sales)
        if business.monthly_sales > 0
        else net_revenue
    )

    if contribution <= 0:
        max_q = max(business.monthly_sales * 1.4, 50)
        return {
            "achievable": False,
            "message": "Break-even is not achievable under your current business assumptions.",
            "units": None,
            "cash_break_even_units": ceil(unit["monthly_cash_fixed_costs"] / cash_contribution)
            if cash_contribution > 0
            else None,
            "revenue": None,
            "sales_per_day": None,
            "sales_per_week": None,
            "recovery_months": None,
            "minimum_viable_price": mvp_price,
            "maximum_sustainable_variable_cost": max_var_cost,
            "margin_of_safety_units": None,
            "margin_of_safety_pct": None,
            "chart": [
                {
                    "units": _money(quantity),
                    "revenue": _money(quantity * net_revenue),
                    "total_cost": _money(
                        fixed_costs + quantity * unit["economic_variable_cost_per_unit"]
                    ),
                }
                for quantity in np.linspace(0, max_q, 25)
            ],
        }

    units = ceil(fixed_costs / contribution) if fixed_costs > 0 else 0
    cash_units = (
        ceil(unit["monthly_cash_fixed_costs"] / cash_contribution)
        if cash_contribution > 0 and unit["monthly_cash_fixed_costs"] > 0
        else 0
    )
    monthly_profit = unit["monthly_economic_profit"]
    recovery = (
        startup_inv / monthly_profit
        if startup_inv > 0 and monthly_profit > 0
        else None
    )
    safety_units = business.monthly_sales - units
    safety_pct = (
        safety_units / business.monthly_sales * 100
        if business.monthly_sales > 0
        else None
    )

    return {
        "achievable": True,
        "message": "Break-even is achievable under the current assumptions.",
        "units": units,
        "cash_break_even_units": cash_units,
        "revenue": _money(units * net_revenue),
        "sales_per_day": _money(units / 30),
        "sales_per_week": _money(units / 4.33),
        "recovery_months": _money(recovery) if recovery is not None else None,
        "minimum_viable_price": mvp_price,
        "maximum_sustainable_variable_cost": max_var_cost,
        "margin_of_safety_units": _money(safety_units),
        "margin_of_safety_pct": _money(safety_pct) if safety_pct is not None else None,
        "chart": [
            {
                "units": _money(quantity),
                "revenue": _money(quantity * net_revenue),
                "total_cost": _money(
                    fixed_costs + quantity * unit["economic_variable_cost_per_unit"]
                ),
            }
            for quantity in np.linspace(0, max(units * 1.8, business.monthly_sales * 1.2, 10), 30)
        ],
    }


def _clone(business: BusinessInput, **updates: Any) -> BusinessInput:
    return business.model_copy(update=updates)


MITIGATION_LIBRARY = {
    "price": "Test willingness-to-pay with 5 pre-orders before discounting; bundle value rather than cutting unit price.",
    "demand": "Secure paid reservations or campus group drops before committing recurring fixed overhead.",
    "ingredient": "Lock supplier quotes at batch quantities and standardize portion weights to cap material drift.",
    "material": "Compare at least three local wholesalers and design around interchangeable raw inputs.",
    "acquisition": "Prioritize warm referrals, campus ambassadors, and repeat buyers before paid ads.",
    "delivery": "Offer scheduled pickup points or minimum-order free-delivery thresholds.",
    "wastage": "Produce in smaller pre-sold batches until daily demand variance narrows.",
    "returns": "Tighten product specs, sizing/quality photos, and pre-dispatch inspection.",
}


def sensitivity_analysis(business: BusinessInput) -> dict[str, Any]:
    base = calculate_unit_economics(business)
    base_be = calculate_break_even(business)
    scenarios: list[tuple[str, BusinessInput, str]] = []

    for keyword, label, increase in [
        ("ingredient", "Ingredient cost +20%", 0.20),
        ("material", "Raw material cost +20%", 0.20),
        ("product", "Product cost +20%", 0.20),
        ("acquisition", "Customer acquisition cost +30%", 0.30),
        ("delivery", "Delivery charge +30%", 0.30),
        ("wastage", "Wastage +₹5 per unit", None),
    ]:
        costs = []
        found = False
        for cost in business.costs:
            if keyword in f"{cost.name} {cost.category}".lower():
                amount = cost.amount + 5 if increase is None else cost.amount * (1 + increase)
                costs.append(cost.model_copy(update={"amount": amount}))
                found = True
            else:
                costs.append(cost)
        if found:
            scenarios.append((label, _clone(business, costs=costs), keyword))

    scenarios.extend(
        [
            ("Selling price -10%", _clone(business, selling_price=business.selling_price * 0.9), "price"),
            ("Demand -25%", _clone(business, monthly_sales=business.monthly_sales * 0.75), "demand"),
            (
                "Return rate +5pp",
                _clone(
                    business,
                    refund_rate=min(1.0, business.refund_rate + 0.05),
                ),
                "returns",
            ),
        ]
    )

    impacts = []
    for label, scenario, key in scenarios:
        result = calculate_unit_economics(scenario)
        be = calculate_break_even(scenario)
        change = result["monthly_economic_profit"] - base["monthly_economic_profit"]
        cash_after_month = (
            business.available_cash - unit_startup_cash(scenario) + result["monthly_cash_profit"]
        )
        impacts.append(
            {
                "assumption": label,
                "key": key,
                "monthly_profit": result["monthly_economic_profit"],
                "profit_change": _money(change),
                "absolute_impact": _money(abs(change)),
                "contribution_margin_pct": result["contribution_margin_pct"],
                "break_even_units": be["units"],
                "projected_month1_cash": _money(cash_after_month),
                "severity": "critical"
                if result["monthly_economic_profit"] < 0
                or abs(change) > max(abs(base["monthly_economic_profit"]), 1) * 0.5
                else "high"
                if abs(change) > max(abs(base["monthly_economic_profit"]), 1) * 0.25
                else "moderate",
                "mitigation": MITIGATION_LIBRARY.get(
                    key,
                    "Validate this assumption with a small paid pilot before scaling.",
                ),
            }
        )

    impacts.sort(key=lambda row: row["absolute_impact"], reverse=True)
    top = impacts[0] if impacts else None
    insight = (
        f"Your business is most sensitive to {top['assumption'].lower()}. "
        f"This would change estimated monthly profit by ₹{abs(top['profit_change']):,.0f} "
        f"(to ₹{top['monthly_profit']:,.0f}/month) under current assumptions."
        if top
        else "Add variable costs to calculate sensitivity."
    )

    unit_buffer = (
        base["monthly_economic_profit"] / business.monthly_sales
        if business.monthly_sales > 0
        else 0.0
    )
    thresholds = {
        "minimum_viable_price": base_be["minimum_viable_price"],
        "maximum_variable_cost_per_unit": base_be["maximum_sustainable_variable_cost"],
        "minimum_monthly_sales_units": base_be["units"],
        "max_unit_cost_increase_before_loss": _money(max(0.0, unit_buffer)),
    }

    price_deltas = [-0.15, -0.10, 0.0, 0.10, 0.15]
    demand_deltas = [-0.30, -0.15, 0.0, 0.15, 0.30]
    heatmap = []
    for p_delta in price_deltas:
        row_cells = []
        for d_delta in demand_deltas:
            sim = _clone(
                business,
                selling_price=max(1.0, business.selling_price * (1 + p_delta)),
                monthly_sales=max(0.0, business.monthly_sales * (1 + d_delta)),
            )
            sim_u = calculate_unit_economics(sim)
            row_cells.append(
                {
                    "demand_delta_pct": int(round(d_delta * 100)),
                    "monthly_profit": sim_u["monthly_economic_profit"],
                }
            )
        heatmap.append(
            {
                "price_delta_pct": int(round(p_delta * 100)),
                "cells": row_cells,
            }
        )

    return {
        "base_monthly_profit": base["monthly_economic_profit"],
        "risks": impacts,
        "top_three_fragile": impacts[:3],
        "critical_thresholds": thresholds,
        "heatmap": heatmap,
        "insight": insight,
    }


def unit_startup_cash(business: BusinessInput) -> float:
    return business.startup_investment + sum(
        c.amount for c in business.costs if c.kind == "startup" and c.is_cash
    )


def monte_carlo(request: MonteCarloRequest) -> dict[str, Any]:
    rng = np.random.default_rng(request.seed)
    business = request.business
    base = calculate_unit_economics(business)
    n = request.iterations

    defaults = {
        "monthly_demand": (
            business.monthly_sales * 0.7,
            business.monthly_sales,
            business.monthly_sales * 1.2,
        ),
        "selling_price": (
            business.selling_price * 0.9,
            business.selling_price,
            business.selling_price * 1.05,
        ),
        "variable_cost": (
            base["economic_variable_cost_per_unit"] * 0.95,
            base["economic_variable_cost_per_unit"],
            base["economic_variable_cost_per_unit"] * 1.2,
        ),
    }

    used_ranges: dict[str, dict[str, float]] = {}
    samples: dict[str, np.ndarray] = {}
    for name, fallback in defaults.items():
        configured = request.variables.get(name)
        values = (
            (configured.minimum, configured.likely, configured.maximum)
            if configured
            else fallback
        )
        used_ranges[name] = {
            "minimum": _money(values[0]),
            "likely": _money(values[1]),
            "maximum": _money(values[2]),
        }
        if values[0] == values[2]:
            samples[name] = np.full(n, values[1], dtype=float)
        else:
            samples[name] = rng.triangular(*values, size=n)

    for name, value_range in request.variables.items():
        if name not in samples:
            used_ranges[name] = {
                "minimum": _money(value_range.minimum),
                "likely": _money(value_range.likely),
                "maximum": _money(value_range.maximum),
            }
            if value_range.minimum == value_range.maximum:
                samples[name] = np.full(n, value_range.likely, dtype=float)
            else:
                samples[name] = rng.triangular(
                    value_range.minimum, value_range.likely, value_range.maximum, size=n
                )

    demand = np.maximum(0.0, samples["monthly_demand"])
    price = np.maximum(0.01, samples["selling_price"])
    variable = np.maximum(0.0, samples["variable_cost"])

    # Additive delta shocks when optional sub-variables (cac_delta, delivery_delta) are configured
    if "supplier_cost_multiplier" in samples:
        variable = variable * np.maximum(0.1, samples["supplier_cost_multiplier"])

    return_rate = np.clip(samples.get("return_rate", np.full(n, business.refund_rate)), 0.0, 1.0)
    net_revenue = price * (1 - business.discount_rate) * (1 - return_rate)
    fixed_costs = base["effective_monthly_fixed_costs"]

    contribution = net_revenue - variable
    profits = demand * contribution - fixed_costs

    break_even_reached = (contribution > 0) & (
        demand
        >= np.divide(
            fixed_costs,
            contribution,
            out=np.full_like(contribution, np.inf),
            where=contribution > 0,
        )
    )

    non_cash_unit = max(
        0.0,
        base["economic_variable_cost_per_unit"] - base["cash_variable_cost_per_unit"],
    )
    cash_profits = demand * (net_revenue - np.maximum(0.0, variable - non_cash_unit)) - base["monthly_cash_fixed_costs"]
    ending_month1_cash = business.available_cash - base["startup_investment"] + cash_profits
    cash_shortfall_prob = float(np.mean(ending_month1_cash < 0) * 100)

    hist, edges = np.histogram(profits, bins=24)
    percentiles = {str(p): _money(np.percentile(profits, p)) for p in [5, 10, 25, 50, 75, 90, 95]}

    prob_profit = _money(np.mean(profits > 0) * 100)
    median_profit = _money(np.median(profits))
    plain_summary = (
        f"Across {n:,} simulated months, your venture generates an operating surplus in "
        f"{prob_profit}% of scenarios, with a median monthly outcome of ₹{median_profit:,.0f} "
        f"(90% interval: ₹{percentiles['5']:,.0f} to ₹{percentiles['95']:,.0f})."
    )

    return {
        "iterations": n,
        "seed": request.seed,
        "ranges_used": used_ranges,
        "probability_of_profit_pct": prob_profit,
        "probability_of_loss_pct": _money(np.mean(profits < 0) * 100),
        "probability_of_break_even_pct": _money(np.mean(break_even_reached) * 100),
        "probability_of_cash_shortfall_pct": _money(cash_shortfall_prob),
        "expected_profit": _money(np.mean(profits)),
        "median_profit": median_profit,
        "std_dev_profit": _money(np.std(profits)),
        "best_sampled_outcome": _money(np.max(profits)),
        "worst_sampled_outcome": _money(np.min(profits)),
        "percentiles": percentiles,
        "histogram": [
            {
                "lower": _money(edges[i]),
                "upper": _money(edges[i + 1]),
                "midpoint": _money((edges[i] + edges[i + 1]) / 2),
                "count": int(hist[i]),
            }
            for i in range(len(hist))
        ],
        "plain_language_summary": plain_summary,
        "disclaimer": (
            "These probabilities are conditional on your selected assumptions and are not "
            "empirically validated predictions of startup success."
        ),
    }


def cash_flow_forecast(request: CashFlowRequest) -> dict[str, Any]:
    opening = request.available_cash - request.startup_investment
    balances = []
    shortage_month = None
    revenue_queue = [0.0] * request.payment_delay_months
    expense_queue = [0.0] * request.supplier_credit_months
    current_revenue = request.monthly_revenue

    for month in range(1, request.months + 1):
        revenue_queue.append(current_revenue)
        receipts = revenue_queue.pop(0)

        expense_queue.append(request.monthly_cash_expenses)
        operating_cash_out = expense_queue.pop(0)
        one_time = request.one_time_payments.get(month, 0.0)
        payments = operating_cash_out + one_time

        closing = opening + receipts - payments
        balances.append(
            {
                "month": month,
                "label": f"M{month}",
                "opening": _money(opening),
                "receipts": _money(receipts),
                "payments": _money(payments),
                "net_cash_flow": _money(receipts - payments),
                "closing": _money(closing),
            }
        )
        if closing < 0 and shortage_month is None:
            shortage_month = month
        opening = closing
        current_revenue *= 1 + request.revenue_growth_rate

    burn = max(0.0, request.monthly_cash_expenses - request.monthly_revenue)
    runway = request.available_cash / burn if burn > 0 else None
    min_closing = min((row["closing"] for row in balances), default=opening)
    minimum_funding = max(0.0, -min_closing)
    working_capital_buffer = max(
        0.0,
        request.monthly_cash_expenses * max(1, request.payment_delay_months),
    )

    horizons = {
        "day_30": balances[0]["closing"] if len(balances) >= 1 else _money(opening),
        "day_90": balances[2]["closing"] if len(balances) >= 3 else balances[-1]["closing"],
        "month_6": balances[5]["closing"] if len(balances) >= 6 else balances[-1]["closing"],
        "month_12": balances[11]["closing"] if len(balances) >= 12 else balances[-1]["closing"],
    }

    return {
        "periods": balances,
        "horizons": horizons,
        "shortage_month": shortage_month,
        "monthly_net_burn": _money(burn),
        "runway_months": _money(runway) if runway is not None else None,
        "no_projected_net_burn": burn == 0,
        "minimum_funding_required": _money(minimum_funding),
        "recommended_working_capital": _money(working_capital_buffer),
        "note": (
            "Unpaid founder time is excluded from cash payments. Enter inventory either as "
            "scheduled batch outlays or unit COGS—never both."
        ),
    }


def readiness_score(data: ReadinessInput) -> dict[str, Any]:
    unit = calculate_unit_economics(data.business)
    be = calculate_break_even(data.business)

    financial = 0
    financial += 10 if unit["economic_contribution_per_unit"] > 0 else 0
    financial += (
        8
        if be["achievable"] and be["units"] is not None and be["units"] <= data.business.monthly_sales
        else 0
    )
    financial += 7 if data.business.available_cash >= unit["startup_investment"] else 0

    customer_items = [
        ("Target audience identified", data.target_audience_identified, 5),
        ("Customer interviews completed", data.customer_interviews_completed, 5),
        ("Demand tested with real offer", data.demand_tested, 5),
        ("Pre-orders or purchase commitments obtained", data.purchase_commitments, 5),
        ("First genuine paying customer acquired", data.paying_customer, 5),
    ]
    cost_items = [
        ("Direct unit costs itemized", bool(data.business.costs), 5),
        ("Hidden & selling costs reviewed", data.hidden_costs_reviewed, 5),
        ("Supplier quotations verified", data.supplier_quotes_collected, 5),
        ("Monthly recurring fixed costs calculated", data.recurring_expenses_calculated, 5),
    ]
    operational_items = [
        ("Minimum viable product / sample ready", data.mvp_prepared, 4),
        ("Primary sales channel selected", data.sales_channel_identified, 4),
        ("Order fulfilment workflow defined", data.fulfilment_defined, 4),
        ("Basic safety / campus / legal compliance checked", data.compliance_checked, 3),
    ]
    risk_items = [
        ("Sensitivity analysis reviewed", data.sensitivity_completed, 4),
        ("10–15% contingency reserve allocated", data.contingency_budget, 4),
        ("12-month cash runway & delays checked", data.runway_reviewed, 4),
        ("Mitigation plan for top fragile assumption set", data.mitigation_actions_identified, 3),
    ]

    customer = sum(pts for _, ok, pts in customer_items if ok)
    cost = sum(pts for _, ok, pts in cost_items if ok)
    operational = sum(pts for _, ok, pts in operational_items if ok)
    risk = sum(pts for _, ok, pts in risk_items if ok)
    score = financial + customer + cost + operational + risk

    classification = (
        "Not ready"
        if score < 40
        else "Requires improvement"
        if score < 60
        else "Moderately ready"
        if score < 80
        else "Ready for a controlled pilot"
    )

    critical = []
    if unit["economic_contribution_per_unit"] <= 0:
        critical.append(
            "Unit economic contribution is zero or negative — every sale loses economic value."
        )
    if data.business.available_cash < unit["startup_investment"]:
        shortfall = unit["startup_investment"] - data.business.available_cash
        critical.append(
            f"Available cash is ₹{shortfall:,.0f} below required startup investment."
        )
    if be["achievable"] and be["units"] and be["units"] > data.business.monthly_sales:
        critical.append(
            f"Operating break-even ({be['units']} units) exceeds expected monthly demand ({data.business.monthly_sales:.0f} units)."
        )

    all_checks = customer_items + cost_items + operational_items + risk_items
    strengths = [label for label, ok, _ in all_checks if ok]
    if unit["economic_contribution_per_unit"] > 0:
        strengths.insert(0, f"Positive economic contribution (₹{unit['economic_contribution_per_unit']:,.0f}/unit)")

    missing = [
        {"action": label, "points_gain": pts}
        for label, ok, pts in sorted(all_checks, key=lambda x: x[2], reverse=True)
        if not ok
    ]

    return {
        "score": score,
        "classification": classification,
        "breakdown": {
            "financial_viability": financial,
            "customer_validation": customer,
            "cost_preparedness": cost,
            "operational_readiness": operational,
            "risk_preparedness": risk,
        },
        "max_points": {
            "financial_viability": 25,
            "customer_validation": 25,
            "cost_preparedness": 20,
            "operational_readiness": 15,
            "risk_preparedness": 15,
        },
        "strengths": strengths[:6],
        "weaknesses": [m["action"] for m in missing[:5]],
        "improvement_actions": missing[:6],
        "critical_risks": critical,
        "disclaimer": "This is a proposed educational rubric, not a validated success probability.",
    }


def compare_sandbox_scenarios(request: SandboxCompareRequest) -> dict[str, Any]:
    base = request.base

    if request.scenarios:
        candidates = [(s.name, s.summary, s.business) for s in request.scenarios]
    else:
        # Build transparent strategy variants from current base assumptions
        pickup_costs = [
            c.model_copy(update={"amount": 0})
            if "delivery" in f"{c.name} {c.category}".lower()
            else c
            for c in base.costs
        ]
        preorder_costs = [
            c.model_copy(update={"amount": round(c.amount * 0.4, 2)})
            if "wastage" in f"{c.name} {c.category}".lower()
            else c
            for c in base.costs
        ]
        marketplace_costs = [
            c.model_copy(update={"amount": round(c.amount * 0.4, 2)})
            if any(k in f"{c.name} {c.category}".lower() for k in ("acquisition", "marketing"))
            else c
            for c in base.costs
        ] + [
            CostItem(
                name="Marketplace commission",
                amount=0.12,
                kind="percentage",
                category="Platform",
                is_cash=True,
            )
        ]
        premium_costs = [
            c.model_copy(update={"amount": round(c.amount * 1.25, 2)})
            if "packaging" in f"{c.name} {c.category}".lower()
            else c
            for c in base.costs
        ]

        candidates = [
            (
                "Current Base Plan",
                "Your active assumptions with no strategic modifications.",
                base,
            ),
            (
                "Campus Pickup Hub",
                "Eliminates per-order delivery expense via scheduled pickup points with a 4% pickup price discount.",
                _clone(
                    base,
                    name=f"{base.name} · Pickup",
                    selling_price=round(base.selling_price * 0.96, 2),
                    sales_channel="Campus pickup hub",
                    costs=pickup_costs,
                ),
            ),
            (
                "Pre-Order Batch Drop",
                "Collects paid reservations before production, cutting upfront startup capital by 50% and wastage by 60%.",
                _clone(
                    base,
                    name=f"{base.name} · Pre-Orders",
                    startup_investment=round(base.startup_investment * 0.5, 2),
                    costs=preorder_costs,
                ),
            ),
            (
                "Marketplace Listing",
                "Lists on an aggregator (12% platform fee) while reducing direct customer acquisition spend by 60%.",
                _clone(
                    base,
                    name=f"{base.name} · Marketplace",
                    sales_channel="Marketplace app",
                    costs=marketplace_costs,
                ),
            ),
            (
                "Premium Bundle (+15% Price)",
                "Upgrades packaging (+25%) and raises price by 15%, stress-tested against a conservative 15% volume drop.",
                _clone(
                    base,
                    name=f"{base.name} · Premium",
                    selling_price=round(base.selling_price * 1.15, 2),
                    monthly_sales=round(base.monthly_sales * 0.85),
                    costs=premium_costs,
                ),
            ),
        ]

    evaluated = []
    for idx, (name, summary, scenario_biz) in enumerate(candidates):
        u = calculate_unit_economics(scenario_biz)
        be = calculate_break_even(scenario_biz)
        mc = monte_carlo(
            MonteCarloRequest(
                business=scenario_biz,
                iterations=1500,
                seed=1602 + idx,
            )
        )
        cf = cash_flow_forecast(
            CashFlowRequest(
                available_cash=scenario_biz.available_cash,
                startup_investment=u["startup_investment"],
                monthly_revenue=u["monthly_revenue"],
                monthly_cash_expenses=u["cash_variable_cost_per_unit"] * scenario_biz.monthly_sales
                + u["monthly_cash_fixed_costs"],
                months=12,
            )
        )
        evaluated.append(
            {
                "name": name,
                "summary": summary,
                "selling_price": scenario_biz.selling_price,
                "monthly_sales": scenario_biz.monthly_sales,
                "startup_investment": u["startup_investment"],
                "contribution_per_unit": u["economic_contribution_per_unit"],
                "contribution_margin_pct": u["contribution_margin_pct"],
                "monthly_economic_profit": u["monthly_economic_profit"],
                "monthly_cash_profit": u["monthly_cash_profit"],
                "break_even_units": be["units"],
                "recovery_months": be["recovery_months"],
                "probability_of_profit_pct": mc["probability_of_profit_pct"],
                "runway_months": cf["runway_months"],
                "no_projected_net_burn": cf["no_projected_net_burn"],
                "minimum_funding_required": cf["minimum_funding_required"],
                "business": scenario_biz.model_dump(),
            }
        )

    def _score(item: dict[str, Any]) -> float:
        obj = request.objective
        if obj == "max_profit":
            return item["monthly_economic_profit"]
        if obj == "min_risk":
            return item["probability_of_profit_pct"] * 100 - item["minimum_funding_required"]
        if obj == "min_capital":
            return -item["startup_investment"] * 10 + item["monthly_cash_profit"]
        if obj == "fastest_recovery":
            rec = item["recovery_months"]
            return -(rec if rec is not None else 9999)
        if obj == "lowest_breakeven":
            be_u = item["break_even_units"]
            return -(be_u if be_u is not None else 999_999)
        # balanced composite
        be_penalty = (item["break_even_units"] or 999) * 4
        return (
            item["monthly_economic_profit"]
            + item["probability_of_profit_pct"] * 35
            - item["startup_investment"] * 0.25
            - be_penalty
        )

    ranked = sorted(evaluated, key=_score, reverse=True)
    winner = ranked[0]
    explanation = (
        f"For your '{request.objective.replace('_', ' ')}' objective, '{winner['name']}' ranks #1 "
        f"with ₹{winner['contribution_per_unit']:,.0f}/unit economic contribution, "
        f"₹{winner['monthly_economic_profit']:,.0f}/month estimated surplus, "
        f"break-even at {winner['break_even_units'] if winner['break_even_units'] is not None else 'N/A'} units, "
        f"and {winner['probability_of_profit_pct']}% conditional profit probability."
    )

    return {
        "objective": request.objective,
        "recommended": winner["name"],
        "explanation": explanation,
        "scenarios": evaluated,
        "ranked_names": [r["name"] for r in ranked],
        "notice": "Demand changes are never silently assumed unless explicitly stated in the scenario summary.",
    }


def discover_hidden_costs(request: CostDiscoveryRequest) -> dict[str, Any]:
    cat = f"{request.category} {request.business_model}".lower()
    channel = request.sales_channel.lower()
    price = request.selling_price

    items: list[dict[str, Any]] = []

    if any(k in cat for k in ("food", "snack", "kitchen", "bake", "beverage")):
        items.extend(
            [
                {"group": "Direct", "name": "Protective food-grade packaging & labels", "kind": "per_unit", "amount": round(max(5.0, price * 0.08), 2), "category": "Packaging", "is_cash": True, "why": "Containers, napkins, seals, and allergen stickers often add 6–10% per order."},
                {"group": "Hidden Operational", "name": "Spoilage & unsold batch wastage", "kind": "per_unit", "amount": round(max(4.0, price * 0.05), 2), "category": "Wastage", "is_cash": True, "why": "Perishable batches rarely achieve 100% sell-through on campus."},
                {"group": "Hidden Operational", "name": "Cooking gas / kitchen electricity", "kind": "per_unit", "amount": round(max(2.5, price * 0.03), 2), "category": "Utilities", "is_cash": True, "why": "Home utility bills rise directly with batch prep volume."},
                {"group": "Fixed & Startup", "name": "FSSAI basic registration & hygiene kit", "kind": "startup", "amount": 600.0, "category": "Compliance", "is_cash": True, "why": "Mandatory food registration and basic gloves/hairnets/containers."},
            ]
        )
    elif any(k in cat for k in ("saas", "digital", "app", "software")):
        items.extend(
            [
                {"group": "Direct", "name": "Cloud hosting / API token usage", "kind": "per_unit", "amount": round(max(15.0, price * 0.06), 2), "category": "Software", "is_cash": True, "why": "Variable compute, storage, Email/SMS OTP, or AI inference per user."},
                {"group": "Hidden Operational", "name": "Customer onboarding & support time", "kind": "per_unit", "amount": round(max(30.0, price * 0.10), 2), "category": "Labour", "is_cash": False, "why": "Unpaid founder debugging and user support is an economic cost."},
                {"group": "Fixed & Startup", "name": "Domain, transactional email & tooling", "kind": "monthly", "amount": 1200.0, "category": "Software", "is_cash": True, "why": "Recurring SaaS infrastructure paid even in zero-sale months."},
            ]
        )
    elif any(k in cat for k in ("service", "tutor", "coach", "freelance", "photo", "event", "marketing")):
        items.extend(
            [
                {"group": "Hidden Operational", "name": "Unbilled prep, revisions & client calls", "kind": "per_unit", "amount": round(price * 0.18, 2), "category": "Labour", "is_cash": False, "why": "Service founders often price delivery hours while ignoring prep and revisions."},
                {"group": "Hidden Operational", "name": "Local commute & client travel", "kind": "per_unit", "amount": round(min(150.0, price * 0.05), 2), "category": "Transportation", "is_cash": True, "why": "Auto/metro/fuel expenses per on-site session."},
                {"group": "Fixed & Startup", "name": "Software subscriptions & portfolio hosting", "kind": "monthly", "amount": 800.0, "category": "Software", "is_cash": True, "why": "Design, editing, scheduling, or conferencing tools."},
            ]
        )
    else:
        items.extend(
            [
                {"group": "Direct", "name": "Outer shipping mailer & tape", "kind": "per_unit", "amount": round(max(10.0, price * 0.04), 2), "category": "Packaging", "is_cash": True, "why": "Protective transit packaging prevents costly damage claims."},
                {"group": "Hidden Operational", "name": "Transit damage & replacement buffer", "kind": "per_unit", "amount": round(max(8.0, price * 0.03), 2), "category": "Returns", "is_cash": True, "why": "Damaged items require replacement stock plus reshipping."},
                {"group": "Hidden Operational", "name": "Imputed founder fulfilment labour", "kind": "per_unit", "amount": round(max(15.0, price * 0.07), 2), "category": "Labour", "is_cash": False, "why": "Economic cost of packing, cataloguing, and answering DMs."},
            ]
        )

    # Channel-specific selling costs
    items.append(
        {
            "group": "Selling",
            "name": "UPI / Payment gateway MDR & settlement fee",
            "kind": "percentage",
            "amount": 0.025,
            "category": "Payment fees",
            "is_cash": True,
            "why": "Payment links, cards, and wallets typically deduct 2–3%.",
        }
    )
    if any(k in channel for k in ("market", "swiggy", "zomato", "amazon", "etsy", "platform")):
        items.append(
            {
                "group": "Selling",
                "name": "Marketplace aggregator commission",
                "kind": "percentage",
                "amount": 0.15,
                "category": "Platform",
                "is_cash": True,
                "why": "Marketplaces charge 10–25% commission per completed order.",
            }
        )
    if any(k in channel for k in ("instagram", "social", "online", "website", "d2c", "direct")):
        items.append(
            {
                "group": "Selling",
                "name": "Customer acquisition / sample & promo spend",
                "kind": "per_unit",
                "amount": round(max(8.0, price * 0.08), 2),
                "category": "Marketing",
                "is_cash": True,
                "why": "Reels boosts, creator samples, or first-buyer referrals per acquired order.",
            }
        )

    return {
        "items": items,
        "anti_double_counting_rules": [
            "Do not enter both a per-unit CAC and the same monthly marketing budget in fixed costs.",
            "Refunded revenue is deducted from net revenue via refund rate—do not re-add the full sale price as a return cost.",
            "Founder working time is marked non-cash (economic) so it reduces economic profit without distorting cash runway.",
        ],
    }


def analyze_business_idea(request: IdeaAnalysisRequest) -> dict[str, Any]:
    raw = request.idea.strip()
    text = raw.lower()

    # Extract rupee / numeric clues deterministically
    money_matches = re.findall(r"(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)\s*(k)?", text)
    extracted_amounts: list[float] = []
    for num_str, k_flag in money_matches:
        val = float(num_str.replace(",", ""))
        if k_flag:
            val *= 1000
        extracted_amounts.append(val)

    budget = request.budget
    if budget is None:
        budget_match = re.search(
            r"(?:budget|capital|invest(?:ment)?|savings|start with)\D{0,20}?([\d,]+)\s*(k)?",
            text,
        )
        if budget_match:
            budget = float(budget_match.group(1).replace(",", "")) * (1000 if budget_match.group(2) else 1)
        elif extracted_amounts:
            budget = max(extracted_amounts)
        else:
            budget = 5000.0

    price_match = re.search(
        r"(?:price|sell(?:ing)?(?:\s+at|\s+for)?|charge|pack(?:s)?\s+at)\D{0,15}?([\d,]+)",
        text,
    )
    if any(w in text for w in ("food", "snack", "tiffin", "kitchen", "bake", "coffee", "juice", "cookie")):
        category = "Homemade food"
        business_model = "Product sales"
        default_price = 100.0
        default_sales = 200
        suggested_name = "Campus Craft Kitchen"
        sales_channel = "Campus WhatsApp & pickup"
        target_customers = "Hostel residents & evening study groups"
    elif any(w in text for w in ("cloth", "thrift", "apparel", "t-shirt", "merch", "jewel", "craft", "candle")):
        category = "Clothing & Thrift Store"
        business_model = "Curated product drops"
        default_price = 599.0
        default_sales = 45
        suggested_name = "ThreadDrop Studio"
        sales_channel = "Instagram DMs & campus pop-ups"
        target_customers = "College students seeking affordable statement wear"
    elif any(w in text for w in ("tutor", "coach", "teach", "class", "exam", "mentor")):
        category = "Tutoring & Coaching"
        business_model = "Fee per session / cohort"
        default_price = 499.0
        default_sales = 35
        suggested_name = "PeerEdge Coaching"
        sales_channel = "Student referrals & demo workshops"
        target_customers = "First-year students & competitive exam aspirants"
    elif any(w in text for w in ("freelanc", "design", "video", "edit", "social media", "agency", "photo")):
        category = "Freelancing & Creative Service"
        business_model = "Retainer / fixed-scope project"
        default_price = 4500.0
        default_sales = 5
        suggested_name = "LaunchFrame Creative"
        sales_channel = "Direct outreach & portfolio referrals"
        target_customers = "Local D2C brands, creators, and campus clubs"
    elif any(w in text for w in ("saas", "app", "software", "ai", "platform", "tool", "template", "notion", "ebook")):
        category = "Digital & SaaS"
        business_model = "Subscription / digital download"
        default_price = 399.0
        default_sales = 50
        suggested_name = "StackPulse Micro-SaaS"
        sales_channel = "Communities, student forums & direct demos"
        target_customers = "Students, freelancers, or niche small businesses"
    else:
        category = "Local Micro-Venture"
        business_model = "Direct product / service sales"
        default_price = 250.0
        default_sales = 80
        suggested_name = "FirstStep Venture"
        sales_channel = "Direct outreach & referrals"
        target_customers = "One narrowly defined local or campus buyer segment"

    selling_price = (
        float(price_match.group(1).replace(",", ""))
        if price_match and float(price_match.group(1).replace(",", "")) != budget
        else default_price
    )
    selling_price = max(20.0, selling_price)

    location = request.location or (
        "College Campus" if any(w in text for w in ("college", "campus", "hostel", "uni")) else "Local / Hybrid"
    )
    hours = request.working_hours_weekly if request.working_hours_weekly is not None else 14.0

    discovered = discover_hidden_costs(
        CostDiscoveryRequest(
            category=category,
            business_model=business_model,
            sales_channel=sales_channel,
            selling_price=selling_price,
        )
    )["items"]

    direct_core = {
        "name": "Core material / fulfilment cost",
        "kind": "per_unit",
        "amount": round(selling_price * (0.35 if "Product" in business_model or "Curated" in business_model else 0.15), 2),
        "category": "Ingredients" if "food" in category.lower() else "Materials",
        "is_cash": True,
        "group": "Direct",
        "why": "Estimated direct cost per unit delivered—replace with actual supplier quotes.",
    }
    suggested_costs = [direct_core] + [c for c in discovered if c["kind"] in {"per_unit", "percentage"}]

    draft_business = BusinessInput(
        name=suggested_name,
        description=raw,
        category=category,
        business_model=business_model,
        target_customers=target_customers,
        location=location,
        sales_channel=sales_channel,
        stage="Idea Validation",
        working_hours_weekly=hours,
        selling_price=selling_price,
        monthly_sales=default_sales,
        monthly_fixed_costs=round(min(max(budget * 0.35, 800.0), 6000.0), 2),
        startup_investment=round(budget * 0.6, 2),
        available_cash=round(budget, 2),
        costs=[
            CostItem(
                name=item["name"],
                amount=item["amount"],
                kind=item["kind"],
                category=item["category"],
                is_cash=item["is_cash"],
            )
            for item in suggested_costs[:6]
        ],
    )

    return {
        "extracted": {
            "suggested_name": suggested_name,
            "category": category,
            "business_model": business_model,
            "target_customers": target_customers,
            "location": location,
            "initial_budget": round(budget, 2),
            "selling_price": selling_price,
            "expected_monthly_sales": default_sales,
            "sales_channel": sales_channel,
            "working_hours_weekly": hours,
        },
        "suggestions": {
            "category": category,
            "revenue_model": business_model,
            "target_customers": target_customers,
            "required_resources": [
                "Minimum viable sample or prototype",
                "Verified supplier / fulfilment cost sheet",
                "Direct payment collection (UPI QR / payment link)",
                "Simple order & expense tracking ledger",
            ],
            "cost_categories": [item["name"] for item in suggested_costs],
            "suggested_cost_items": suggested_costs,
            "risks": [
                "Unvalidated willingness to pay at the target price",
                "Hidden packaging, delivery, wastage, and payment fee leakage",
                "Founder study/work schedule bottleneck during exam weeks",
            ],
            "sales_channels": [sales_channel, "Warm peer referrals", "Campus interest groups"],
            "validation_assumptions": [
                f"Target buyers will pay ₹{selling_price:,.0f} without heavy discounting.",
                f"Direct unit cost stays near ₹{direct_core['amount']:,.0f} at initial small-batch quantities.",
                f"Reaching {default_sales} monthly sales fits within {hours:.0f} weekly founder hours.",
            ],
        },
        "draft_business": draft_business.model_dump(),
        "preview_unit_economics": calculate_unit_economics(draft_business),
        "preview_break_even": calculate_break_even(draft_business),
        "budget_detected": round(budget, 2),
        "confidence": "heuristic-illustrative",
        "notice": "All extracted figures and suggestions are illustrative planning estimates—not verified market data. Review, edit, or reject any item before saving.",
    }


def evaluate_transaction_ledger(business: BusinessInput, rows: list[Any]) -> dict[str, Any]:
    unit = calculate_unit_economics(business)
    paid_sales = [r for r in rows if r.transaction_type == "sale" and r.payment_status == "paid"]
    all_sales = [r for r in rows if r.transaction_type == "sale"]
    other_income = [r for r in rows if r.transaction_type == "other_income"]
    expenses = [r for r in rows if r.transaction_type == "expense"]
    refunds = [r for r in rows if r.transaction_type == "refund"]

    actual_sales_rev = sum(r.amount for r in all_sales)
    actual_other_inc = sum(r.amount for r in other_income)
    actual_expense_total = sum(r.amount for r in expenses)
    actual_refund_total = sum(r.amount for r in refunds)

    net_actual_revenue = actual_sales_rev + actual_other_inc - actual_refund_total
    actual_profit = net_actual_revenue - actual_expense_total

    planned_monthly_cash_expense = (
        unit["cash_variable_cost_per_unit"] * business.monthly_sales
        + unit["monthly_cash_fixed_costs"]
    )
    planned_monthly_revenue = unit["monthly_revenue"]

    paid_inflow = sum(
        r.amount
        for r in rows
        if r.transaction_type in {"sale", "other_income"} and r.payment_status == "paid"
    )
    paid_outflow = sum(
        r.amount
        for r in rows
        if r.transaction_type in {"expense", "refund"} and r.payment_status == "paid"
    )
    remaining_cash = business.available_cash + paid_inflow - paid_outflow

    budget_Denominator = max(planned_monthly_cash_expense, business.available_cash, 1.0)
    budget_utilization_pct = actual_expense_total / budget_Denominator * 100

    sold_units = sum(r.quantity if r.quantity else 1.0 for r in all_sales)
    marketing_spend = sum(
        r.amount
        for r in expenses
        if any(k in f"{r.category} {r.description}".lower() for k in ("market", "ad", "promo", "cac", "influencer"))
    )
    inventory_spend = sum(
        r.amount
        for r in expenses
        if any(k in f"{r.category} {r.description}".lower() for k in ("invent", "stock", "equip", "raw", "ingredient", "material", "product"))
    )
    actual_cac = marketing_spend / sold_units if sold_units > 0 else (marketing_spend if marketing_spend > 0 else 0.0)

    by_category: dict[str, float] = {}
    for r in expenses:
        by_category[r.category] = round(by_category.get(r.category, 0.0) + r.amount, 2)

    warnings: list[dict[str, str]] = []
    if planned_monthly_cash_expense > 0 and actual_expense_total > planned_monthly_cash_expense:
        warnings.append(
            {
                "code": "budget_overrun",
                "severity": "critical",
                "title": "Spending exceeds planned monthly budget",
                "detail": f"Actual expenses (₹{actual_expense_total:,.0f}) have exceeded your planned monthly cash budget (₹{planned_monthly_cash_expense:,.0f}).",
            }
        )
    if len(paid_sales) == 0 and business.available_cash > 0 and inventory_spend > business.available_cash * 0.4:
        warnings.append(
            {
                "code": "pre_validation_inventory",
                "severity": "high",
                "title": "Heavy inventory spend before first paid sale",
                "detail": f"You have spent ₹{inventory_spend:,.0f} on stock/materials before recording a single paid customer order.",
            }
        )
    projected_cac = unit["customer_acquisition_cost_per_unit"]
    if projected_cac > 0 and actual_cac > projected_cac * 1.25:
        warnings.append(
            {
                "code": "cac_drift",
                "severity": "high",
                "title": "Actual customer acquisition cost exceeds plan",
                "detail": f"Realized marketing spend per unit sold is ₹{actual_cac:,.0f} vs projected ₹{projected_cac:,.0f}.",
            }
        )
    if remaining_cash <= max(500.0, business.available_cash * 0.15):
        warnings.append(
            {
                "code": "cash_low",
                "severity": "critical" if remaining_cash <= 0 else "high",
                "title": "Cash balance approaching zero",
                "detail": f"Estimated remaining cash is ₹{remaining_cash:,.0f}. Pause discretionary spend and prioritize cash sales.",
            }
        )
    if rows and actual_sales_rev < planned_monthly_revenue * 0.25 and actual_expense_total > planned_monthly_cash_expense * 0.5:
        warnings.append(
            {
                "code": "revenue_lag",
                "severity": "moderate",
                "title": "Revenue pacing behind expense burn",
                "detail": "Over 50% of planned monthly expenses are spent while revenue remains below 25% of monthly target.",
            }
        )

    return {
        "actual_revenue": _money(actual_sales_rev + actual_other_inc),
        "net_actual_revenue": _money(net_actual_revenue),
        "actual_expenses": _money(actual_expense_total),
        "actual_refunds": _money(actual_refund_total),
        "actual_profit": _money(actual_profit),
        "remaining_cash": _money(remaining_cash),
        "planned_monthly_revenue": _money(planned_monthly_revenue),
        "planned_monthly_expenses": _money(planned_monthly_cash_expense),
        "planned_monthly_profit": _money(unit["monthly_cash_profit"]),
        "budget_utilization_pct": _money(budget_utilization_pct),
        "sold_units": _money(sold_units),
        "actual_cac": _money(actual_cac),
        "projected_cac": _money(projected_cac),
        "first_rupee_achieved": len(paid_sales) > 0,
        "paid_sales_count": len(paid_sales),
        "expense_by_category": [
            {"category": k, "amount": v}
            for k, v in sorted(by_category.items(), key=lambda x: x[1], reverse=True)
        ],
        "warnings": warnings,
    }
