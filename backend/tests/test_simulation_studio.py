from __future__ import annotations

from fastapi.testclient import TestClient

from app.demo_data import campus_bites
from app.main import app


def _ws(key: str) -> dict[str, str]:
    return {"X-Workspace-Key": key}


def test_live_simulation_full_lifecycle_branching_and_lessons():
    biz = campus_bites().model_dump()
    with TestClient(app) as client:
        # 1. Check guided challenge levels
        levels_res = client.get("/api/sim/levels")
        assert levels_res.status_code == 200
        modes = {item["mode"] for item in levels_res.json()["items"]}
        assert {"cash_crunch", "pmf_quest", "price_war", "scale_equity", "sandbox"}.issubset(modes)

        # 2. Start a PMF Quest session
        start = client.post(
            "/api/sim/sessions",
            headers=_ws("guest-simtest01"),
            json={"mode": "pmf_quest", "business": biz, "branch_name": "Main Timeline"},
        )
        assert start.status_code == 201
        session = start.json()
        sid = session["id"]
        assert session["current_turn"] == 0
        assert session["market_intel"]["research_unlocked"]["ab_price_test"] is False
        assert session["state"]["active_dilemma"] is not None

        first_choice_id = session["state"]["active_dilemma"]["choices"][1]["id"]

        # 3. Advance Month 1 with research, GTM split, quality, hiring, and dilemma choice
        t1 = client.post(
            f"/api/sim/sessions/{sid}/turn",
            headers=_ws("guest-simtest01"),
            json={
                "selling_price": 105,
                "marketing_paid_ads": 1200,
                "marketing_organic_content": 800,
                "marketing_direct_sales": 500,
                "marketing_partnerships": 600,
                "product_quality_investment": 1000,
                "team_hires_delta": 1,
                "funding_action": "angel_round",
                "research_action": "ab_price_test",
                "pivot_action": "subscription",
                "dilemma_choice_id": first_choice_id,
            },
        )
        assert t1.status_code == 200
        s1 = t1.json()
        assert s1["current_turn"] == 1
        assert s1["market_intel"]["research_unlocked"]["ab_price_test"] is True
        assert s1["state"]["equity_retained_pct"] < 100.0
        assert s1["state"]["team_helpers"] == 1
        assert len(s1["scorecard"]["axes"]) == 5
        assert len(s1["latest_turn"]["causal_factors"]) >= 2
        assert len(s1["micro_lessons"]) >= 1

        # 4. Advance Month 2
        t2 = client.post(
            f"/api/sim/sessions/{sid}/turn",
            headers=_ws("guest-simtest01"),
            json={
                "selling_price": 110,
                "marketing_paid_ads": 3500,
                "marketing_organic_content": 500,
                "marketing_direct_sales": 0,
                "marketing_partnerships": 500,
                "product_quality_investment": 500,
                "team_hires_delta": 0,
                "funding_action": "none",
                "research_action": "customer_interviews",
                "pivot_action": "none",
            },
        )
        assert t2.status_code == 200
        assert t2.json()["current_turn"] == 2

        # 5. Rewind & Branch from Month 1 into Branch B
        br = client.post(
            f"/api/sim/sessions/{sid}/branch",
            headers=_ws("guest-simtest01"),
            json={"from_turn": 1, "branch_name": "Low-Burn Branch B"},
        )
        assert br.status_code == 201
        branch = br.json()
        assert branch["parent_session_id"] == sid
        assert branch["branch_from_turn"] == 1
        assert branch["current_turn"] == 1
        assert len(branch["history"]) == 1

        # 6. Workspace isolation: another guest cannot read sid
        denied = client.get(f"/api/sim/sessions/{sid}", headers=_ws("guest-otheruser"))
        assert denied.status_code == 404


def test_stakeholder_roleplay_all_three_personas():
    biz = campus_bites().model_dump()
    with TestClient(app) as client:
        personas = client.get("/api/stakeholder/personas")
        assert personas.status_code == 200
        ids = {p["id"] for p in personas.json()["items"]}
        assert ids == {"customer", "investor", "supplier"}

        for persona, msg in [
            ("customer", "What frustrates you most about late-night hostel snacks right now? Would you try a ₹100 pre-order pilot?"),
            ("investor", "Our economic contribution is ₹24/unit (24% margin) with 209-unit break-even and ₹5,000 cash runway."),
            ("supplier", "If we commit to a recurring weekly batch schedule, can you offer an 8% volume discount and 7-day credit terms?"),
        ]:
            res = client.post(
                "/api/stakeholder/roleplay",
                headers=_ws("guest-roleplay01"),
                json={"persona": persona, "message": msg, "business": biz, "turn_number": 1},
            )
            assert res.status_code == 200
            data = res.json()
            assert data["reply"]
            assert data["evaluation"]["scores"]["overall"] >= 70
            assert data["evaluation"]["coaching_tip"]


def test_multiplayer_arena_and_instructor_shock_console():
    with TestClient(app) as client:
        # 1. Trigger an Instructor Market Shock
        sh = client.post(
            "/api/incubator/shocks",
            headers=_ws("guest-mentor01"),
            json={
                "title": "Wholesale Inflation Surge",
                "shock_type": "inflation",
                "description": "Raw material costs jumped 20% across campus.",
                "demand_multiplier": 0.92,
                "cost_multiplier": 1.20,
                "price_pressure": 0.0,
            },
        )
        assert sh.status_code == 201
        shock_id = sh.json()["id"]

        # 2. Create a custom Arena room & join with a 2nd human team
        created = client.post(
            "/api/arena/rooms",
            headers=_ws("guest-arena01"),
            json={
                "name": "Datanyx Final Round Economy",
                "category": "Campus Food & Snacks",
                "player_name": "Team Alpha",
                "venture_name": "Campus Bites",
                "base_price": 100,
                "base_unit_cost": 62,
                "max_rounds": 6,
            },
        )
        assert created.status_code == 201
        room = created.json()
        code = room["code"]
        assert len(room["players"]) == 4

        joined = client.post(
            f"/api/arena/rooms/{code}/join",
            json={"player_name": "Team Beta", "venture_name": "Hostel Bowls"},
        )
        assert joined.status_code == 200
        assert len(joined.json()["players"]) == 5

        # 3. Play Round 1 with aggressive pricing -> triggers Price War + reflects active Instructor Shock
        move = client.post(
            f"/api/arena/rooms/{code}/move",
            headers=_ws("guest-arena01"),
            json={
                "player_id": "human-1",
                "price": 82,
                "ad_spend": 1500,
                "quality_spend": 700,
                "channel": "pickup_hub",
            },
        )
        assert move.status_code == 200
        mdata = move.json()
        assert mdata["current_round"] == 1
        assert mdata["latest_round"]["price_war_active"] is True
        assert "Wholesale Inflation Surge" in mdata["latest_round"]["active_shocks"]
        assert abs(sum(r["market_share_pct"] for r in mdata["latest_round"]["results"]) - 100.0) <= 1.0

        # 4. Toggle & clean up shock
        toggled = client.patch(f"/api/incubator/shocks/{shock_id}/toggle")
        assert toggled.status_code == 200
        assert toggled.json()["active"] is False

        deleted = client.delete(f"/api/incubator/shocks/{shock_id}")
        assert deleted.status_code == 204
