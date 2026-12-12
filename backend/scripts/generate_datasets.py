from __future__ import annotations

import csv
from pathlib import Path

import numpy as np

from app.demo_data import TEMPLATES

ROOT = Path(__file__).resolve().parents[2] / "datasets"
ROOT.mkdir(exist_ok=True)
SEED = 1602
LAST_UPDATED = "2026-11-28"


def write_csv(name: str, rows: list[dict]) -> None:
    path = ROOT / name
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    template_rows = [
        {
            "slug": item["slug"],
            "name": item["name"],
            "category": item["category"],
            "business_model": item["business_model"],
            "sales_channel": item["sales_channel"],
            "startup_investment_inr": item["startup_investment"],
            "available_cash_inr": item["available_cash"],
            "selling_price_inr": item["selling_price"],
            "expected_monthly_sales": item["monthly_sales"],
            "monthly_fixed_costs_inr": item["monthly_fixed_costs"],
            "first_sale_milestone": item["first_sale"],
            "source": "VentureVille starter template library (illustrative)",
            "source_type": "synthetic_illustrative",
            "confidence": "illustrative_requires_local_validation",
            "last_updated": LAST_UPDATED,
        }
        for item in TEMPLATES
    ]
    write_csv("business_templates.csv", template_rows)

    write_csv(
        "cost_categories.csv",
        [
            {
                "category": name,
                "group": group,
                "cost_basis": kind,
                "cash_or_economic": cash,
                "source_type": "accounting_taxonomy",
                "last_updated": LAST_UPDATED,
            }
            for name, group, kind, cash in [
                ("Ingredients", "Direct", "per_unit", "cash"),
                ("Materials", "Direct", "per_unit", "cash"),
                ("Product", "Direct", "per_unit", "cash"),
                ("Manufacturing", "Direct", "per_unit", "cash"),
                ("Packaging", "Direct", "per_unit", "cash"),
                ("Delivery", "Selling", "per_order", "cash"),
                ("Platform commission", "Selling", "percentage", "cash"),
                ("Payment fees", "Selling", "percentage", "cash"),
                ("Customer acquisition", "Selling", "per_unit", "cash"),
                ("Returns & replacements", "Hidden Operational", "per_unit", "cash"),
                ("Wastage", "Hidden Operational", "per_unit", "cash"),
                ("Founder time", "Hidden Operational", "per_unit", "economic"),
                ("Software & utilities", "Hidden Operational", "monthly", "cash"),
                ("Rent & overhead", "Fixed & Startup", "monthly", "cash"),
                ("Equipment & licences", "Fixed & Startup", "startup", "cash"),
            ]
        ],
    )

    write_csv(
        "risk_scenarios.csv",
        [
            {
                "risk": risk,
                "variable": variable,
                "shock_type": shock_type,
                "change": change,
                "source_type": "deterministic_stress_test",
                "last_updated": LAST_UPDATED,
            }
            for risk, variable, shock_type, change in [
                ("Ingredient / material cost increase", "material_cost", "relative", 0.20),
                ("Customer acquisition cost increase", "customer_acquisition_cost", "relative", 0.30),
                ("Selling price decrease", "selling_price", "relative", -0.10),
                ("Monthly demand decrease", "expected_demand", "relative", -0.25),
                ("Return rate increase", "return_rate", "absolute_pp", 0.05),
                ("Delivery charge increase", "delivery_cost", "relative", 0.30),
                ("Wastage allowance increase", "wastage_cost", "per_unit_inr", 5.0),
            ]
        ],
    )

    rng = np.random.default_rng(SEED)
    categories = np.array(
        [
            "Homemade Food",
            "Campus Cloud Kitchen",
            "Clothing & Thrift",
            "Handmade Craft",
            "Tutoring & Coaching",
            "Freelancing",
            "SaaS & Digital",
            "Local Services",
        ]
    )
    rows = []
    for scenario_id in range(1, 1001):
        selling_price = round(float(rng.triangular(80, 400, 8000)), 2)
        material = round(float(selling_price * rng.uniform(0.08, 0.42)), 2)
        rows.append(
            {
                "scenario_id": scenario_id,
                "business_category": str(rng.choice(categories)),
                "startup_capital_inr": round(float(rng.triangular(1000, 10000, 150000)), 2),
                "selling_price_inr": selling_price,
                "material_cost_inr": material,
                "packaging_cost_inr": round(float(selling_price * rng.uniform(0, 0.10)), 2),
                "delivery_cost_inr": round(float(rng.triangular(0, 25, 180)), 2),
                "platform_fee_rate": round(float(rng.uniform(0, 0.20)), 4),
                "monthly_marketing_cost_inr": round(float(rng.triangular(0, 1500, 15000)), 2),
                "customer_acquisition_cost_inr": round(float(rng.triangular(0, 75, 900)), 2),
                "return_rate": round(float(rng.beta(1.5, 14)), 4),
                "wastage_rate": round(float(rng.beta(1.2, 18)), 4),
                "labour_cost_per_unit_inr": round(float(selling_price * rng.uniform(0, 0.28)), 2),
                "monthly_fixed_expenses_inr": round(float(rng.triangular(0, 5000, 80000)), 2),
                "expected_monthly_demand": int(rng.triangular(5, 90, 1200)),
                "source_type": "synthetic",
                "confidence": "analytical_simulation_only",
                "seed": SEED,
                "last_updated": LAST_UPDATED,
            }
        )
    write_csv("sample_businesses.csv", rows)

    transaction_rows = []
    for transaction_id in range(1, 201):
        transaction_rows.append(
            {
                "transaction_id": transaction_id,
                "scenario_id": int(rng.integers(1, 41)),
                "day": int(rng.integers(1, 91)),
                "type": str(rng.choice(["sale", "expense", "expense", "sale", "refund"])),
                "category": str(rng.choice(["Sales", "Materials", "Marketing", "Delivery", "Packaging"])),
                "amount_inr": round(float(rng.triangular(50, 500, 5000)), 2),
                "source_type": "synthetic",
                "seed": SEED,
                "last_updated": LAST_UPDATED,
            }
        )
    write_csv("sample_transactions.csv", transaction_rows)


if __name__ == "__main__":
    main()
