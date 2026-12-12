from __future__ import annotations

import csv

from fastapi.testclient import TestClient

from app import benchmarks, simulation_engine as se, tycoon_engine as te
from app.main import app


def test_external_dataset_is_present_and_documented():
    path = benchmarks.DATA_DIR / benchmarks.CSV_NAME
    assert path.is_file(), "run backend/scripts/fetch_external_datasets.py"
    with path.open(encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    assert len(rows) > 100
    assert {"indicator_id", "country_iso3", "year", "value", "used_for"} <= set(rows[0])
    manifest = benchmarks.status()["manifest"]
    raw_files = manifest["datasets"][0]["raw_files"]
    for entry in raw_files:
        if entry.get("status") == "ok":
            assert (benchmarks.DATA_DIR / entry["file"]).is_file()
            assert len(entry["sha256"]) == 64


def test_loans_are_priced_from_the_lending_rate():
    rate = benchmarks.loan_annual_rate()
    assert rate["bank_rate"]["source"] == "dataset"
    assert 5 < rate["bank_rate"]["value"] < 20
    assert rate["annual_pct"] == round(rate["bank_rate"]["value"] + benchmarks.UNSECURED_PREMIUM_PP, 2)

    for ln in te.LOANS.values():
        apr = benchmarks.effective_annual_rate(ln["amount"], ln["weekly"], ln["weeks"], 52)
        assert abs(apr - rate["annual_pct"]) < 1.0
        assert ln["weekly"] * ln["weeks"] > ln["amount"]

    sim_apr = benchmarks.effective_annual_rate(se.MICRO_LOAN_AMOUNT, se.MICRO_LOAN_EMI, se.MICRO_LOAN_MONTHS, 12)
    assert abs(sim_apr - rate["annual_pct"]) < 1.0


def test_effective_rate_round_trips():
    payment = benchmarks.instalment(10_000, 24.0, 12, 12)
    assert abs(benchmarks.effective_annual_rate(10_000, payment, 12, 12) - 24.0) < 0.05
    assert benchmarks.effective_annual_rate(10_000, 10_000 / 12, 12, 12) == 0.0


def test_dataset_endpoints():
    with TestClient(app) as client:
        overview = client.get("/api/datasets")
        assert overview.status_code == 200
        body = overview.json()
        assert body["loaded"] is True
        assert any(i["id"] == "FR.INR.LEND" for i in body["indicators"])
        assert any(s["id"] == "FP.CPI.TOTL.ZG" and s["points"] for s in body["series"])

        checks = client.get("/api/datasets/checks").json()
        by_id = {c["id"]: c for c in checks["items"]}
        assert by_id["game_loan_rate"]["status"] == "calibrated"
        assert by_id["sim_micro_loan_rate"]["status"] == "calibrated"
        assert all(c["status"] != "off" for c in checks["items"])

        csv_file = client.get("/api/datasets/files/worldbank_indicators.csv")
        assert csv_file.status_code == 200
        assert csv_file.text.startswith("indicator_id,")
        assert client.get("/api/datasets/files/..%2Fsample_businesses.csv").status_code == 404
        assert client.get("/api/datasets/files/manifest.json").json()["datasets"]

        levels = client.get("/api/sim/levels").json()
        assert levels["micro_loan"]["monthly_emi"] == se.MICRO_LOAN_EMI


def test_unknown_api_route_is_a_json_404():
    with TestClient(app) as client:
        r = client.get("/api/definitely-not-a-route")
        assert r.status_code == 404
