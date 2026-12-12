from __future__ import annotations

from fastapi.testclient import TestClient

from app import strategies, tycoon_engine as te
from app.main import app


def _ws(key: str) -> dict[str, str]:
    return {"X-Workspace-Key": key}


def test_spend_check_flags_classic_mistakes():
    st = te.new_game("chai_cart", "Test Chai", seed=11)

    # Marketing before there is anything to sell
    assert te.assess(st, "posters")["verdict"] == "wasteful"
    # Fest stall outside fest week
    assert te.assess(st, "fest_stall")["verdict"] == "wasteful"
    # Borrowing while sitting on idle cash
    assert te.assess(st, "loan_large")["verdict"] == "wasteful"

    st, _ = te.buy(st, "spot_canteen")
    st, _ = te.buy(st, "equip_basic")
    # A week's worth of perishable stock in one go
    bulk = te.assess(st, "stock_bulk")
    assert bulk["verdict"] == "wasteful"
    assert "stale" in bulk["reasons"][0]["text"]
    # A sensible small batch
    assert te.assess(st, "stock_small")["verdict"] in {"sound", "caution"}
    # Can't afford something
    st["cash"] = 100.0
    blocked = te.assess(st, "equip_pro")
    assert blocked["blocked"] is True


def test_every_decision_gets_a_verdict_and_a_public_domain_principle():
    st = te.new_game("chai_cart", "Verdict Chai", seed=5)
    st, _ = te.buy(st, "posters")
    d = st["last_decision"]
    assert d["verdict"] == "bad" and d["title"] == "Bad decision"
    assert d["principle"]["author"] and d["principle"]["year"] < 1929

    st = te.skip(st, "loan_large")
    assert st["last_decision"]["verdict"] == "good"

    st, _ = te.buy(st, "spot_canteen")
    assert st["last_decision"]["verdict"] in {"good", "risky"}
    st, _ = te.buy(st, "equip_basic")
    st, report = te.advance_week(st)
    assert report["decision"]["verdict"] in {"good", "risky", "bad"}
    assert te.serialize(1, st)["decision"] == report["decision"]

    for p in strategies.library():
        assert p["year"] < 1929 and p["quote"] and p["lesson"]


def test_full_semester_is_playable_and_balanced():
    st = te.new_game("chai_cart", "Steady Chai", seed=42)
    for item in ("spot_canteen", "equip_basic", "license", "survey"):
        st, _ = te.buy(st, item)
    st = te.update_settings(st, price=42, par_level=40)

    while st["status"] == "active":
        st, report = te.advance_week(st)
        assert len(report["days"]) == 7
        assert report["units_sold"] >= 0

    assert st["status"] == "finished"
    final = st["final_report"]
    assert final["weeks_played"] == te.TOTAL_WEEKS
    # A sensible strategy should make money over a semester
    assert final["net_worth"] > te.STARTING_CASH
    assert final["grade"] in {"A", "B", "C"}
    assert st["milestones"]["first_sale"] == 1


def test_reckless_play_loses_money():
    st = te.new_game("chai_cart", "Reckless Chai", seed=42)
    for item in ("spot_gate", "equip_pro", "stock_bulk", "posters"):
        st, _ = te.buy(st, item)
    st = te.update_settings(st, price=25, par_level=0)
    for _ in range(4):
        if st["status"] != "active":
            break
        st, _ = te.advance_week(st)
    assert te.net_worth(st) < te.STARTING_CASH
    assert st["totals"]["wasteful_count"] >= 1


def test_tycoon_api_flow_and_isolation():
    with TestClient(app) as client:
        arche = client.get("/api/tycoon/archetypes")
        assert arche.status_code == 200
        assert len(arche.json()["items"]) == 3

        created = client.post(
            "/api/tycoon/games",
            headers=_ws("guest-tycoon01"),
            json={"archetype": "phone_kiosk", "startup_name": "Cable Corner"},
        )
        assert created.status_code == 201
        game = created.json()
        gid = game["id"]
        assert game["state"]["cash"] == te.STARTING_CASH
        assert {p["id"] for p in game["places"]} >= {"wholesale", "bank", "estates"}

        check = client.post(f"/api/tycoon/games/{gid}/assess", headers=_ws("guest-tycoon01"),
                            json={"item_id": "posters"})
        assert check.status_code == 200
        assert check.json()["verdict"] == "wasteful"

        skipped = client.post(f"/api/tycoon/games/{gid}/skip", headers=_ws("guest-tycoon01"),
                              json={"item_id": "posters"})
        assert skipped.json()["state"]["totals"]["smart_skips"] == 1

        for item in ("spot_hostel", "equip_basic", "stock_small"):
            r = client.post(f"/api/tycoon/games/{gid}/buy", headers=_ws("guest-tycoon01"),
                            json={"item_id": item})
            assert r.status_code == 200, r.text
        assert r.json()["state"]["stock"] == 40

        price = client.post(f"/api/tycoon/games/{gid}/settings", headers=_ws("guest-tycoon01"),
                            json={"price": 229})
        assert price.json()["state"]["price"] == 229

        week = client.post(f"/api/tycoon/games/{gid}/advance", headers=_ws("guest-tycoon01"))
        assert week.status_code == 200
        data = week.json()
        assert data["state"]["week"] == 2
        assert data["latest_report"]["week"] == 1
        assert any(e["label"].startswith("Sales") for e in data["ledger"]) or data["latest_report"]["units_sold"] == 0

        bad = client.post(f"/api/tycoon/games/{gid}/buy", headers=_ws("guest-tycoon01"),
                          json={"item_id": "not_a_thing"})
        assert bad.status_code == 400

        other = client.get(f"/api/tycoon/games/{gid}", headers=_ws("guest-someoneelse"))
        assert other.status_code == 404
