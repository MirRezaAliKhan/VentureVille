import { useState } from 'react'
import { Play, ShieldAlert, SlidersHorizontal } from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { post, sanitizeBusinessPayload } from '../api'
import { CardHeader, MetricCard } from '../components/UiPrimitives'
import { inr } from '../format'
import type { Business, MonteCarlo, Sensitivity, UnitEconomics, VariableRange } from '../types'

export function RiskView({
  ventureId,
  business,
  unit,
  sensitivity,
  monte,
  onMonteUpdate,
}: {
  ventureId: number | null
  business: Business
  unit: UnitEconomics
  sensitivity: Sensitivity | null
  monte: MonteCarlo | null
  onMonteUpdate: (next: MonteCarlo) => void
}) {
  const [iterations, setIterations] = useState(5000)
  const [seed, setSeed] = useState(1602)
  const [showConfig, setShowConfig] = useState(false)
  const [running, setRunning] = useState(false)

  const [demandRange, setDemandRange] = useState<VariableRange>({
    minimum: Math.round(business.monthly_sales * 0.7),
    likely: business.monthly_sales,
    maximum: Math.round(business.monthly_sales * 1.2),
  })
  const [priceRange, setPriceRange] = useState<VariableRange>({
    minimum: Math.round(business.selling_price * 0.9),
    likely: business.selling_price,
    maximum: Math.round(business.selling_price * 1.05),
  })
  const [costRange, setCostRange] = useState<VariableRange>({
    minimum: Math.round(unit.economic_variable_cost_per_unit * 0.95 * 100) / 100,
    likely: unit.economic_variable_cost_per_unit,
    maximum: Math.round(unit.economic_variable_cost_per_unit * 1.2 * 100) / 100,
  })

  const runSimulation = async () => {
    setRunning(true)
    try {
      const normalize = (r: VariableRange): VariableRange => {
        const sorted = [r.minimum, r.likely, r.maximum].sort((a, b) => a - b)
        return { minimum: sorted[0], likely: sorted[1], maximum: sorted[2] }
      }
      const res = await post<MonteCarlo>('/financials/monte-carlo', {
        business: sanitizeBusinessPayload(business),
        venture_id: ventureId,
        iterations,
        seed,
        variables: {
          monthly_demand: normalize(demandRange),
          selling_price: normalize(priceRange),
          variable_cost: normalize(costRange),
        },
      })
      onMonteUpdate(res)
    } finally {
      setRunning(false)
    }
  }

  const percentileRows = monte
    ? ['5', '10', '25', '50', '75', '90', '95']
        .filter((p) => monte.percentiles[p] !== undefined)
        .map((p) => ({ percentile: `P${p}`, profit: monte.percentiles[p] }))
    : []

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Monte Carlo & Sensitivity Risk Intelligence</span>
          <h1>Stress-test uncertainty before committing capital.</h1>
          <p>
            One-at-a-time sensitivity isolates your most fragile assumptions; seeded NumPy Monte
            Carlo models simultaneous variation.
          </p>
        </div>
        <div className="heading-actions">
          <button className="button ghost" onClick={() => setShowConfig(!showConfig)}>
            <SlidersHorizontal /> {showConfig ? 'Hide Bounds' : 'Configure Ranges'}
          </button>
          <button className="button primary" onClick={runSimulation} disabled={running}>
            <Play /> {running ? 'Simulating…' : `Run ${iterations.toLocaleString()} Trials`}
          </button>
        </div>
      </div>

      {showConfig && (
        <section className="card" style={{ marginBottom: 16 }}>
          <CardHeader
            title="Triangular Probability Distribution Parameters"
            subtitle="Configure Minimum, Most Likely, and Maximum values + reproducible seed"
          />
          <div className="mc-config-grid">
            <div className="mc-range-box">
              <b>Monthly Demand (units)</b>
              <div className="triple-inputs">
                <label>
                  Min
                  <input
                    type="number"
                    value={demandRange.minimum}
                    onChange={(e) =>
                      setDemandRange({ ...demandRange, minimum: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Likely
                  <input
                    type="number"
                    value={demandRange.likely}
                    onChange={(e) =>
                      setDemandRange({ ...demandRange, likely: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Max
                  <input
                    type="number"
                    value={demandRange.maximum}
                    onChange={(e) =>
                      setDemandRange({ ...demandRange, maximum: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
            </div>

            <div className="mc-range-box">
              <b>Selling Price (₹)</b>
              <div className="triple-inputs">
                <label>
                  Min
                  <input
                    type="number"
                    value={priceRange.minimum}
                    onChange={(e) =>
                      setPriceRange({ ...priceRange, minimum: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Likely
                  <input
                    type="number"
                    value={priceRange.likely}
                    onChange={(e) =>
                      setPriceRange({ ...priceRange, likely: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Max
                  <input
                    type="number"
                    value={priceRange.maximum}
                    onChange={(e) =>
                      setPriceRange({ ...priceRange, maximum: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
            </div>

            <div className="mc-range-box">
              <b>Economic Variable Cost / Unit (₹)</b>
              <div className="triple-inputs">
                <label>
                  Min
                  <input
                    type="number"
                    step="0.5"
                    value={costRange.minimum}
                    onChange={(e) =>
                      setCostRange({ ...costRange, minimum: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Likely
                  <input
                    type="number"
                    step="0.5"
                    value={costRange.likely}
                    onChange={(e) =>
                      setCostRange({ ...costRange, likely: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Max
                  <input
                    type="number"
                    step="0.5"
                    value={costRange.maximum}
                    onChange={(e) =>
                      setCostRange({ ...costRange, maximum: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
            </div>

            <div className="mc-range-box">
              <b>Simulation Engine Controls</b>
              <div className="triple-inputs">
                <label>
                  Trials
                  <select
                    value={iterations}
                    onChange={(e) => setIterations(Number(e.target.value))}
                  >
                    <option value={1000}>1,000</option>
                    <option value={5000}>5,000</option>
                    <option value={10000}>10,000</option>
                  </select>
                </label>
                <label>
                  Seed
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(Number(e.target.value))}
                  />
                </label>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="metric-grid">
        <MetricCard
          label="Probability of Profit"
          value={monte ? `${monte.probability_of_profit_pct}%` : '…'}
          detail={monte ? `Loss prob: ${monte.probability_of_loss_pct}%` : undefined}
          tone="green"
        />
        <MetricCard
          label="Expected vs Median Profit"
          value={inr(monte?.expected_profit)}
          detail={monte ? `Median (P50): ${inr(monte.median_profit)}` : undefined}
        />
        <MetricCard
          label="90% Confidence Band (P5–P95)"
          value={
            monte ? `${inr(monte.percentiles['5'])} to ${inr(monte.percentiles['95'])}` : '…'
          }
          detail={
            monte
              ? `Worst: ${inr(monte.worst_sampled_outcome)} · Best: ${inr(monte.best_sampled_outcome)}`
              : undefined
          }
        />
        <MetricCard
          label="Break-Even Reach Rate"
          value={monte ? `${monte.probability_of_break_even_pct}%` : '…'}
          detail={monte ? `Seed ${monte.seed} · ${monte.iterations.toLocaleString()} runs` : undefined}
          tone="purple"
        />
      </div>

      {monte?.plain_language_summary && (
        <div className="callout-banner" style={{ marginBottom: 15 }}>
          <b>Plain-Language Interpretation:</b> {monte.plain_language_summary}
        </div>
      )}

      <div className="two-col">
        <section className="card">
          <CardHeader
            title="Simulated Monthly Profit Distribution"
            subtitle="Histogram across 24 bins (conditional on triangular bounds)"
          />
          {monte && (
            <div style={{ width: '100%', height: 290 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monte.histogram}>
                  <defs>
                    <linearGradient id="riskFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7657d6" stopOpacity={0.65} />
                      <stop offset="95%" stopColor="#7657d6" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="lower"
                    tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                  />
                  <YAxis />
                  <Tooltip
                    formatter={(v) => [`${v} runs`, 'Frequency']}
                    labelFormatter={(l) => `Around ${inr(Number(l))}`}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#7657d6"
                    strokeWidth={2}
                    fill="url(#riskFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card">
          <CardHeader
            title="One-at-a-Time Fragility Tornado"
            subtitle="Ranked by absolute monthly operating profit impact"
          />
          {sensitivity && (
            <div style={{ width: '100%', height: 290 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sensitivity.risks} layout="vertical">
                  <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                  <XAxis type="number" />
                  <YAxis
                    type="category"
                    dataKey="assumption"
                    width={145}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip formatter={(v) => inr(Number(v))} />
                  <Bar dataKey="absolute_impact" name="Profit Swing" fill="#d95061" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {percentileRows.length > 0 && (
        <section className="card" style={{ marginBottom: 15 }}>
          <CardHeader
            title="Outcome Percentile Ladder (P5 to P95)"
            subtitle="Shows downside tail vs upside potential across simulated months"
          />
          <div style={{ width: '100%', height: 205 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={percentileRows}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="percentile" />
                <YAxis />
                <Tooltip formatter={(v) => inr(Number(v))} />
                <Bar dataKey="profit" fill="#0c8b69" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {sensitivity && (
        <div className="two-col">
          <section className="card">
            <CardHeader
              title="Top 3 Fragile Assumptions & Mitigations"
              subtitle="Concrete operational actions to protect your unit margin"
            />
            <div className="fragile-list">
              {sensitivity.top_three_fragile.map((item, idx) => (
                <article className="fragile-item" key={item.assumption}>
                  <div className="fragile-head">
                    <b>
                      #{idx + 1} · {item.assumption}
                    </b>
                    <span className={`severity-badge ${item.severity}`}>
                      {item.severity.toUpperCase()} · {inr(item.profit_change)}/mo
                    </span>
                  </div>
                  <p>{item.mitigation}</p>
                  <small>
                    Resulting profit: {inr(item.monthly_profit)} · Break-even:{' '}
                    {item.break_even_units ?? 'Unachievable'} units
                  </small>
                </article>
              ))}
            </div>

            <div className="thresholds-strip">
              <div>
                <small>Min Viable Price</small>
                <b>{inr(sensitivity.critical_thresholds.minimum_viable_price, 2)}</b>
              </div>
              <div>
                <small>Max Unit Variable Cost</small>
                <b>{inr(sensitivity.critical_thresholds.maximum_variable_cost_per_unit, 2)}</b>
              </div>
              <div>
                <small>Max Cost Buffer / Unit</small>
                <b>+{inr(sensitivity.critical_thresholds.max_unit_cost_increase_before_loss, 2)}</b>
              </div>
            </div>
          </section>

          <section className="card">
            <CardHeader
              title="2D Price × Demand Monthly Profit Heatmap"
              subtitle="Rows: Selling Price shock · Columns: Monthly Demand shock"
            />
            <div className="heatmap-wrap">
              <table className="heatmap-table">
                <thead>
                  <tr>
                    <th>Price \ Demand</th>
                    {sensitivity.heatmap[0]?.cells.map((c) => (
                      <th key={c.demand_delta_pct}>
                        {c.demand_delta_pct > 0 ? `+${c.demand_delta_pct}%` : `${c.demand_delta_pct}%`}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sensitivity.heatmap.map((row) => (
                    <tr key={row.price_delta_pct}>
                      <th>
                        {row.price_delta_pct > 0
                          ? `+${row.price_delta_pct}%`
                          : `${row.price_delta_pct}%`}
                      </th>
                      {row.cells.map((cell) => {
                        const cls =
                          cell.monthly_profit < 0
                            ? 'heat-loss'
                            : cell.monthly_profit < 1500
                              ? 'heat-thin'
                              : 'heat-good'
                        return (
                          <td key={cell.demand_delta_pct} className={cls}>
                            {inr(cell.monthly_profit)}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      <div className="notice">
        <ShieldAlert />
        <div>
          <b>Statistical Transparency</b>
          <p>{monte?.disclaimer || 'Conditional simulation outputs depend on stated ranges.'}</p>
        </div>
      </div>
    </>
  )
}
