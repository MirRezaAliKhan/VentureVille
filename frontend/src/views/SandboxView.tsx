import { useEffect, useState } from 'react'
import { Award, BookmarkPlus, Check, Lightbulb, RotateCcw, Sliders, Split } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api, post, sanitizeBusinessPayload } from '../api'
import { CardHeader, MetricCard, SliderField } from '../components/UiPrimitives'
import { inr } from '../format'
import type {
  BreakEven,
  Business,
  SandboxComparisonResponse,
  SandboxObjective,
  SavedScenarioItem,
  UnitEconomics,
} from '../types'

export function SandboxView({
  ventureId,
  baselineBusiness,
  business,
  unit,
  be,
  onUpdateBusiness,
}: {
  ventureId: number | null
  baselineBusiness: Business
  business: Business
  unit: UnitEconomics
  be: BreakEven
  onUpdateBusiness: (next: Business) => void
}) {
  const [mode, setMode] = useState<'whatif' | 'sandbox'>('whatif')
  const [activePreset, setActivePreset] = useState<'optimistic' | 'base' | 'pessimistic' | 'custom'>('base')
  const [scenarioName, setScenarioName] = useState('High-Margin Pickup Test')
  const [savedScenarios, setSavedScenarios] = useState<SavedScenarioItem[]>([])
  const [saving, setSaving] = useState(false)

  const [objective, setObjective] = useState<SandboxObjective>('balanced')
  const [comparison, setComparison] = useState<SandboxComparisonResponse | null>(null)
  const [comparing, setComparing] = useState(false)

  useEffect(() => {
    if (!ventureId) return
    api<SavedScenarioItem[]>(`/ventures/${ventureId}/scenarios`)
      .then(setSavedScenarios)
      .catch(() => {})
  }, [ventureId])

  useEffect(() => {
    if (mode !== 'sandbox') return
    let active = true
    post<SandboxComparisonResponse>('/sandbox/compare', {
      base: sanitizeBusinessPayload(business),
      objective,
      scenarios: [],
    })
      .then((res) => {
        if (active) setComparison(res)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setComparing(false)
      })
    return () => {
      active = false
    }
  }, [mode, objective, business])

  const applyPreset = (preset: 'optimistic' | 'base' | 'pessimistic') => {
    setActivePreset(preset)
    if (preset === 'base') {
      onUpdateBusiness(baselineBusiness)
      return
    }
    if (preset === 'optimistic') {
      onUpdateBusiness({
        ...baselineBusiness,
        selling_price: Math.round(baselineBusiness.selling_price * 1.1),
        monthly_sales: Math.round(baselineBusiness.monthly_sales * 1.2),
        costs: baselineBusiness.costs.map((c) =>
          c.kind === 'per_unit' && c.is_cash
            ? { ...c, amount: Math.round(c.amount * 0.92 * 100) / 100 }
            : c,
        ),
      })
      return
    }
    // Pessimistic stress test: -10% price, -25% volume, +15% cash unit costs, +5% refunds
    onUpdateBusiness({
      ...baselineBusiness,
      selling_price: Math.round(baselineBusiness.selling_price * 0.9),
      monthly_sales: Math.round(baselineBusiness.monthly_sales * 0.75),
      refund_rate: Math.min(0.3, (baselineBusiness.refund_rate || 0) + 0.05),
      costs: baselineBusiness.costs.map((c) =>
        c.kind === 'per_unit' && c.is_cash
          ? { ...c, amount: Math.round(c.amount * 1.15 * 100) / 100 }
          : c,
      ),
    })
  }

  const setField = (key: keyof Business, value: number) => {
    setActivePreset('custom')
    const next: Business = { ...business, [key]: value }
    if (key === 'refund_rate' && next.recoverable_return_rate > value) {
      next.recoverable_return_rate = value
    }
    onUpdateBusiness(next)
  }

  const primaryCostIndex = business.costs.findIndex((c) => c.kind === 'per_unit')
  const deliveryIndex = business.costs.findIndex((c) =>
    c.name.toLowerCase().includes('delivery') || c.category.toLowerCase().includes('delivery'),
  )
  const cacIndex = business.costs.findIndex((c) =>
    c.name.toLowerCase().includes('acquisition') || c.category.toLowerCase().includes('marketing'),
  )

  const updateCostIdx = (idx: number, val: number) => {
    if (idx < 0) return
    setActivePreset('custom')
    const costs = [...business.costs]
    costs[idx] = { ...costs[idx], amount: val }
    onUpdateBusiness({ ...business, costs })
  }

  const handleSaveScenario = async () => {
    if (!ventureId || !scenarioName.trim()) return
    setSaving(true)
    try {
      const created = await post<SavedScenarioItem>('/scenarios', {
        venture_id: ventureId,
        name: scenarioName.trim(),
        scenario_type: activePreset,
        business: sanitizeBusinessPayload(business),
      })
      setSavedScenarios((prev) => [created, ...prev])
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">What-If Simulator & Virtual Business Sandbox</span>
          <h1>Experiment with strategies before risking a rupee.</h1>
          <p>
            Test real-time assumption sliders, compare Optimistic / Base / Pessimistic cases, or pit
            channel strategies head-to-head.
          </p>
        </div>
        <div className="segmented-tabs compact">
          <button className={mode === 'whatif' ? 'active' : ''} onClick={() => setMode('whatif')}>
            <Sliders /> What-If Sliders
          </button>
          <button
            className={mode === 'sandbox' ? 'active' : ''}
            onClick={() => {
              setComparing(true)
              setMode('sandbox')
            }}
          >
            <Split /> Strategy Sandbox
          </button>
        </div>
      </div>

      {mode === 'whatif' ? (
        <>
          <div className="preset-bar">
            <div className="scenario-pills">
              <button
                type="button"
                className={activePreset === 'optimistic' ? 'active' : ''}
                onClick={() => applyPreset('optimistic')}
              >
                Optimistic (+10% price, +20% demand)
              </button>
              <button
                type="button"
                className={activePreset === 'base' ? 'active' : ''}
                onClick={() => applyPreset('base')}
              >
                Base Case
              </button>
              <button
                type="button"
                className={activePreset === 'pessimistic' ? 'active' : ''}
                onClick={() => applyPreset('pessimistic')}
              >
                Pessimistic (-10% price, -25% demand)
              </button>
            </div>
            <button
              type="button"
              className="button ghost small"
              onClick={() => applyPreset('base')}
            >
              <RotateCcw /> Reset to Baseline
            </button>
          </div>

          <div className="simulator-layout">
            <section className="card controls">
              <CardHeader
                title="Editable Assumptions"
                subtitle={`${business.name} · instant recalculation`}
              />
              <SliderField
                label="Selling Price"
                value={business.selling_price}
                min={Math.max(20, Math.round(baselineBusiness.selling_price * 0.5))}
                max={Math.max(250, Math.round(baselineBusiness.selling_price * 2))}
                format="inr"
                onChange={(v) => setField('selling_price', v)}
              />
              <SliderField
                label="Expected Monthly Sales"
                value={business.monthly_sales}
                min={0}
                max={Math.max(700, Math.round(baselineBusiness.monthly_sales * 2.5))}
                suffix=" units"
                onChange={(v) => setField('monthly_sales', v)}
              />
              {primaryCostIndex >= 0 && (
                <SliderField
                  label={`${business.costs[primaryCostIndex].name} Cost`}
                  value={business.costs[primaryCostIndex].amount}
                  min={0}
                  max={Math.max(100, Math.round(baselineBusiness.selling_price * 0.9))}
                  format="inr"
                  onChange={(v) => updateCostIdx(primaryCostIndex, v)}
                />
              )}
              {deliveryIndex >= 0 && (
                <SliderField
                  label="Delivery Cost / Order"
                  value={business.costs[deliveryIndex].amount}
                  min={0}
                  max={Math.max(80, Math.round(baselineBusiness.selling_price * 0.4))}
                  format="inr"
                  onChange={(v) => updateCostIdx(deliveryIndex, v)}
                />
              )}
              {cacIndex >= 0 && (
                <SliderField
                  label="Customer Acquisition Cost"
                  value={business.costs[cacIndex].amount}
                  min={0}
                  max={Math.max(120, Math.round(baselineBusiness.selling_price * 0.5))}
                  format="inr"
                  onChange={(v) => updateCostIdx(cacIndex, v)}
                />
              )}
              <SliderField
                label="Monthly Fixed Expenses"
                value={business.monthly_fixed_costs}
                min={0}
                max={Math.max(15000, baselineBusiness.monthly_fixed_costs * 3)}
                step={250}
                format="inr"
                onChange={(v) => setField('monthly_fixed_costs', v)}
              />
              <SliderField
                label="Discount Rate"
                value={Math.round(business.discount_rate * 100)}
                min={0}
                max={35}
                suffix="%"
                onChange={(v) => setField('discount_rate', v / 100)}
              />
              <SliderField
                label="Refund / Return Rate"
                value={Math.round(business.refund_rate * 100)}
                min={0}
                max={30}
                suffix="%"
                onChange={(v) => setField('refund_rate', v / 100)}
              />
            </section>

            <section className="simulation-result">
              <div className={unit.monthly_economic_profit >= 0 ? 'result-profit' : 'result-profit loss'}>
                <span>
                  Estimated Monthly {unit.monthly_economic_profit >= 0 ? 'Operating Surplus' : 'Operating Loss'}
                </span>
                <strong>{inr(unit.monthly_economic_profit)}</strong>
                <small>
                  Cash profit: {inr(unit.monthly_cash_profit)} ·{' '}
                  {unit.monthly_economic_profit >= 0
                    ? 'Above operating break-even under current assumptions.'
                    : 'Below break-even—adjust price, costs, or volume before launch.'}
                </small>
              </div>

              <div className="result-grid">
                <MetricCard
                  label="Economic Contribution"
                  value={inr(unit.economic_contribution_per_unit)}
                  detail={`${unit.contribution_margin_pct}% net margin`}
                />
                <MetricCard
                  label="Break-Even Sales"
                  value={be.units !== null ? `${be.units} units` : 'Unachievable'}
                  detail={be.sales_per_day ? `${be.sales_per_day} units/day` : undefined}
                />
                <MetricCard
                  label="Safety Margin"
                  value={
                    be.margin_of_safety_units !== null
                      ? `${Math.round(be.margin_of_safety_units)} units`
                      : '—'
                  }
                  detail={`Min viable price: ${inr(be.minimum_viable_price)}`}
                />
                <MetricCard
                  label="Startup Recovery"
                  value={be.recovery_months !== null ? `${be.recovery_months} mo` : '—'}
                  detail={`Startup capital: ${inr(unit.startup_investment)}`}
                />
              </div>

              <div className="ingredient-callout">
                <Lightbulb />
                <p>
                  <b>Judge verification tip:</b> On Campus Bites, drag <b>Ingredients Cost</b> from
                  ₹35 to <b>₹50</b> (+₹15). Contribution drops from ₹24 to <b>₹9</b> and break-even
                  rises from 209 to <b>556 units</b>.
                </p>
              </div>

              {ventureId && (
                <div className="card" style={{ marginTop: 14 }}>
                  <CardHeader
                    title="Save & Compare Custom Scenarios"
                    subtitle="Snapshot your current slider configuration to compare alternatives"
                  />
                  <div className="save-scenario-bar">
                    <input
                      value={scenarioName}
                      onChange={(e) => setScenarioName(e.target.value)}
                      placeholder="Scenario label…"
                    />
                    <button
                      type="button"
                      className="button primary small"
                      onClick={handleSaveScenario}
                      disabled={saving}
                    >
                      <BookmarkPlus /> {saving ? 'Saving…' : 'Save Snapshot'}
                    </button>
                  </div>

                  {savedScenarios.length > 0 && (
                    <div className="saved-scenarios-table">
                      {savedScenarios.slice(0, 5).map((s) => (
                        <div className="saved-scenario-row" key={s.id}>
                          <div>
                            <b>{s.name}</b>
                            <small>
                              Price {inr(s.metrics.selling_price)} · {s.metrics.monthly_sales} units
                            </small>
                          </div>
                          <div className="saved-scenario-nums">
                            <span>{inr(s.metrics.contribution_per_unit)}/u</span>
                            <b>{inr(s.metrics.monthly_economic_profit)}/mo</b>
                            <button
                              type="button"
                              className="button ghost small"
                              onClick={() => onUpdateBusiness(s.business)}
                            >
                              Load
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </>
      ) : (
        <div className="sandbox-strategy-stack">
          <div className="card">
            <div className="sandbox-objective-bar">
              <div>
                <h3>Select Your Primary Launch Objective</h3>
                <p>Ranks 5 strategic operating variants of {business.name} with transparent maths</p>
              </div>
              <select
                value={objective}
                onChange={(e) => setObjective(e.target.value as SandboxObjective)}
                aria-label="Optimization objective"
              >
                <option value="balanced">Balanced (Surplus + Low Risk + Low Capital)</option>
                <option value="max_profit">Maximize Monthly Surplus</option>
                <option value="min_risk">Minimize Downside & Cash Risk</option>
                <option value="min_capital">Minimize Upfront Startup Capital</option>
                <option value="fastest_recovery">Fastest Investment Recovery</option>
                <option value="lowest_breakeven">Most Achievable Break-Even Target</option>
              </select>
            </div>

            {comparison && (
              <div className="winner-banner">
                <Award />
                <div>
                  <b>Recommended Strategy: {comparison.recommended}</b>
                  <p>{comparison.explanation}</p>
                </div>
              </div>
            )}
          </div>

          {comparing && <div className="card">Evaluating strategic variants…</div>}

          {comparison && (
            <>
              <section className="card">
                <CardHeader
                  title="Side-by-Side Strategy Performance"
                  subtitle={comparison.notice}
                />
                <div style={{ width: '100%', height: 280 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparison.scenarios}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis />
                      <Tooltip formatter={(v) => inr(Number(v))} />
                      <Legend />
                      <Bar
                        dataKey="monthly_economic_profit"
                        name="Monthly Economic Surplus"
                        fill="#0c8b69"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="startup_investment"
                        name="Startup Capital Required"
                        fill="#7657d6"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <div className="strategy-cards-grid">
                {comparison.scenarios.map((sc) => {
                  const isWinner = sc.name === comparison.recommended
                  return (
                    <article
                      className={isWinner ? 'card strategy-card winner' : 'card strategy-card'}
                      key={sc.name}
                    >
                      <div className="strategy-card-head">
                        <h3>{sc.name}</h3>
                        {isWinner && <span className="tag-pill gold">#1 Match</span>}
                      </div>
                      <p>{sc.summary}</p>
                      <div className="strategy-kpis">
                        <div>
                          <small>Contribution</small>
                          <b>{inr(sc.contribution_per_unit)}/u</b>
                        </div>
                        <div>
                          <small>Monthly Surplus</small>
                          <b>{inr(sc.monthly_economic_profit)}</b>
                        </div>
                        <div>
                          <small>Break-Even</small>
                          <b>{sc.break_even_units ?? 'N/A'} u</b>
                        </div>
                        <div>
                          <small>Profit Prob.</small>
                          <b>{sc.probability_of_profit_pct}%</b>
                        </div>
                        <div>
                          <small>Startup Cash</small>
                          <b>{inr(sc.startup_investment)}</b>
                        </div>
                        <div>
                          <small>Payback</small>
                          <b>{sc.recovery_months ? `${sc.recovery_months}m` : '—'}</b>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="button secondary full-width small"
                        onClick={() => {
                          onUpdateBusiness(sc.business)
                          setMode('whatif')
                        }}
                      >
                        <Check /> Adopt & Fine-Tune in Simulator
                      </button>
                    </article>
                  )
                })}
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}
