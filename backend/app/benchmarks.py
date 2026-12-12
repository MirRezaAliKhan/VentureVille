"""Real-world benchmarks from the public datasets in ``datasets/external``.

The numbers here feed the game and simulators (loan pricing) and the
``/api/datasets/checks`` report that compares model assumptions with the data.
If the files are missing, documented fallback values are used and every
benchmark says so in its ``source`` field.
"""

from __future__ import annotations

import csv
import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA_DIR = Path(os.getenv("EXTERNAL_DATA_DIR", Path(__file__).resolve().parents[2] / "datasets" / "external"))
CSV_NAME = "worldbank_indicators.csv"
MANIFEST_NAME = "manifest.json"
DOWNLOADABLE = {CSV_NAME, MANIFEST_NAME}

INDIA = "IND"
WORLD = "WLD"
LOWER_MIDDLE_INCOME = "XN"

# Students borrow without collateral, so they pay more than the average bank rate.
# This premium is an assumption, not a value from the dataset.
UNSECURED_PREMIUM_PP = 12.0

FALLBACKS: dict[str, tuple[int, float]] = {
    "FR.INR.LEND": (2022, 8.57),
    "FP.CPI.TOTL.ZG": (2025, 2.4),
    "IC.REG.DURS.MA.DY": (2019, 17.47),
    "IC.REG.COST.PC.MA.ZS": (2019, 7.2),
    "NY.GNP.PCAP.CN": (2025, 233055.23),
    "IC.FRM.FIN.FIN10": (2014, 255.1),
    "IC.FRM.FIN.FIN11": (2014, 84.7),
}

SERIES_FOR_CHARTS = [
    ("FP.CPI.TOTL.ZG", "Consumer price inflation", "% per year"),
    ("FR.INR.LEND", "Bank lending interest rate", "% per year"),
    ("IC.BUS.NDNS.ZS", "New companies registered", "per 1,000 people aged 15-64"),
    ("SL.UEM.1524.ZS", "Youth unemployment (15-24)", "% of youth labour force"),
    ("NY.GDP.PCAP.KD.ZG", "Income growth per person", "% per year"),
    ("FS.AST.PRVT.GD.ZS", "Bank credit to private businesses", "% of GDP"),
]


@lru_cache(maxsize=1)
def _load() -> dict[str, Any]:
    path = DATA_DIR / CSV_NAME
    series: dict[str, dict[str, list[tuple[int, float]]]] = {}
    names: dict[str, str] = {}
    used_for: dict[str, str] = {}
    if path.is_file():
        with path.open(encoding="utf-8", newline="") as fh:
            for row in csv.DictReader(fh):
                try:
                    year, value = int(row["year"]), float(row["value"])
                except (KeyError, ValueError):
                    continue
                code = row["indicator_id"]
                series.setdefault(code, {}).setdefault(row["country_iso3"], []).append((year, value))
                names[code] = row.get("indicator_name", code)
                used_for[code] = row.get("used_for", "")
        for by_country in series.values():
            for points in by_country.values():
                points.sort()
    manifest: dict[str, Any] = {}
    manifest_path = DATA_DIR / MANIFEST_NAME
    if manifest_path.is_file():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    return {"series": series, "names": names, "used_for": used_for, "manifest": manifest, "loaded": bool(series)}


def reload() -> None:
    _load.cache_clear()


def points(code: str, country: str = INDIA) -> list[tuple[int, float]]:
    return list(_load()["series"].get(code, {}).get(country, []))


def latest(code: str, country: str = INDIA) -> dict[str, Any]:
    pts = points(code, country)
    if pts:
        year, value = pts[-1]
        return {"value": value, "year": year, "source": "dataset"}
    if country == INDIA and code in FALLBACKS:
        year, value = FALLBACKS[code]
        return {"value": value, "year": year, "source": "fallback"}
    return {"value": None, "year": None, "source": "missing"}


def mean_recent(code: str, years: int = 5, country: str = INDIA) -> float | None:
    pts = points(code, country)[-years:]
    return sum(v for _, v in pts) / len(pts) if pts else None


def loan_annual_rate() -> dict[str, Any]:
    base = latest("FR.INR.LEND")
    rate = (base["value"] or FALLBACKS["FR.INR.LEND"][1]) + UNSECURED_PREMIUM_PP
    return {"annual_pct": round(rate, 2), "bank_rate": base, "premium_pp": UNSECURED_PREMIUM_PP}


def instalment(principal: float, annual_pct: float, periods: int, periods_per_year: int) -> float:
    r = annual_pct / 100 / periods_per_year
    if r == 0:
        return principal / periods
    return principal * r / (1 - (1 + r) ** -periods)


def effective_annual_rate(principal: float, payment: float, periods: int, periods_per_year: int) -> float:
    """Annual percentage rate implied by a fixed repayment schedule (bisection on the periodic rate)."""
    if payment * periods <= principal:
        return 0.0
    lo, hi = 0.0, 1.0
    for _ in range(100):
        mid = (lo + hi) / 2
        if instalment(principal, mid * periods_per_year * 100, periods, periods_per_year) < payment:
            lo = mid
        else:
            hi = mid
    return round(lo * periods_per_year * 100, 2)


def status() -> dict[str, Any]:
    data = _load()
    return {"loaded": data["loaded"], "directory": "datasets/external", "manifest": data["manifest"]}


def indicator_catalogue() -> list[dict[str, Any]]:
    data = _load()
    out = []
    for code, by_country in sorted(data["series"].items()):
        india = by_country.get(INDIA, [])
        out.append({
            "id": code,
            "name": data["names"].get(code, code),
            "used_for": data["used_for"].get(code, ""),
            "observations": sum(len(p) for p in by_country.values()),
            "countries": sorted(by_country),
            "india_latest": {"year": india[-1][0], "value": round(india[-1][1], 2)} if india else None,
        })
    return out


def chart_series() -> list[dict[str, Any]]:
    out = []
    for code, label, unit in SERIES_FOR_CHARTS:
        by_year: dict[int, dict[str, Any]] = {}
        for country, key in ((INDIA, "india"), (WORLD, "world"), (LOWER_MIDDLE_INCOME, "lower_middle_income")):
            for year, value in points(code, country):
                by_year.setdefault(year, {"year": year})[key] = round(value, 2)
        if by_year:
            out.append({"id": code, "label": label, "unit": unit, "points": [by_year[y] for y in sorted(by_year)]})
    return out


def _check(**kw: Any) -> dict[str, Any]:
    kw.setdefault("indicators", [])
    return kw


def model_checks() -> list[dict[str, Any]]:
    """Compare the numbers the game and simulators use with the downloaded data."""
    from . import simulation_engine as se
    from . import tycoon_engine as te

    checks: list[dict[str, Any]] = []
    loan = loan_annual_rate()
    bank = loan["bank_rate"]
    collateral_share = latest("IC.FRM.FIN.FIN11")
    collateral_value = latest("IC.FRM.FIN.FIN10")

    small = te.LOANS["loan_small"]
    game_apr = effective_annual_rate(small["amount"], small["weekly"], small["weeks"], 52)
    checks.append(_check(
        id="game_loan_rate",
        area="Tycoon game · Bank",
        title="Interest on the game's bank loans",
        model_value=f"{game_apr:.1f}% a year",
        data_value=f"{bank['value']:.2f}% bank lending rate ({bank['year']}) + {loan['premium_pp']:.0f} points for no collateral",
        status="calibrated" if abs(game_apr - loan["annual_pct"]) <= 0.5 else "off",
        detail=(
            f"Loan repayments are worked out from India's lending rate. Students have no collateral, and "
            f"{collateral_share['value']:.0f}% of Indian bank loans need some (worth {collateral_value['value']:.0f}% "
            f"of the loan on average, {collateral_share['year']}), so the game adds an unsecured-borrowing premium."
        ),
        indicators=["FR.INR.LEND", "IC.FRM.FIN.FIN11", "IC.FRM.FIN.FIN10"],
    ))

    sim_apr = effective_annual_rate(se.MICRO_LOAN_AMOUNT, se.MICRO_LOAN_EMI, se.MICRO_LOAN_MONTHS, 12)
    checks.append(_check(
        id="sim_micro_loan_rate",
        area="Live Sim Studio · Funding",
        title="Interest on the micro-loan",
        model_value=f"₹{se.MICRO_LOAN_EMI:,.0f} a month for {se.MICRO_LOAN_MONTHS} months ({sim_apr:.1f}% a year)",
        data_value=f"{loan['annual_pct']:.2f}% a year (same calibration as the game)",
        status="calibrated" if abs(sim_apr - loan["annual_pct"]) <= 0.5 else "off",
        detail="The monthly instalment is a standard loan repayment at the data-based rate, so it includes interest.",
        indicators=["FR.INR.LEND"],
    ))

    cpi = latest("FP.CPI.TOTL.ZG")
    cpi_avg = mean_recent("FP.CPI.TOTL.ZG", 5) or cpi["value"]
    cpi_max = max((v for _, v in points("FP.CPI.TOTL.ZG")), default=cpi["value"])
    checks.append(_check(
        id="sim_supplier_shock",
        area="Live Sim Studio · Events",
        title="Supplier price spike event (+20%)",
        model_value="+20% input prices at once",
        data_value=f"Highest yearly inflation since 2000: {cpi_max:.1f}%; last 5 years average {cpi_avg:.1f}%",
        status="stress_test",
        detail=(
            "This is a deliberate stress test. It is bigger than any full year of Indian consumer inflation in the "
            "data, which is realistic for a single supplier (one crop or fuel shock) but not for prices overall."
        ),
        indicators=["FP.CPI.TOTL.ZG"],
    ))

    semester_drift = ((1 + (cpi_avg or 0) / 100) ** (te.TOTAL_WEEKS / 52) - 1) * 100
    checks.append(_check(
        id="game_price_stability",
        area="Tycoon game · Supplier",
        title="Supplier prices stay fixed for the semester",
        model_value="0% change over 12 weeks",
        data_value=f"{semester_drift:.1f}% expected over 12 weeks at {cpi_avg:.1f}% yearly inflation",
        status="aligned" if semester_drift < 2 else "off",
        detail="Inflation over one 12-week semester is small, so holding supplier prices fixed keeps the game simple without misleading players.",
        indicators=["FP.CPI.TOTL.ZG"],
    ))

    days = latest("IC.REG.DURS.MA.DY")
    cost_pct = latest("IC.REG.COST.PC.MA.ZS")
    gni = latest("NY.GNP.PCAP.CN")
    company_cost = (cost_pct["value"] or 0) / 100 * (gni["value"] or 0)
    checks.append(_check(
        id="game_licence",
        area="Tycoon game · Licence Office",
        title="Licence fee and paperwork",
        model_value=f"₹{te.LICENSE_FEE:,.0f}, ready the same week",
        data_value=(
            f"Registering a company: {days['value']:.1f} days and {cost_pct['value']:.1f}% of income per person "
            f"({cost_pct['year']}) ≈ ₹{company_cost:,.0f} at {gni['year']} incomes"
        ),
        status="context",
        detail=(
            "The game licence is a street-stall permit (like a basic FSSAI registration), not a company "
            "incorporation. The data shows what it costs to formalise later, which players should plan for."
        ),
        indicators=["IC.REG.DURS.MA.DY", "IC.REG.COST.PC.MA.ZS", "NY.GNP.PCAP.CN"],
    ))

    density = latest("IC.BUS.NDNS.ZS")
    density_world = latest("IC.BUS.NDNS.ZS", WORLD)
    unemployment = latest("SL.UEM.1524.ZS")
    if density["value"] is not None and density_world["value"] is not None:
        checks.append(_check(
            id="context_density",
            area="Why this matters",
            title="How often new companies are registered",
            model_value="—",
            data_value=(
                f"India {density['value']:.2f} vs world {density_world['value']:.2f} per 1,000 working-age people "
                f"({density['year']}); youth unemployment {unemployment['value']:.1f}%"
            ),
            status="context",
            detail="Formal start-up registration in India is rare compared with the world average, while youth unemployment stays high. Low-risk practice is the gap VentureVille targets.",
            indicators=["IC.BUS.NDNS.ZS", "SL.UEM.1524.ZS"],
        ))

    rejected = latest("IC.FRM.FIN.FIN21")
    constraint = latest("IC.FRM.FIN.FIN16")
    if rejected["value"] is not None:
        checks.append(_check(
            id="game_loan_approval",
            area="Tycoon game · Bank",
            title="Bank always approves the loan",
            model_value="Approved every time",
            data_value=(
                f"{rejected['value']:.1f}% of recent loan applications rejected; {constraint['value']:.1f}% of firms "
                f"call finance a major constraint ({rejected['year']})"
            ),
            status="simplified",
            detail="Most applications in the data are approved, so automatic approval is a fair simplification. The bank's advice tells players that real lenders ask for collateral.",
            indicators=["IC.FRM.FIN.FIN21", "IC.FRM.FIN.FIN16"],
        ))

    for c in checks:
        c["sources"] = [{"indicator": code, **latest(code)} for code in c["indicators"]]
    return checks
