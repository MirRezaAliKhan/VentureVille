from __future__ import annotations

import uuid
from fastapi.testclient import TestClient

from app.auth import hash_password, verify_password
from app.demo_data import TEMPLATES, campus_bites
from app.financial import (
    analyze_business_idea,
    calculate_break_even,
    calculate_unit_economics,
    cash_flow_forecast,
    compare_sandbox_scenarios,
    discover_hidden_costs,
    monte_carlo,
    readiness_score,
    sensitivity_analysis,
)
from app.main import app
from app.schemas import (
    CashFlowRequest,
    CostDiscoveryRequest,
    CostItem,
    IdeaAnalysisRequest,
    MonteCarloRequest,
    ReadinessInput,
    SandboxCompareRequest,
    VariableRange,
)


def test_campus_bites_exact_results():
    business = campus_bites()
    result = calculate_unit_economics(business)
    break_even = calculate_break_even(business)
    assert result["founder_original_estimated_profit"] == 65
    assert result["cash_variable_cost_per_unit"] == 69
    assert result["economic_variable_cost_per_unit"] == 76
    assert result["cash_contribution_per_unit"] == 31
    assert result["economic_contribution_per_unit"] == 24
    assert result["contribution_margin_pct"] == 24
    assert result["monthly_cash_profit"] == 4300
    assert result["monthly_economic_profit"] == 2200
    assert break_even["units"] == 209
    assert break_even["cash_break_even_units"] == 162


def test_ingredient_increase_matches_demo():
    business = campus_bites()
    costs = [
        cost.model_copy(update={"amount": 50}) if cost.name == "Ingredients" else cost
        for cost in business.costs
    ]
    changed = business.model_copy(update={"costs": costs})
    assert calculate_unit_economics(changed)["economic_contribution_per_unit"] == 9
    assert calculate_break_even(changed)["units"] == 556


def test_percentage_and_per_order_costs_recalculate():
    business = campus_bites()
    costs = business.costs + [
        CostItem(name="Commission", amount=0.10, kind="percentage", category="Platform"),
        CostItem(name="Order flyer", amount=10.0, kind="per_order", category="Marketing"),
    ]
    low = business.model_copy(update={"costs": costs, "units_per_order": 2.0})
    high = low.model_copy(update={"selling_price": 200})
    low_u = calculate_unit_economics(low)
    high_u = calculate_unit_economics(high)
    # 10% of 200 vs 10% of 100 = +10 INR per unit; per_order = 10 / 2 = 5 INR in both
    assert round(high_u["economic_variable_cost_per_unit"] - low_u["economic_variable_cost_per_unit"], 2) == 10.0


def test_zero_and_negative_contribution_break_even_safety():
    # Exact zero contribution: selling_price = 76 matches Campus Bites total economic variable cost
    zero_contrib = campus_bites().model_copy(update={"selling_price": 76})
    be_zero = calculate_break_even(zero_contrib)
    assert calculate_unit_economics(zero_contrib)["economic_contribution_per_unit"] == 0
    assert be_zero["achievable"] is False
    assert be_zero["units"] is None
    assert "not achievable" in be_zero["message"].lower()

    # Negative contribution
    neg_contrib = campus_bites().model_copy(update={"selling_price": 50})
    be_neg = calculate_break_even(neg_contrib)
    assert calculate_unit_economics(neg_contrib)["economic_contribution_per_unit"] == -26
    assert be_neg["achievable"] is False
    assert be_neg["units"] is None


def test_zero_sales_and_zero_net_revenue_edge_cases():
    zero_sales = campus_bites().model_copy(update={"monthly_sales": 0})
    u_zero_sales = calculate_unit_economics(zero_sales)
    be_zero_sales = calculate_break_even(zero_sales)
    assert u_zero_sales["monthly_revenue"] == 0
    assert u_zero_sales["monthly_economic_profit"] == -5000
    assert be_zero_sales["units"] == 209
    assert be_zero_sales["margin_of_safety_pct"] is None

    # 100% discount yields zero net revenue without ZeroDivisionError
    zero_rev = campus_bites().model_copy(update={"discount_rate": 1.0})
    u_zero_rev = calculate_unit_economics(zero_rev)
    assert u_zero_rev["expected_net_revenue_per_unit"] == 0
    assert u_zero_rev["contribution_margin_pct"] == 0
    assert u_zero_rev["gross_margin_pct"] == 0


def test_returns_refunds_and_recoverable_inventory_no_double_counting():
    # 10% refund rate, 5% recoverable inventory on ₹35 ingredients, ₹20 reverse shipping on returns
    biz = campus_bites().model_copy(
        update={
            "refund_rate": 0.10,
            "recoverable_return_rate": 0.05,
            "return_shipping_cost": 20.0,
        }
    )
    u = calculate_unit_economics(biz)
    # Net revenue drops once from 100 to 90 (never deducted again as ₹10 cost)
    assert u["expected_net_revenue_per_unit"] == 90.0
    # Return logistics = 20 * 0.10 = 2.00; recovered ingredient credit = 35 * 0.05 = 1.75 => net +0.25
    assert u["economic_variable_cost_per_unit"] == 76.25
    assert u["economic_contribution_per_unit"] == 13.75


def test_cash_versus_economic_expenses_separation():
    biz = campus_bites()
    u = calculate_unit_economics(biz)
    # Founder time is ₹7/unit non-cash across 300 units = ₹2,100/month difference
    assert u["cash_contribution_per_unit"] - u["economic_contribution_per_unit"] == 7.0
    assert u["monthly_cash_profit"] - u["monthly_economic_profit"] == 2100.0


def test_cash_flow_shortage_delays_and_no_burn():
    loss = cash_flow_forecast(
        CashFlowRequest(
            available_cash=1000,
            monthly_revenue=100,
            monthly_cash_expenses=600,
            months=12,
        )
    )
    assert loss["shortage_month"] == 3
    assert loss["runway_months"] == 2.0
    assert set(loss["horizons"].keys()) == {"day_30", "day_90", "month_6", "month_12"}

    delayed = cash_flow_forecast(
        CashFlowRequest(
            available_cash=1000,
            monthly_revenue=1500,
            monthly_cash_expenses=1200,
            payment_delay_months=1,
            months=3,
        )
    )
    # Month 1 has 0 receipts due to 1-month collection delay -> 1000 - 1200 = -200
    assert delayed["shortage_month"] == 1
    assert delayed["minimum_funding_required"] == 200.0

    profit = cash_flow_forecast(
        CashFlowRequest(
            available_cash=1000,
            monthly_revenue=1000,
            monthly_cash_expenses=600,
            months=6,
        )
    )
    assert profit["no_projected_net_burn"] is True
    assert profit["runway_months"] is None


def test_sensitivity_and_monte_carlo_reproducibility():
    sens = sensitivity_analysis(campus_bites())
    assert len(sens["risks"]) >= 6
    assert len(sens["top_three_fragile"]) == 3
    assert len(sens["heatmap"]) == 5
    # Risks are sorted descending by absolute_impact
    impacts = [r["absolute_impact"] for r in sens["risks"]]
    assert impacts == sorted(impacts, reverse=True)

    req = MonteCarloRequest(
        business=campus_bites(),
        iterations=2000,
        seed=1602,
        variables={"return_rate": VariableRange(minimum=0.0, likely=0.02, maximum=0.08)},
    )
    first = monte_carlo(req)
    second = monte_carlo(req)
    assert first == second
    assert 0 <= first["probability_of_profit_pct"] <= 100
    assert first["percentiles"]["5"] <= first["percentiles"]["50"] <= first["percentiles"]["95"]


def test_readiness_scoring_and_critical_visibility():
    weak_biz = campus_bites().model_copy(update={"selling_price": 50, "available_cash": 1000})
    weak_res = readiness_score(ReadinessInput(business=weak_biz))
    assert weak_res["classification"] == "Not ready"
    assert len(weak_res["critical_risks"]) >= 2

    strong_res = readiness_score(
        ReadinessInput(
            business=campus_bites(),
            target_audience_identified=True,
            customer_interviews_completed=True,
            demand_tested=True,
            purchase_commitments=True,
            paying_customer=True,
            hidden_costs_reviewed=True,
            supplier_quotes_collected=True,
            recurring_expenses_calculated=True,
            mvp_prepared=True,
            sales_channel_identified=True,
            fulfilment_defined=True,
            compliance_checked=True,
            sensitivity_completed=True,
            contingency_budget=True,
            runway_reviewed=True,
            mitigation_actions_identified=True,
        )
    )
    assert strong_res["score"] == 100
    assert strong_res["classification"] == "Ready for a controlled pilot"


def test_idea_analyzer_templates_hidden_costs_and_sandbox():
    assert len(TEMPLATES) == 16
    idea = analyze_business_idea(
        IdeaAnalysisRequest(
            idea="I want to start a homemade snack business in my college with an initial budget of ₹5,000 selling packs at ₹100."
        )
    )
    assert idea["budget_detected"] == 5000.0
    assert idea["extracted"]["selling_price"] == 100.0
    assert "not verified market data" in idea["notice"].lower()

    discovered = discover_hidden_costs(
        CostDiscoveryRequest(
            category="Homemade food",
            business_model="Product sales",
            sales_channel="Marketplace app",
            selling_price=100,
        )
    )
    assert any(item["kind"] == "percentage" for item in discovered["items"])

    sandbox = compare_sandbox_scenarios(
        SandboxCompareRequest(base=campus_bites(), objective="min_capital")
    )
    assert sandbox["recommended"] == "Pre-Order Batch Drop"
    assert len(sandbox["scenarios"]) == 5


def test_password_hashing_and_end_to_end_api_workflows():
    hashed = hash_password("StrongPass#1602")
    assert verify_password("StrongPass#1602", hashed) is True
    assert verify_password("WrongPass", hashed) is False

    client = TestClient(app)

    # 1. Public demo, templates, validation, and keyless mentor fallback
    demo_res = client.get("/api/demo")
    assert demo_res.status_code == 200
    assert demo_res.json()["unit_economics"]["economic_contribution_per_unit"] == 24
    assert client.get("/api/templates").json()["count"] == 16
    assert client.post("/api/financials/unit-economics", json={}).status_code == 422

    mentor_res = client.post(
        "/api/mentor",
        json={"question": "Is my business profitable?", "business": campus_bites().model_dump()},
    )
    assert mentor_res.status_code == 200
    assert mentor_res.json()["provider"] == "local-rule-based"
    assert mentor_res.json()["fallback_used"] is True

    # 2. Register founder account, verify isolated workspace & consent privacy
    unique_email = f"founder-{uuid.uuid4().hex[:8]}@campus.edu"
    reg = client.post(
        "/api/auth/register",
        json={
            "email": unique_email,
            "full_name": "Priya Sharma",
            "password": "FounderPass123",
            "role": "founder",
            "institution": "NIT Test Campus",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    auth_headers = {"Authorization": f"Bearer {token}"}

    # Spoofing user:* workspace header without Bearer token must be rejected
    spoof = client.get("/api/ventures", headers={"X-Workspace-Key": "user:1"})
    assert spoof.status_code == 403

    # Create private venture (share_with_incubator=False by default)
    private_biz = campus_bites().model_copy(update={"name": f"Secret Venture {uuid.uuid4().hex[:4]}"})
    v_res = client.post("/api/ventures", json=private_biz.model_dump(), headers=auth_headers)
    assert v_res.status_code == 201
    v_id = v_res.json()["id"]

    # Another workspace cannot access this venture
    other_ws = client.get(f"/api/ventures/{v_id}/transactions", headers={"X-Workspace-Key": "other-student"})
    assert other_ws.status_code == 404

    incubator = client.post(
        "/api/auth/register",
        json={
            "email": f"mentor-{uuid.uuid4().hex[:8]}@ecell.edu",
            "full_name": "E-Cell Mentor",
            "password": "MentorPass123",
            "role": "incubator",
        },
    )
    assert incubator.status_code == 201
    incubator_headers = {"Authorization": f"Bearer {incubator.json()['access_token']}"}

    # Incubator cohort must NOT expose unconsented venture
    cohort_before = client.get(
        "/api/incubator/cohort?include_demo_cohort=false", headers=incubator_headers
    ).json()
    assert cohort_before["live_access"] is True
    assert all(v["name"] != private_biz.name for v in cohort_before["ventures"])

    # Opt in to incubator sharing -> now visible to incubator accounts only
    consent_res = client.patch(
        f"/api/ventures/{v_id}/consent",
        json={"share_with_incubator": True},
        headers=auth_headers,
    )
    assert consent_res.status_code == 200
    cohort_after = client.get(
        "/api/incubator/cohort?include_demo_cohort=false", headers=incubator_headers
    ).json()
    assert any(v["name"] == private_biz.name for v in cohort_after["ventures"])

    for viewer in ({}, auth_headers):
        restricted = client.get("/api/incubator/cohort?include_demo_cohort=false", headers=viewer).json()
        assert restricted["live_access"] is False
        assert restricted["ventures"] == []

    # 3. Record pre-validation heavy inventory expense -> verify drift warning
    tx1 = client.post(
        "/api/transactions",
        json={
            "venture_id": v_id,
            "description": "Bulk raw ingredients stock",
            "category": "Ingredients",
            "transaction_type": "expense",
            "amount": 2500,
            "payment_status": "paid",
        },
        headers=auth_headers,
    )
    assert tx1.status_code == 201
    warning_codes = {w["code"] for w in tx1.json()["analytics"]["warnings"]}
    assert "pre_validation_inventory" in warning_codes

    # Record first genuine paid sale -> unlocks First Rupee & roadmap milestone 6
    tx2 = client.post(
        "/api/transactions",
        json={
            "venture_id": v_id,
            "description": "First paid hostel snack pack",
            "category": "Sales",
            "transaction_type": "sale",
            "amount": 100,
            "quantity": 1,
            "payment_status": "paid",
        },
        headers=auth_headers,
    )
    assert tx2.status_code == 201
    assert tx2.json()["analytics"]["first_rupee_achieved"] is True

    road_res = client.get(f"/api/ventures/{v_id}/roadmap", headers=auth_headers).json()
    assert road_res["first_rupee_unlocked"] is True

    # 4. Save scenario & export HTML + CSV reports
    scen_res = client.post(
        "/api/scenarios",
        json={
            "venture_id": v_id,
            "name": "High Ingredient Stress",
            "scenario_type": "pessimistic",
            "business": private_biz.model_dump(),
        },
        headers=auth_headers,
    )
    assert scen_res.status_code == 201
    assert len(client.get(f"/api/ventures/{v_id}/scenarios", headers=auth_headers).json()) == 1

    html_rep = client.post("/api/reports/feasibility", json=private_biz.model_dump())
    assert html_rep.status_code == 200
    assert "VentureVille · Feasibility Report" in html_rep.text

    csv_rep = client.post(
        f"/api/reports/csv/transactions?venture_id={v_id}",
        json=private_biz.model_dump(),
        headers=auth_headers,
    )
    assert csv_rep.status_code == 200
    assert "First paid hostel snack pack" in csv_rep.text
