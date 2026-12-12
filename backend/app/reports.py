from __future__ import annotations

import csv
import html
import io
from datetime import datetime, timezone
from typing import Any

from .financial import (
    calculate_break_even,
    calculate_unit_economics,
    cash_flow_forecast,
    monte_carlo,
    readiness_score,
    sensitivity_analysis,
)
from .schemas import BusinessInput, CashFlowRequest, MonteCarloRequest, ReadinessInput


def _esc(val: Any) -> str:
    return html.escape(str(val))


def build_executive_report_html(business: BusinessInput) -> str:
    unit = calculate_unit_economics(business)
    be = calculate_break_even(business)
    sens = sensitivity_analysis(business)
    mc = monte_carlo(MonteCarloRequest(business=business, iterations=5000, seed=1602))
    cf = cash_flow_forecast(
        CashFlowRequest(
            available_cash=business.available_cash,
            startup_investment=unit["startup_investment"],
            monthly_revenue=unit["monthly_revenue"],
            monthly_cash_expenses=unit["cash_variable_cost_per_unit"] * business.monthly_sales
            + unit["monthly_cash_fixed_costs"],
            months=12,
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
    generated_at = datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC")

    cost_rows_html = "".join(
        f"""<tr>
            <td>{_esc(c['name'])}</td>
            <td>{_esc(c['category'])}</td>
            <td>{_esc(c['kind'])}</td>
            <td>{'Cash' if c['is_cash'] else 'Economic (Imputed)'}</td>
            <td style="text-align:right">₹{c['per_unit']:,.2f}</td>
        </tr>"""
        for c in unit["cost_breakdown"]
    )

    risk_rows_html = "".join(
        f"""<tr>
            <td>{_esc(r['assumption'])}</td>
            <td><span class="pill {_esc(r['severity'])}">{_esc(r['severity'].upper())}</span></td>
            <td style="text-align:right">₹{r['profit_change']:,.0f}</td>
            <td style="text-align:right">₹{r['monthly_profit']:,.0f}</td>
            <td style="text-align:right">{r['break_even_units'] if r['break_even_units'] is not None else 'Unachievable'}</td>
            <td>{_esc(r['mitigation'])}</td>
        </tr>"""
        for r in sens["risks"]
    )

    cf_rows_html = "".join(
        f"""<tr>
            <td>Month {p['month']}</td>
            <td style="text-align:right">₹{p['opening']:,.0f}</td>
            <td style="text-align:right">₹{p['receipts']:,.0f}</td>
            <td style="text-align:right">₹{p['payments']:,.0f}</td>
            <td style="text-align:right;font-weight:600;color:{'#b42318' if p['closing'] < 0 else '#0a6e53'}">₹{p['closing']:,.0f}</td>
        </tr>"""
        for p in cf["periods"]
    )

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>{_esc(business.name)} — VentureVille Feasibility Report</title>
<style>
  :root {{ --green:#0c8b69; --navy:#0d292e; --ink:#122d30; --muted:#5c6f70; --line:#dce5e1; }}
  * {{ box-sizing:border-box; }}
  body {{ font:14px/1.55 'Segoe UI', system-ui, sans-serif; color:var(--ink); max-width:960px; margin:32px auto; padding:0 24px; background:#fff; }}
  header {{ display:flex; justify-content:space-between; align-items:flex-start; border-bottom:3px solid var(--green); padding-bottom:18px; margin-bottom:24px; }}
  .brand {{ font-size:12px; font-weight:800; letter-spacing:1.4px; text-transform:uppercase; color:var(--green); }}
  h1 {{ margin:6px 0 4px; font-size:28px; color:var(--navy); }}
  h2 {{ margin:28px 0 10px; font-size:17px; color:var(--navy); border-bottom:1px solid var(--line); padding-bottom:6px; }}
  p {{ margin:0 0 10px; }}
  .toolbar {{ display:flex; gap:10px; margin-bottom:20px; }}
  .btn {{ background:var(--green); color:#fff; border:0; border-radius:8px; padding:10px 16px; font-weight:700; }}
  .grid {{ display:grid; grid-template-columns:repeat(4,1fr); gap:12px; margin:14px 0; }}
  .kpi {{ border:1px solid var(--line); border-radius:10px; padding:14px; background:#f8fbf9; }}
  .kpi small {{ display:block; font-size:11px; text-transform:uppercase; color:var(--muted); font-weight:700; }}
  .kpi strong {{ display:block; font-size:22px; margin-top:4px; color:var(--navy); }}
  table {{ width:100%; border-collapse:collapse; margin:10px 0 18px; font-size:13px; }}
  th, td {{ border:1px solid var(--line); padding:8px 10px; text-align:left; vertical-align:top; }}
  th {{ background:#f1f6f3; font-weight:700; color:var(--navy); }}
  .pill {{ display:inline-block; padding:2px 7px; border-radius:99px; font-size:10px; font-weight:800; }}
  .pill.critical {{ background:#fde8e8; color:#b42318; }}
  .pill.high {{ background:#fef3c7; color:#92400e; }}
  .pill.moderate {{ background:#e0f2fe; color:#075985; }}
  .callout {{ border-left:4px solid var(--green); background:#f3faf7; padding:12px 16px; border-radius:6px; margin:12px 0; }}
  footer {{ margin-top:32px; padding-top:14px; border-top:1px solid var(--line); font-size:12px; color:var(--muted); }}
  @media print {{ .toolbar {{ display:none; }} body {{ margin:0; padding:12px; }} }}
</style>
</head>
<body>
  <div class="toolbar">
    <span class="btn">Press Ctrl+P (Cmd+P on Mac) to print or save as PDF</span>
  </div>
  <header>
    <div>
      <div class="brand">VentureVille · Feasibility Report</div>
      <h1>{_esc(business.name)}</h1>
      <p>{_esc(business.description or 'Structured entrepreneurship simulation & unit-economics dossier.')}</p>
      <small style="color:var(--muted)">Category: {_esc(business.category)} · Channel: {_esc(business.sales_channel)} · Stage: {_esc(business.stage)}</small>
    </div>
    <div style="text-align:right;font-size:12px;color:var(--muted)">
      <strong>Generated</strong><br/>{generated_at}<br/>Datanyx '26 · PS 1602
    </div>
  </header>

  <h2>1. Executive Feasibility Summary</h2>
  <div class="grid">
    <div class="kpi"><small>Perceived vs True Unit Margin</small><strong>₹{unit['founder_original_estimated_profit']:,.0f} → ₹{unit['economic_contribution_per_unit']:,.0f}</strong></div>
    <div class="kpi"><small>Monthly Economic Surplus</small><strong>₹{unit['monthly_economic_profit']:,.0f}</strong></div>
    <div class="kpi"><small>Operating Break-Even</small><strong>{f"{be['units']} units" if be['units'] is not None else 'Not achievable'}</strong></div>
    <div class="kpi"><small>Readiness Rubric</small><strong>{ready['score']} / 100</strong></div>
  </div>
  <div class="callout">
    <strong>Primary Diagnostic:</strong> {_esc(sens['insight'])}
  </div>

  <h2>2. Unit Economics & Hidden Cost Audit</h2>
  <p>Selling Price: <strong>₹{unit['gross_revenue_per_unit']:,.2f}</strong> · Net Revenue/Unit (after discounts/refunds): <strong>₹{unit['expected_net_revenue_per_unit']:,.2f}</strong> · Cash Variable Cost: <strong>₹{unit['cash_variable_cost_per_unit']:,.2f}</strong> · Economic Variable Cost: <strong>₹{unit['economic_variable_cost_per_unit']:,.2f}</strong> · Contribution Margin: <strong>{unit['contribution_margin_pct']}%</strong>.</p>
  <table>
    <thead><tr><th>Cost Item</th><th>Category</th><th>Basis</th><th>Treatment</th><th style="text-align:right">Per Unit (INR)</th></tr></thead>
    <tbody>{cost_rows_html}</tbody>
  </table>

  <h2>3. Break-Even & Capital Recovery</h2>
  <p>{_esc(be['message'])} Minimum viable price at {business.monthly_sales:.0f} units/month: <strong>₹{be['minimum_viable_price']:,.2f}</strong>. Maximum sustainable variable cost: <strong>₹{be['maximum_sustainable_variable_cost']:,.2f}</strong>. Startup investment: <strong>₹{unit['startup_investment']:,.0f}</strong> (Separate from ₹{unit['effective_monthly_fixed_costs']:,.0f}/month recurring fixed expenses). Estimated payback: <strong>{f"{be['recovery_months']} months" if be['recovery_months'] is not None else 'Requires positive surplus'}</strong>.</p>

  <h2>4. Sensitivity Analysis & Fragility Ranking</h2>
  <table>
    <thead><tr><th>Shock Tested</th><th>Severity</th><th style="text-align:right">Profit Delta</th><th style="text-align:right">Resulting Profit</th><th style="text-align:right">New Break-Even</th><th>Recommended Mitigation</th></tr></thead>
    <tbody>{risk_rows_html}</tbody>
  </table>

  <h2>5. Monte Carlo Simulation (5,000 Seeded Trials · Seed 1602)</h2>
  <div class="grid">
    <div class="kpi"><small>Prob. of Profit</small><strong>{mc['probability_of_profit_pct']}%</strong></div>
    <div class="kpi"><small>Expected Profit</small><strong>₹{mc['expected_profit']:,.0f}</strong></div>
    <div class="kpi"><small>Median Profit (P50)</small><strong>₹{mc['median_profit']:,.0f}</strong></div>
    <div class="kpi"><small>90% Interval (P5–P95)</small><strong>₹{mc['percentiles']['5']:,.0f} to ₹{mc['percentiles']['95']:,.0f}</strong></div>
  </div>
  <p>{_esc(mc['plain_language_summary'])}</p>

  <h2>6. 12-Month Cash Flow & Runway Forecast</h2>
  <p>Starting Available Cash: <strong>₹{business.available_cash:,.0f}</strong> · Startup Outlay: <strong>₹{unit['startup_investment']:,.0f}</strong> · Runway Status: <strong>{'No projected net burn' if cf['no_projected_net_burn'] else f"{cf['runway_months']} months"}</strong> · Minimum Additional Funding Gap: <strong>₹{cf['minimum_funding_required']:,.0f}</strong>.</p>
  <table>
    <thead><tr><th>Period</th><th style="text-align:right">Opening</th><th style="text-align:right">Cash Receipts</th><th style="text-align:right">Cash Payments</th><th style="text-align:right">Closing Cash</th></tr></thead>
    <tbody>{cf_rows_html}</tbody>
  </table>

  <h2>7. Assumptions, Methodology & Limitations</h2>
  <p>1. All calculations are deterministic functions of user-supplied assumptions. Refunded revenue is deducted once from gross revenue and never double-counted as an operating expense.<br/>
     2. Unpaid founder labour is included in economic contribution so founders price sustainably, while excluded from cash payments so cash runway reflects bank balance reality.<br/>
     3. Monte Carlo probabilities are conditional on bounded triangular assumption ranges and are <strong>not empirically calibrated predictions of startup survival</strong>.<br/>
     4. Template values and heuristic suggestions are illustrative educational estimates—validate supplier quotes and customer willingness-to-pay locally before committing capital.</p>

  <footer>VentureVille · Learn business by running one · Educational use, figures are estimates</footer>
</body>
</html>"""


def generate_csv_export(kind: str, business: BusinessInput, extra_rows: list[dict[str, Any]] | None = None) -> str:
    buffer = io.StringIO()
    if kind == "unit-economics":
        unit = calculate_unit_economics(business)
        rows = [
            {
                "venture": business.name,
                "cost_name": c["name"],
                "category": c["category"],
                "kind": c["kind"],
                "is_cash": c["is_cash"],
                "per_unit_inr": c["per_unit"],
            }
            for c in unit["cost_breakdown"]
        ]
        rows.append(
            {
                "venture": business.name,
                "cost_name": "ECONOMIC CONTRIBUTION PER UNIT",
                "category": "Summary",
                "kind": "calculated",
                "is_cash": True,
                "per_unit_inr": unit["economic_contribution_per_unit"],
            }
        )
    elif kind == "cash-flow":
        unit = calculate_unit_economics(business)
        cf = cash_flow_forecast(
            CashFlowRequest(
                available_cash=business.available_cash,
                startup_investment=unit["startup_investment"],
                monthly_revenue=unit["monthly_revenue"],
                monthly_cash_expenses=unit["cash_variable_cost_per_unit"] * business.monthly_sales
                + unit["monthly_cash_fixed_costs"],
                months=12,
            )
        )
        rows = cf["periods"]
    elif kind == "sensitivity":
        rows = sensitivity_analysis(business)["risks"]
    elif kind == "transactions":
        rows = extra_rows or [
            {
                "date": "",
                "description": "No transactions recorded yet",
                "category": "",
                "type": "",
                "amount": 0,
                "status": "",
            }
        ]
    else:
        raise ValueError(f"Unsupported CSV export kind: {kind}")

    writer = csv.DictWriter(buffer, fieldnames=list(rows[0].keys()))
    writer.writeheader()
    writer.writerows(rows)
    return buffer.getvalue()
