# Data Science and Financial Methodology

## 1. Unit Economics & Anti-Double-Counting Invariants

Let $P$ be gross selling price, $d \in [0, 1]$ be discount rate, and $r \in [0, 1]$ be expected refund/return rate.

$$\text{Expected Net Revenue per Unit } (R_{\text{net}}) = P \times (1 - d) \times (1 - r)$$

Refunded revenue is deducted once in $R_{\text{net}}$ and is never subtracted again as an operating expense. Return logistics and inventory recovery are accounted separately:
- Reverse return shipping per sale: $C_{\text{ret\_ship}} = S_{\text{ret}} \times r$
- Recoverable inventory credit: $C_{\text{rec}} = C_{\text{recoverable\_product}} \times r_{\text{rec}}$, where $0 \le r_{\text{rec}} \le r$

Cost items are normalized to a per-sale basis:
- `per_unit`: $c_i$
- `per_order`: $c_i / \text{units\_per\_order}$
- `percentage`: $P \times c_i$ (recalculates dynamically whenever $P$ changes)
- `monthly` and `startup` items aggregate into recurring fixed overhead ($F_{\text{monthly}}$) and initial capital requirement ($I_0$), respectively, keeping startup capital strictly separate from monthly fixed operating costs.

Cash vs. Economic separation:
- **Cash Variable Cost ($V_{\text{cash}}$):** Sum of cash-settled variable unit costs plus net return adjustment.
- **Economic Variable Cost ($V_{\text{econ}}$):** $V_{\text{cash}}$ plus non-cash imputed costs such as unpaid founder working time.
- **Gross Margin per Unit:** $R_{\text{net}} - C_{\text{direct}}$
- **Cash Contribution per Unit:** $M_{\text{cash}} = R_{\text{net}} - V_{\text{cash}}$
- **Economic Contribution per Unit:** $M_{\text{econ}} = R_{\text{net}} - V_{\text{econ}}$
- **Contribution Margin %:** $(M_{\text{econ}} / R_{\text{net}}) \times 100$ (guarded to $0\%$ when $R_{\text{net}} = 0$)
- **Monthly Economic Operating Profit:** $\Pi_{\text{econ}} = Q \times M_{\text{econ}} - F_{\text{econ}}$

## 2. Break-Even & Threshold Analysis

When $M_{\text{econ}} \le 0$, break-even is mathematically unachievable at any volume; the engine returns `achievable = False`, `units = None`, and an explicit warning rather than negative or infinite values.

When $M_{\text{econ}} > 0$:
- **Monthly Operating Break-Even Units:** $Q_{\text{BE}} = \lceil F_{\text{econ}} / M_{\text{econ}} \rceil$
- **Break-Even Revenue:** $Q_{\text{BE}} \times R_{\text{net}}$
- **Startup Investment Recovery Period:** $I_0 / \Pi_{\text{econ}}$ months (reported when $I_0 > 0$ and $\Pi_{\text{econ}} > 0$)
- **Minimum Viable Selling Price (at volume $Q$):** Solves cleanly for percentage commissions, discount/refund multipliers, unit costs, and fixed-cost burden $F_{\text{econ}}/Q$.
- **Margin of Safety:** $Q - Q_{\text{BE}}$ units and $(Q - Q_{\text{BE}}) / Q \times 100\%$.

## 3. Seeded Monte Carlo Simulation

First-time student ventures rarely possess historical time-series demand data. Under maximum-entropy reasoning for bounded expert elicitations (minimum $a$, mode $c$, maximum $b$ with $a \le c \le b$), the engine samples uncertain variables using NumPy's PCG64 `default_rng(seed=1602)` triangular distributions (`N = 5,000` trials by default, configurable from `100` to `50,000`).

For each trial $k \in \{1, \dots, N\}$:
1. Sample $Q_k \ge 0$, $P_k > 0$, $V_k \ge 0$, and optional bounded rates $r_k \in [0, 1]$ or supplier multipliers.
2. Compute $R_{\text{net},k} = P_k (1 - d)(1 - r_k)$ and $M_k = R_{\text{net},k} - V_k$.
3. Compute operating profit $\Pi_k = Q_k M_k - F_{\text{econ}}$ and break-even attainment $\mathbb{I}(M_k > 0 \land Q_k \ge F_{\text{econ}}/M_k)$.
4. Compute Month-1 cash adequacy excluding non-cash founder labour.

Outputs include $\Pr(\Pi > 0)$, $\Pr(\Pi < 0)$, $\Pr(\text{Break-Even})$, mean, median ($P_{50}$), standard deviation, sampled extremes, percentiles ($P_5, P_{10}, P_{25}, P_{50}, P_{75}, P_{90}, P_{95}$), and a 24-bin empirical histogram.

**Epistemic Caveat:** Reported probabilities are *conditional on the user's selected parameter distributions* and are never presented as empirically calibrated probabilities of real-world startup survival.

## 4. Sensitivity Analysis & 2D Risk Heatmap

One-at-a-time (OAT) deterministic shocks isolate assumption fragility:
- Ingredient / raw material / product cost $+20\%$
- Customer acquisition cost $+30\%$
- Delivery expense $+30\%$
- Wastage allowance $+₹5$ per unit
- Selling price $-10\%$
- Expected demand $-25\%$
- Return rate $+5$ percentage points

Shocks are ranked by $|\Delta \Pi_{\text{econ}}|$ to drive the Tornado chart, top-3 fragility cards, and targeted operational mitigations. In addition, a $5 \times 5$ price-delta $\times$ demand-delta matrix computes joint operating profit across $[-15\%, +15\%] \times [-30\%, +30\%]$.

## 5. Cash Flow & Working Capital Forecasting

Across horizons of 1–60 months (highlighting Day 30, Day 90, Month 6, and Month 12):
- Opening cash at Month 1 deducts one-time cash startup outlays: $C_{\text{open},1} = C_{\text{avail}} - I_0$.
- Customer collection delays shift cash receipts via a FIFO queue of length `payment_delay_months`.
- Supplier credit terms shift recurring operating cash outflows via `supplier_credit_months`.
- Unpaid founder labour is strictly excluded from cash outflows.
- Constant-burn runway $C_{\text{avail}} / \text{Burn}$ is reported only when monthly net cash burn is strictly positive; otherwise `no_projected_net_burn = True` is shown explicitly.

## 6. Explainable Business Readiness Rubric

Weighted deterministic educational score out of 100:
- **Financial Viability (25 pts):** Positive economic contribution (10), break-even $\le$ expected demand (8), available cash $\ge$ startup investment (7).
- **Customer Validation (25 pts):** Target audience, 5+ interviews, live offer test, purchase commitments, first paying customer (5 pts each).
- **Cost Preparedness (20 pts):** Direct costs itemized, hidden costs reviewed, supplier quotes verified, recurring fixed costs calculated (5 pts each).
- **Operational Readiness (15 pts):** MVP ready (4), sales channel selected (4), fulfilment defined (4), basic compliance checked (3).
- **Risk Preparedness (15 pts):** Sensitivity reviewed (4), contingency reserve (4), cash runway reviewed (4), top fragility mitigation set (3).

Critical blockers (non-positive contribution, cash below startup outlay, break-even above expected demand) are surfaced prominently regardless of aggregate score.

## 7. Automated Test Verification Summary

`backend/tests/test_financial.py` (12 test suites) and `frontend/src/test/App.test.tsx` verify:
- **Campus Bites exact benchmark:** ₹65 perceived margin vs ₹76 economic variable cost, ₹24 economic contribution (24%), ₹31 cash contribution, ₹2,200 monthly economic surplus, 209-unit economic break-even, and 162-unit cash break-even.
- **Campus Bites +₹15 ingredient shock:** Contribution drops to ₹9/unit and break-even rises to 556 units.
- Zero/negative contribution, zero sales, zero net revenue, return/recovery accounting, payment-delay cash shortages, seeded Monte Carlo reproducibility, readiness critical alerts, ledger drift warnings, auth/ownership isolation, and incubator consent privacy.
