import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Compass,
  Eye,
  Flame,
  GitBranch,
  Layers,
  Lightbulb,
  Play,
  RotateCcw,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api, post, sanitizeBusinessPayload } from '../api'
import { CardHeader, MetricCard, SliderField } from '../components/UiPrimitives'
import { inr } from '../format'
import type {
  Business,
  FundingAction,
  PivotAction,
  ResearchAction,
  SimLevel,
  SimMode,
  SimSessionData,
  SimSessionSummary,
} from '../types'

interface MicroLoanTerms {
  amount: number
  monthly_emi: number
  months: number
  annual_pct: number
}

const DEFAULT_MICRO_LOAN: MicroLoanTerms = { amount: 15000, monthly_emi: 1645, months: 10, annual_pct: 20.6 }

export function SimulationStudioView({
  ventureId,
  business,
}: {
  ventureId: number | null
  business: Business
}) {
  const [levels, setLevels] = useState<SimLevel[]>([])
  const [sessions, setSessions] = useState<SimSessionSummary[]>([])
  const [active, setActive] = useState<SimSessionData | null>(null)
  const [compareSession, setCompareSession] = useState<SimSessionData | null>(null)
  const [selectedMode, setSelectedMode] = useState<SimMode>('sandbox')
  const [loading, setLoading] = useState(false)
  const [stepping, setStepping] = useState(false)
  const [error, setError] = useState('')

  // Turn decision controls
  const [price, setPrice] = useState<number>(business.selling_price)
  const [paidAds, setPaidAds] = useState<number>(1000)
  const [organicContent, setOrganicContent] = useState<number>(600)
  const [directSales, setDirectSales] = useState<number>(400)
  const [partnerships, setPartnerships] = useState<number>(400)
  const [qualityInvest, setQualityInvest] = useState<number>(600)
  const [hiresDelta, setHiresDelta] = useState<number>(0)
  const [fundingAction, setFundingAction] = useState<FundingAction>('none')
  const [researchAction, setResearchAction] = useState<ResearchAction>('none')
  const [pivotAction, setPivotAction] = useState<PivotAction>('none')
  const [dilemmaChoice, setDilemmaChoice] = useState<string>('')
  const [microLoan, setMicroLoan] = useState<MicroLoanTerms>(DEFAULT_MICRO_LOAN)

  const syncControlsFromSession = useCallback((sess: SimSessionData) => {
    setPrice(sess.state.selling_price)
    setHiresDelta(0)
    setFundingAction('none')
    setResearchAction('none')
    setPivotAction('none')
    setDilemmaChoice(sess.state.active_dilemma?.choices[0]?.id ?? '')
  }, [])

  useEffect(() => {
    let activeFlag = true
    Promise.all([
      api<{ items: SimLevel[]; micro_loan?: MicroLoanTerms }>('/sim/levels'),
      api<SimSessionSummary[]>('/sim/sessions'),
    ])
      .then(([lvlRes, sessList]) => {
        if (!activeFlag) return
        setLevels(lvlRes.items)
        if (lvlRes.micro_loan) setMicroLoan(lvlRes.micro_loan)
        setSessions(sessList)
      })
      .catch((err) => {
        if (activeFlag) {
          setError(err instanceof Error ? err.message : 'Failed to load simulation studio.')
        }
      })
    return () => {
      activeFlag = false
    }
  }, [])

  const startSession = async (mode: SimMode = selectedMode) => {
    setLoading(true)
    setError('')
    try {
      const created = await post<SimSessionData>('/sim/sessions', {
        mode,
        venture_id: ventureId,
        business: sanitizeBusinessPayload(business),
        branch_name: 'Main Timeline',
        seed: 1602,
      })
      setSelectedMode(mode)
      setActive(created)
      setCompareSession(null)
      syncControlsFromSession(created)
      const sessList = await api<SimSessionSummary[]>('/sim/sessions')
      setSessions(sessList)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start simulation session.')
    } finally {
      setLoading(false)
    }
  }

  const openSession = async (sessionId: number) => {
    setLoading(true)
    setError('')
    try {
      const loaded = await api<SimSessionData>(`/sim/sessions/${sessionId}`)
      setActive(loaded)
      syncControlsFromSession(loaded)
      if (loaded.parent_session_id) {
        const parent = await api<SimSessionData>(`/sim/sessions/${loaded.parent_session_id}`).catch(() => null)
        setCompareSession(parent)
      } else {
        setCompareSession(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load simulation session.')
    } finally {
      setLoading(false)
    }
  }

  const handleAdvanceTurn = async () => {
    if (!active || stepping) return
    setStepping(true)
    setError('')
    try {
      const updated = await post<SimSessionData>(`/sim/sessions/${active.id}/turn`, {
        selling_price: price,
        marketing_paid_ads: paidAds,
        marketing_organic_content: organicContent,
        marketing_direct_sales: directSales,
        marketing_partnerships: partnerships,
        product_quality_investment: qualityInvest,
        team_hires_delta: hiresDelta,
        funding_action: fundingAction,
        research_action: researchAction,
        pivot_action: pivotAction,
        dilemma_choice_id: active.state.active_dilemma ? dilemmaChoice || active.state.active_dilemma.choices[0]?.id : null,
      })
      setActive(updated)
      syncControlsFromSession(updated)
      const sessList = await api<SimSessionSummary[]>('/sim/sessions')
      setSessions(sessList)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not simulate next month.')
    } finally {
      setStepping(false)
    }
  }

  const handleRewindAndBranch = async (fromTurn: number) => {
    if (!active) return
    setLoading(true)
    setError('')
    try {
      const original = active
      const forked = await post<SimSessionData>(`/sim/sessions/${active.id}/branch`, {
        from_turn: fromTurn,
        branch_name: `Branch from M${fromTurn}`,
      })
      setCompareSession(original)
      setActive(forked)
      syncControlsFromSession(forked)
      const sessList = await api<SimSessionSummary[]>('/sim/sessions')
      setSessions(sessList)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not branch timeline.')
    } finally {
      setLoading(false)
    }
  }

  const trajectoryChart = useMemo(() => {
    if (!active) return []
    const maxLen = Math.max(active.history.length, compareSession?.history.length ?? 0)
    const rows = []
    for (let i = 0; i < maxLen; i += 1) {
      const a = active.history[i]
      const b = compareSession?.history[i]
      rows.push({
        label: `M${i + 1}`,
        activeCash: a?.ending_cash ?? null,
        activeProfit: a?.net_profit ?? null,
        compareCash: b?.ending_cash ?? null,
        compareProfit: b?.net_profit ?? null,
      })
    }
    return rows
  }, [active, compareSession])

  const totalMarketingSpend = paidAds + organicContent + directSales + partnerships

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Live Time-Stepped Business Simulation Studio</span>
          <h1>Run {business.name} month-by-month under real market uncertainty.</h1>
          <p>
            Manage pricing, GTM channels, hiring, funding & equity, dilemmas, and imperfect market
            intel—then rewind to branch alternate timelines and compare outcomes side-by-side.
          </p>
        </div>
        {active && (
          <div className="heading-actions">
            <button
              type="button"
              className="button ghost"
              onClick={() => {
                setActive(null)
                setCompareSession(null)
              }}
            >
              <Layers /> Switch Challenge / Level
            </button>
            <button
              type="button"
              className="button primary"
              onClick={() => void startSession(active.mode)}
              disabled={loading}
            >
              <RotateCcw /> Restart Run
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>
            ×
          </button>
        </div>
      )}

      {!active ? (
        <>
          <section className="card" style={{ marginBottom: 16 }}>
            <CardHeader
              title="Choose a Guided Challenge Level or Open Venture Sandbox"
              subtitle={`Seeded with ${business.name}'s live economics (Price ${inr(business.selling_price)}, Cash ${inr(business.available_cash)})`}
            />
            <div className="sim-levels-grid">
              {levels.map((lvl) => (
                <article
                  key={lvl.mode}
                  className={`sim-level-card ${selectedMode === lvl.mode ? 'selected' : ''}`}
                >
                  <div className="sim-level-head">
                    <span className="tag-pill">{lvl.difficulty}</span>
                    <small>{lvl.max_turns} Months</small>
                  </div>
                  <h3>{lvl.title}</h3>
                  <span className="sim-level-badge">{lvl.badge}</span>
                  <p>{lvl.goal_summary}</p>
                  <button
                    type="button"
                    className="button primary small full-width"
                    onClick={() => void startSession(lvl.mode)}
                    disabled={loading}
                  >
                    <Play /> Launch {lvl.mode === 'sandbox' ? 'Open Sandbox' : `Level ${lvl.level}`}
                  </button>
                </article>
              ))}
            </div>
          </section>

          {sessions.length > 0 && (
            <section className="card">
              <CardHeader
                title="Resume Previous Simulation Runs & What-If Branches"
                subtitle="Re-open any saved timeline or compare forked branches"
              />
              <div className="saved-scenarios-table">
                {sessions.slice(0, 8).map((s) => (
                  <div className="saved-scenario-row" key={s.id}>
                    <div>
                      <b>
                        {s.title}{' '}
                        <span className="tag-pill">{s.branch_name}</span>
                      </b>
                      <small>
                        Month {s.current_turn}/{s.max_turns} · Status: {s.status.toUpperCase()} ·
                        Founder Score: {s.scorecard?.overall ?? 50}/100
                      </small>
                    </div>
                    <div className="saved-scenario-nums">
                      <button
                        type="button"
                        className="button secondary small"
                        onClick={() => void openSession(s.id)}
                      >
                        Resume Timeline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          {/* Status & Branch Banner */}
          <div className="sim-status-banner">
            <div>
              <div className="stage-banner">
                <span className="tag-pill gold">
                  Month {active.current_turn} / {active.max_turns}
                </span>
                <span className="tag-pill">{active.branch_name}</span>
                {compareSession && (
                  <span className="tag-pill">
                    <GitBranch /> Comparing vs {compareSession.branch_name}
                  </span>
                )}
                <span className={`severity-badge ${active.status === 'bankrupt' ? 'critical' : active.status === 'completed' ? 'low' : 'moderate'}`}>
                  {active.status.toUpperCase()}
                </span>
              </div>
              <h3>{active.state.level_title}</h3>
              <p>{active.scorecard.goal_note}</p>
            </div>
            <div className="sim-score-pill">
              <small>Multi-Dimensional Score</small>
              <strong>{active.scorecard.overall} / 100</strong>
              <span>{active.scorecard.archetype}</span>
            </div>
          </div>

          {/* Core Financial & Startup Metrics */}
          <div className="metric-grid">
            <MetricCard
              label="Cash in Bank"
              value={inr(active.state.cash)}
              detail={`Pending receivables: ${inr(active.state.receivables_pending)}`}
              tone={active.state.cash > 1500 ? 'green' : 'red'}
            />
            <MetricCard
              label="LTV : CAC Ratio"
              value={active.current_turn > 0 ? `${active.state.ltv_cac_ratio.toFixed(1)}x` : '—'}
              detail={`LTV ${inr(active.state.ltv)} · CAC ${inr(active.state.cac)}`}
              tone={active.state.ltv_cac_ratio >= 3 ? 'green' : active.current_turn > 0 ? 'red' : undefined}
            />
            <MetricCard
              label="Monthly Churn & Customers"
              value={`${(active.state.monthly_churn_rate * 100).toFixed(1)}%`}
              detail={`${active.state.active_customers} active buyers`}
              tone={active.state.monthly_churn_rate <= 0.1 ? 'green' : 'red'}
            />
            <MetricCard
              label="Equity Retained & Debt"
              value={`${active.state.equity_retained_pct}%`}
              detail={`Debt ${inr(active.state.debt_balance)} · Val ${inr(active.state.valuation_estimate)}`}
              tone="purple"
            />
          </div>

          {/* Operational Health Strip */}
          <div className="sim-gauges-strip">
            <div className="sim-gauge">
              <div>
                <span>Product Quality</span>
                <b>{Math.round(active.state.product_quality)}/100</b>
              </div>
              <div className="gauge-track">
                <div className="gauge-fill green" style={{ width: `${active.state.product_quality}%` }} />
              </div>
            </div>
            <div className="sim-gauge">
              <div>
                <span>Brand Trust</span>
                <b>{Math.round(active.state.brand_trust)}/100</b>
              </div>
              <div className="gauge-track">
                <div className="gauge-fill purple" style={{ width: `${active.state.brand_trust}%` }} />
              </div>
            </div>
            <div className="sim-gauge">
              <div>
                <span>Team Morale ({active.state.team_helpers} helpers)</span>
                <b>{Math.round(active.state.morale)}/100</b>
              </div>
              <div className="gauge-track">
                <div className="gauge-fill green" style={{ width: `${active.state.morale}%` }} />
              </div>
            </div>
            <div className="sim-gauge">
              <div>
                <span>Founder Burnout</span>
                <b>{Math.round(active.state.burnout)}/100</b>
              </div>
              <div className="gauge-track">
                <div
                  className={`gauge-fill ${active.state.burnout >= 70 ? 'red' : 'amber'}`}
                  style={{ width: `${active.state.burnout}%` }}
                />
              </div>
            </div>
          </div>

          {/* Main 2-Column Studio: Decision Deck + Live Intelligence/Telemetry */}
          <div className="sim-studio-grid">
            {/* LEFT: Turn Decision Control Deck */}
            <section className="card">
              <CardHeader
                title={`Month ${active.current_turn + 1} Founder Decision Deck`}
                subtitle={`Next Season: ${active.market_intel.next_month_season} (×${active.market_intel.seasonality_multiplier}) · Rival Price: ${inr(active.market_intel.competitor_price)}`}
              />

              {active.state.active_dilemma && active.status === 'active' && (
                <div className="dilemma-box">
                  <div className="dilemma-head">
                    <Flame />
                    <div>
                      <span className="eyebrow">Founder Dilemma · {active.state.active_dilemma.category}</span>
                      <h4>{active.state.active_dilemma.title}</h4>
                    </div>
                  </div>
                  <p>{active.state.active_dilemma.prompt}</p>
                  <div className="dilemma-choices">
                    {active.state.active_dilemma.choices.map((ch) => (
                      <label
                        key={ch.id}
                        className={`dilemma-choice ${dilemmaChoice === ch.id ? 'selected' : ''}`}
                      >
                        <input
                          type="radio"
                          name="dilemma"
                          checked={dilemmaChoice === ch.id}
                          onChange={() => setDilemmaChoice(ch.id)}
                        />
                        <div>
                          <b>{ch.label}</b>
                          <small>{ch.tradeoff}</small>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="sim-controls-block">
                <SliderField
                  label="Selling Price (per unit)"
                  value={price}
                  min={Math.max(20, Math.round(active.state.unit_variable_cost * 0.8))}
                  max={Math.max(250, Math.round(business.selling_price * 2.2))}
                  format="inr"
                  onChange={setPrice}
                />

                <div className="sim-subhead">
                  <TrendingUp /> Go-To-Market Channel Split (Total: {inr(totalMarketingSpend)})
                </div>
                <div className="form-grid-2">
                  <SliderField
                    label="Paid Ads (diminishing)"
                    value={paidAds}
                    min={0}
                    max={8000}
                    step={200}
                    format="inr"
                    onChange={setPaidAds}
                  />
                  <SliderField
                    label="Organic & Content (compounding)"
                    value={organicContent}
                    min={0}
                    max={5000}
                    step={200}
                    format="inr"
                    onChange={setOrganicContent}
                  />
                  <SliderField
                    label="Direct Sales Outreach"
                    value={directSales}
                    min={0}
                    max={4000}
                    step={200}
                    format="inr"
                    onChange={setDirectSales}
                  />
                  <SliderField
                    label="Campus Partnerships"
                    value={partnerships}
                    min={0}
                    max={4000}
                    step={200}
                    format="inr"
                    onChange={setPartnerships}
                  />
                </div>

                <SliderField
                  label="Product Quality & R&D Spend (reduces churn)"
                  value={qualityInvest}
                  min={0}
                  max={5000}
                  step={200}
                  format="inr"
                  onChange={setQualityInvest}
                />

                <div className="form-grid-2">
                  <label className="field">
                    <span>
                      <Users size={13} /> Team Hiring (Helpers: {active.state.team_helpers}, Cap:{' '}
                      {Math.round(
                        active.state.base_capacity +
                          active.state.team_helpers * active.state.capacity_per_helper,
                      )}
                      /mo)
                    </span>
                    <select
                      value={hiresDelta}
                      onChange={(e) => setHiresDelta(Number(e.target.value))}
                    >
                      <option value={-1}>Release 1 Helper (saves payroll, hurts morale)</option>
                      <option value={0}>Keep Current Team ({active.state.team_helpers} helpers)</option>
                      <option value={1}>
                        Hire +1 Helper (+{active.state.capacity_per_helper} cap, {inr(active.state.helper_monthly_salary)}/mo)
                      </option>
                      <option value={2}>
                        Hire +2 Helpers (+{active.state.capacity_per_helper * 2} cap)
                      </option>
                    </select>
                  </label>

                  <label className="field">
                    <span>Funding & Capital Structure</span>
                    <select
                      value={fundingAction}
                      onChange={(e) => setFundingAction(e.target.value as FundingAction)}
                    >
                      <option value="none">Stay Bootstrapped (0% dilution)</option>
                      <option value="micro_loan">
                        Micro-Loan (+₹{microLoan.amount.toLocaleString('en-IN')} · ₹
                        {microLoan.monthly_emi.toLocaleString('en-IN')}/mo for {microLoan.months} months ·{' '}
                        {microLoan.annual_pct.toFixed(1)}% a year)
                      </option>
                      <option value="angel_round">Campus Angel (+₹40,000 · -12% Equity)</option>
                      <option value="vc_seed">Pre-Seed VC (+₹1,00,000 · -22% Equity)</option>
                    </select>
                  </label>
                </div>

                <div className="form-grid-2">
                  <label className="field">
                    <span>
                      <Search size={13} /> Market Research (Unlock Hidden Info)
                    </span>
                    <select
                      value={researchAction}
                      onChange={(e) => setResearchAction(e.target.value as ResearchAction)}
                    >
                      <option value="none">No Research This Month (₹0)</option>
                      <option value="customer_interviews">
                        Customer Interviews (₹400 · Churn & Demand Ceiling)
                      </option>
                      <option value="ab_price_test">
                        A/B Price Test (₹750 · Optimal Price Elasticity)
                      </option>
                      <option value="competitor_audit">
                        Competitor Audit (₹600 · Rival Cost Floor)
                      </option>
                    </select>
                  </label>

                  <label className="field">
                    <span>
                      <Compass size={13} /> Strategic Pivot (Active: {active.state.active_pivot})
                    </span>
                    <select
                      value={pivotAction}
                      onChange={(e) => setPivotAction(e.target.value as PivotAction)}
                    >
                      <option value="none">Keep Current Business Model</option>
                      <option value="subscription">Pivot: Weekly Subscription (₹1,200 · -5pp Churn)</option>
                      <option value="premium_bundle">Pivot: Premium Bundle (₹1,200 · +8 Quality)</option>
                      <option value="b2b_bulk">Pivot: B2B Campus Bulk (₹1,200 · +25% Ceiling)</option>
                    </select>
                  </label>
                </div>

                <button
                  type="button"
                  className="button primary full-width"
                  onClick={() => void handleAdvanceTurn()}
                  disabled={stepping || active.status !== 'active'}
                >
                  <Play />{' '}
                  {active.status !== 'active'
                    ? `Run ${active.status.toUpperCase()} — Rewind Below to Branch`
                    : stepping
                      ? 'Simulating Market Clearing…'
                      : `Simulate Month ${active.current_turn + 1}`}
                </button>
              </div>
            </section>

            {/* RIGHT: Imperfect Info Intel + Causal Post-Mortem + Micro-Lessons */}
            <div className="sim-right-stack">
              <section className="card">
                <CardHeader
                  title="Imperfect Market Intelligence"
                  subtitle="Run research actions to replace blind guesses with evidence"
                />
                <div className="intel-list">
                  <div className={active.market_intel.research_unlocked.ab_price_test ? 'intel-row unlocked' : 'intel-row'}>
                    <Eye size={16} />
                    <div>
                      <b>Willingness-to-Pay & Elasticity</b>
                      <p>{active.market_intel.willingness_to_pay_hint}</p>
                    </div>
                  </div>
                  <div className={active.market_intel.research_unlocked.customer_interviews ? 'intel-row unlocked' : 'intel-row'}>
                    <Users size={16} />
                    <div>
                      <b>Customer Discovery & Demand Ceiling</b>
                      <p>{active.market_intel.customer_insight}</p>
                    </div>
                  </div>
                  <div className={active.market_intel.research_unlocked.competitor_audit ? 'intel-row unlocked' : 'intel-row'}>
                    <AlertTriangle size={16} />
                    <div>
                      <b>Competitor Intelligence</b>
                      <p>{active.market_intel.competitor_intel}</p>
                    </div>
                  </div>
                </div>
              </section>

              <section className="card">
                <CardHeader
                  title="Causal Post-Mortem (“Why Did This Happen?”)"
                  subtitle={
                    active.state.last_post_mortem
                      ? `Month ${active.state.last_post_mortem.turn} transparent cause-and-effect audit`
                      : 'Simulate Month 1 to see exact causal drivers'
                  }
                />
                {active.state.last_post_mortem ? (
                  <>
                    <p className="postmortem-summary">{active.state.last_post_mortem.summary}</p>
                    <div className="causal-list">
                      {active.state.last_post_mortem.causal_factors.map((cf, i) => (
                        <div key={i} className={`causal-item ${cf.severity}`}>
                          <b>{cf.cause}</b>
                          <p>{cf.effect}</p>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="muted-copy">
                    Every turn traces exact cause-and-effect—no black-box outcomes.
                  </p>
                )}
              </section>

              <section className="card">
                <CardHeader
                  title="Just-in-Time Micro-Lessons"
                  subtitle="Triggered automatically when you encounter each entrepreneurial concept"
                />
                <div className="micro-lessons-list">
                  {active.micro_lessons.map((ml) => (
                    <article className="micro-lesson-card" key={ml.id}>
                      <div className="ml-head">
                        <BookOpen size={15} />
                        <span>{ml.concept}</span>
                      </div>
                      <h4>{ml.title}</h4>
                      <code>{ml.formula}</code>
                      <p>{ml.explanation}</p>
                      <small>
                        <Lightbulb size={12} /> {ml.actionable_tip}
                      </small>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          </div>

          {/* Analytics Row: 5-Axis Radar Scorecard + Branch Comparison Trajectory */}
          <div className="two-col" style={{ marginTop: 16 }}>
            <section className="card">
              <CardHeader
                title="Multi-Dimensional Founder Scorecard"
                subtitle="Evaluates discipline, satisfaction, sustainability, risk & adaptability—not just raw revenue"
              />
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={active.scorecard.axes}>
                    <PolarGrid />
                    <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11 }} />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} />
                    <Radar
                      name={active.branch_name}
                      dataKey="score"
                      stroke="#0c8b69"
                      fill="#0c8b69"
                      fillOpacity={0.35}
                    />
                    <Tooltip />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card">
              <CardHeader
                title={
                  compareSession
                    ? `Timeline Comparison: ${active.branch_name} vs ${compareSession.branch_name}`
                    : 'Cash & Profit Trajectory (Rewind Below to Compare Branches)'
                }
                subtitle="Side-by-side timeline performance across simulated months"
              />
              {trajectoryChart.length > 0 ? (
                <div style={{ width: '100%', height: 270 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trajectoryChart}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" />
                      <YAxis />
                      <Tooltip formatter={(v) => inr(Number(v))} />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="activeCash"
                        name={`${active.branch_name} Cash`}
                        stroke="#0c8b69"
                        strokeWidth={2.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="activeProfit"
                        name={`${active.branch_name} Profit`}
                        stroke="#7657d6"
                        strokeWidth={2}
                      />
                      {compareSession && (
                        <Line
                          type="monotone"
                          dataKey="compareCash"
                          name={`${compareSession.branch_name} Cash`}
                          stroke="#d68b2f"
                          strokeDasharray="5 5"
                          strokeWidth={2.5}
                        />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="empty-state">
                  <Activity />
                  <p>Simulate Month 1 to begin plotting cash, profit, and branching curves.</p>
                </div>
              )}
            </section>
          </div>

          {/* Turn History + What-If Rewind & Branch Controls */}
          {active.history.length > 0 && (
            <section className="card" style={{ marginTop: 16 }}>
              <CardHeader
                title="Monthly Decision Log & What-If Time-Travel Branching"
                subtitle="Rewind to any past month to fork a Branch B and test an alternate strategy"
                action={
                  <button
                    type="button"
                    className="button ghost small"
                    onClick={() => void handleRewindAndBranch(0)}
                  >
                    <GitBranch /> Branch from Month 0
                  </button>
                }
              />
              <div className="heatmap-wrap">
                <table className="cohort-table">
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th>Season</th>
                      <th>Units (Cap%)</th>
                      <th>Revenue</th>
                      <th>Profit</th>
                      <th>Ending Cash</th>
                      <th>Churn / LTV:CAC</th>
                      <th>What-If Branch</th>
                    </tr>
                  </thead>
                  <tbody>
                    {active.history.map((h) => (
                      <tr key={h.turn}>
                        <td>
                          <b>M{h.turn}</b>
                        </td>
                        <td>{h.season}</td>
                        <td>
                          {h.units_sold} ({Math.round(h.capacity_utilization_pct)}%)
                        </td>
                        <td>{inr(h.revenue)}</td>
                        <td className={h.net_profit >= 0 ? 'pos-text' : 'neg-text'}>
                          {inr(h.net_profit)}
                        </td>
                        <td className={h.ending_cash >= 0 ? 'pos-text' : 'neg-text'}>
                          <b>{inr(h.ending_cash)}</b>
                        </td>
                        <td>
                          {h.churn_rate_pct}% · {h.ltv_cac_ratio.toFixed(1)}x
                        </td>
                        <td>
                          <button
                            type="button"
                            className="button ghost small"
                            onClick={() => void handleRewindAndBranch(h.turn)}
                          >
                            <GitBranch /> Rewind & Branch
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </>
  )
}
