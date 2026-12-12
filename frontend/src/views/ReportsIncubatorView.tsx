import { useEffect, useState } from 'react'
import {
  Activity,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Power,
  Save,
  ShieldAlert,
  Trash2,
  Zap,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  api,
  del,
  downloadCsvReport,
  openExecutiveReport,
  patch,
  post,
  put,
  sanitizeBusinessPayload,
} from '../api'
import { ThemeGrid } from '../components/ThemePicker'
import { CardHeader, MetricCard } from '../components/UiPrimitives'
import type { ThemeId } from '../theme'
import { inr } from '../format'
import type {
  Business,
  CohortShockItem,
  DecisionLogItem,
  IncubatorCohortResponse,
  UserProfile,
} from '../types'

export function ReportsView({
  ventureId,
  business,
}: {
  ventureId: number | null
  business: Business
}) {
  const reportModules = [
    ['Executive Feasibility Dossier', 'Complete 7-section printable / Save-as-PDF decision dossier with assumptions & limitations.'],
    ['Unit Economics & Cost Audit CSV', 'Per-sale breakdown of direct, selling, hidden, and economic founder-time costs.'],
    ['12-Month Cash Flow Forecast CSV', 'Opening cash, receipts, payments, net cash flow, and closing balances by month.'],
    ['Sensitivity & Fragility Ranking CSV', 'All one-at-a-time risk shocks, profit deltas, severities, and mitigations.'],
    ['Actual Transactions Ledger CSV', 'Recorded sales, expenses, refunds, quantities, and payment statuses.'],
  ]

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Reports & Structured Exports</span>
          <h1>Shareable evidence for mentors, incubators, and judges.</h1>
          <p>
            Every exported report embeds explicit model assumptions and methodological limitations.
          </p>
        </div>
        <button className="button primary" onClick={() => openExecutiveReport(business)}>
          <FileText /> Open Printable / PDF Dossier
        </button>
      </div>

      <div className="reports-grid">
        <article className="card report-hero-card">
          <div className="report-badge-row">
            <span className="tag-pill">Print / Save as PDF</span>
            <small>10-Module Coverage</small>
          </div>
          <h3>{business.name} — Executive Venture Analysis Dossier</h3>
          <p>
            Includes Feasibility Summary, Startup & Hidden Cost Audit, Unit Economics, Break-Even
            Thresholds, Sensitivity Tornado Table, 5,000-Trial Monte Carlo Summary, 12-Month Cash
            Forecast, Readiness Rubric, and Limitations.
          </p>
          <button className="button primary" onClick={() => openExecutiveReport(business)}>
            <Download /> Launch Printable / PDF Report
          </button>
        </article>

        <section className="card">
          <CardHeader
            title="CSV Analytical Exports"
            subtitle="RFC-4180 spreadsheets for Excel, Python, or incubator review"
          />
          <div className="csv-buttons-stack">
            <button
              className="button secondary full-width"
              onClick={() => downloadCsvReport('unit-economics', business, ventureId)}
            >
              <FileSpreadsheet /> Download Unit Economics CSV
            </button>
            <button
              className="button secondary full-width"
              onClick={() => downloadCsvReport('cash-flow', business, ventureId)}
            >
              <FileSpreadsheet /> Download 12-Month Cash Flow CSV
            </button>
            <button
              className="button secondary full-width"
              onClick={() => downloadCsvReport('sensitivity', business, ventureId)}
            >
              <FileSpreadsheet /> Download Risk Sensitivity CSV
            </button>
            <button
              className="button secondary full-width"
              onClick={() => downloadCsvReport('transactions', business, ventureId)}
            >
              <FileSpreadsheet /> Download Transactions Ledger CSV
            </button>
          </div>
        </section>
      </div>

      <section className="card" style={{ marginTop: 15 }}>
        <CardHeader title="Included Report Deliverables" />
        <div className="deliverables-list">
          {reportModules.map(([title, desc]) => (
            <div className="deliverable-row" key={title}>
              <CheckCircle2 />
              <div>
                <b>{title}</b>
                <p>{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

export function IncubatorView() {
  const [includeDemo, setIncludeDemo] = useState(true)
  const [cohort, setCohort] = useState<IncubatorCohortResponse | null>(null)
  const [shocks, setShocks] = useState<CohortShockItem[]>([])
  const [decisionLogs, setDecisionLogs] = useState<DecisionLogItem[]>([])
  const [shockTitle, setShockTitle] = useState('')
  const [shockDemand, setShockDemand] = useState(0.85)
  const [shockCost, setShockCost] = useState(1.15)
  const [shockBusy, setShockBusy] = useState(false)

  const refreshInstructorTools = () => {
    api<{ items: CohortShockItem[] }>('/incubator/shocks')
      .then((res) => setShocks(res.items))
      .catch(() => {})
    api<{ items: DecisionLogItem[] }>('/incubator/decision-logs')
      .then((res) => setDecisionLogs(res.items))
      .catch(() => {})
  }

  useEffect(() => {
    api<IncubatorCohortResponse>(`/incubator/cohort?include_demo_cohort=${includeDemo}`)
      .then(setCohort)
      .catch(() => {})
    refreshInstructorTools()
  }, [includeDemo])

  const triggerShock = async (preset: {
    title: string
    shock_type: CohortShockItem['shock_type']
    description: string
    demand_multiplier: number
    cost_multiplier: number
    price_pressure: number
  }) => {
    setShockBusy(true)
    try {
      await post<CohortShockItem>('/incubator/shocks', preset)
      refreshInstructorTools()
    } finally {
      setShockBusy(false)
    }
  }

  const handleToggleShock = async (id: number) => {
    await patch(`/incubator/shocks/${id}/toggle`, {})
    refreshInstructorTools()
  }

  const handleDeleteShock = async (id: number) => {
    await del(`/incubator/shocks/${id}`)
    refreshInstructorTools()
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">College E-Cell & Incubator Cohort View</span>
          <h1>Spot fragile student ventures before they burn savings.</h1>
          <p>
            Displays consented live student ventures alongside clearly labelled demo cohort
            benchmarks.
          </p>
        </div>
        <label className="cash-check card-pill-toggle">
          <input
            type="checkbox"
            checked={includeDemo}
            onChange={(e) => setIncludeDemo(e.target.checked)}
          />
          Include Demo Cohort Data
        </label>
      </div>

      {cohort && (
        <>
          <div className="notice" style={{ marginBottom: 15 }}>
            <Lock />
            <div>
              <b>Consent & Access Control Enforced</b>
              <p>{cohort.privacy_notice}</p>
              {!cohort.live_access && (
                <p>
                  <b>Showing demo cohort only.</b> Sign in with an Incubator / Mentor account to see
                  live ventures whose founders opted in.
                </p>
              )}
            </div>
          </div>

          <div className="metric-grid">
            <MetricCard
              label="Registered Cohort Ventures"
              value={`${cohort.summary.total_ventures}`}
              detail={`${cohort.consented_live_count} live opted-in · ${cohort.summary.total_ventures - cohort.consented_live_count} demo`}
            />
            <MetricCard
              label="Average Readiness Score"
              value={`${cohort.summary.average_readiness_score} / 100`}
              detail="Educational cohort rubric"
              tone="green"
            />
            <MetricCard
              label="Ventures Needing Mentor Help"
              value={`${cohort.summary.ventures_needing_assistance}`}
              detail="Negative margin or readiness < 55"
              tone="red"
            />
            <MetricCard
              label="First-Sale Milestones Earned"
              value={`${cohort.summary.first_sale_milestones_achieved}`}
              detail="Verified paid first customer"
              tone="purple"
            />
          </div>

          <div className="two-col">
            <section className="card">
              <CardHeader title="Cohort Ventures by Category" />
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cohort.categories}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0c8b69" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card">
              <CardHeader title="Common Cohort Bottlenecks" />
              <div className="checks single-col">
                <div className="critical">
                  <ShieldAlert /> Paid ad CAC + COD returns turning unit contribution negative
                </div>
                <div className="pending">
                  <Building2 /> Upfront inventory purchase before 5 customer interviews
                </div>
                <div>
                  <CheckCircle2 /> Service & campus pre-order pilots reach a first sale fastest
                </div>
              </div>
            </section>
          </div>

          <section className="card">
            <CardHeader
              title="Student Venture Triage Table"
              subtitle="Demo cohort rows are explicitly badged"
            />
            <div className="heatmap-wrap">
              <table className="cohort-table">
                <thead>
                  <tr>
                    <th>Venture</th>
                    <th>Category</th>
                    <th>Stage</th>
                    <th>Readiness</th>
                    <th>Unit Margin</th>
                    <th>Monthly Surplus</th>
                    <th>First Sale</th>
                    <th>Risk</th>
                    <th>Primary Bottleneck</th>
                  </tr>
                </thead>
                <tbody>
                  {cohort.ventures.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <b>{v.name}</b>
                        <br />
                        <small>{v.founder}</small>{' '}
                        {v.is_demo_cohort && <span className="tag-pill">Demo</span>}
                      </td>
                      <td>{v.category}</td>
                      <td>{v.stage}</td>
                      <td>
                        <b>{v.readiness_score}/100</b>
                      </td>
                      <td>{inr(v.contribution_per_unit)}</td>
                      <td>{inr(v.monthly_profit)}</td>
                      <td>{v.first_sale_achieved ? 'Yes' : 'Pending'}</td>
                      <td>
                        <span className={`severity-badge ${v.risk_level}`}>
                          {v.risk_level.toUpperCase()}
                        </span>
                      </td>
                      <td>{v.top_challenge}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Instructor Market Shock Console & Student Simulation Decision Logs */}
          <div className="two-col" style={{ marginTop: 16 }}>
            <section className="card">
              <CardHeader
                title="Instructor Market Shock Console"
                subtitle="Inject live macro shocks into both the Live Sim Studio & Shared-Market Arena"
              />
              <div className="shock-presets">
                <button
                  type="button"
                  className="button secondary small"
                  disabled={shockBusy}
                  onClick={() =>
                    void triggerShock({
                      title: 'Wholesale Raw Material Inflation (+20%)',
                      shock_type: 'inflation',
                      description: 'Supply chain squeeze raises unit input costs by 20% across all student ventures.',
                      demand_multiplier: 0.96,
                      cost_multiplier: 1.2,
                      price_pressure: 0.0,
                    })
                  }
                >
                  <Zap size={14} /> +20% Cost Inflation
                </button>
                <button
                  type="button"
                  className="button secondary small"
                  disabled={shockBusy}
                  onClick={() =>
                    void triggerShock({
                      title: 'Final Exam Week Demand Dip (-30%)',
                      shock_type: 'demand_dip',
                      description: 'Campus footfall drops 30% as students stay indoors for exam prep.',
                      demand_multiplier: 0.7,
                      cost_multiplier: 1.0,
                      price_pressure: 0.05,
                    })
                  }
                >
                  <Zap size={14} /> -30% Exam Demand Dip
                </button>
                <button
                  type="button"
                  className="button secondary small"
                  disabled={shockBusy}
                  onClick={() =>
                    void triggerShock({
                      title: 'Annual TechFest Demand Boom (+35%)',
                      shock_type: 'fest_surge',
                      description: 'Inter-college festival brings +35% buyer surge—tests capacity & fulfilment.',
                      demand_multiplier: 1.35,
                      cost_multiplier: 1.04,
                      price_pressure: -0.05,
                    })
                  }
                >
                  <Zap size={14} /> +35% Fest Boom
                </button>
              </div>

              <div className="custom-shock-form">
                <input
                  value={shockTitle}
                  onChange={(e) => setShockTitle(e.target.value)}
                  placeholder="Custom shock title (e.g. Payment Gateway Fee Hike)…"
                />
                <div className="form-grid-2">
                  <label className="field">
                    <span>Demand Multiplier (×{shockDemand})</span>
                    <input
                      type="number"
                      step="0.05"
                      min="0.4"
                      max="2.0"
                      value={shockDemand}
                      onChange={(e) => setShockDemand(Number(e.target.value) || 1)}
                    />
                  </label>
                  <label className="field">
                    <span>Unit Cost Multiplier (×{shockCost})</span>
                    <input
                      type="number"
                      step="0.05"
                      min="0.6"
                      max="2.0"
                      value={shockCost}
                      onChange={(e) => setShockCost(Number(e.target.value) || 1)}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  className="button primary small full-width"
                  disabled={shockBusy || shockTitle.trim().length < 3}
                  onClick={async () => {
                    await triggerShock({
                      title: shockTitle.trim(),
                      shock_type: 'custom',
                      description: `Instructor-triggered custom shock: Demand ×${shockDemand}, Cost ×${shockCost}.`,
                      demand_multiplier: shockDemand,
                      cost_multiplier: shockCost,
                      price_pressure: 0.0,
                    })
                    setShockTitle('')
                  }}
                >
                  <Zap size={14} /> Broadcast Custom Cohort Shock
                </button>
              </div>

              {shocks.length > 0 && (
                <div className="saved-scenarios-table" style={{ marginTop: 12 }}>
                  {shocks.map((sh) => (
                    <div className="saved-scenario-row" key={sh.id}>
                      <div>
                        <b>
                          {sh.title}{' '}
                          <span className={`severity-badge ${sh.active ? 'critical' : 'low'}`}>
                            {sh.active ? 'ACTIVE' : 'PAUSED'}
                          </span>
                        </b>
                        <small>
                          Demand ×{sh.demand_multiplier} · Cost ×{sh.cost_multiplier} · by {sh.created_by}
                        </small>
                      </div>
                      <div className="saved-scenario-nums">
                        <button
                          type="button"
                          className="button ghost small"
                          onClick={() => void handleToggleShock(sh.id)}
                          title="Toggle shock"
                        >
                          <Power size={13} /> {sh.active ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          className="icon-button danger"
                          onClick={() => void handleDeleteShock(sh.id)}
                          aria-label={`Delete shock ${sh.title}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <CardHeader
                title="Student Simulation Decision Logs"
                subtitle="Review live simulation runs, founder archetypes, and dilemma decisions"
              />
              {decisionLogs.length === 0 ? (
                <div className="empty-state">
                  <Activity />
                  <p>
                    No simulation runs recorded yet. Launch the <b>Live Sim Studio</b> to generate
                    decision logs and multi-dimensional learning scorecards.
                  </p>
                </div>
              ) : (
                <div className="saved-scenarios-table">
                  {decisionLogs.slice(0, 6).map((log) => (
                    <div className="decision-log-card" key={log.session_id}>
                      <div className="decision-log-top">
                        <div>
                          <b>
                            {log.title} <span className="tag-pill">{log.branch_name}</span>
                          </b>
                          <small>
                            {log.archetype} · M{log.turns_completed}/{log.max_turns} · Cash{' '}
                            {inr(log.ending_cash)} · Equity {log.equity_retained_pct}%
                          </small>
                        </div>
                        <span className="tag-pill gold">{log.overall_score}/100</span>
                      </div>
                      <p>{log.latest_summary}</p>
                      {log.dilemmas_resolved.length > 0 && (
                        <small className="log-dilemmas">
                          Key Decisions:{' '}
                          {log.dilemmas_resolved
                            .map((d) => `M${d.turn}: ${d.choice}`)
                            .join(' · ')}
                        </small>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </>
  )
}

export function SettingsView({
  ventureId,
  business,
  ventures,
  user,
  onSelectVenture,
  onSaveBusiness,
  onDeleteVenture,
  onOpenAuth,
  onLogout,
  theme,
  onThemeChange,
}: {
  ventureId: number | null
  business: Business
  ventures: Array<Business & { id: number }>
  user: UserProfile | null
  onSelectVenture: (v: Business & { id: number }) => void
  onSaveBusiness: (updated: Business) => Promise<void>
  onDeleteVenture: (id: number) => Promise<void>
  onOpenAuth: () => void
  onLogout: () => void
  theme: ThemeId
  onThemeChange: (id: ThemeId) => void
}) {
  const [name, setName] = useState(business.name)
  const [stage, setStage] = useState(business.stage || 'Controlled Pilot')
  const [channel, setChannel] = useState(business.sales_channel || 'Direct outreach')
  const [shareConsent, setShareConsent] = useState(Boolean(business.share_with_incubator))
  const [healthInfo, setHealthInfo] = useState<{ ai_provider: string; version: string } | null>(
    null,
  )
  const [statusMsg, setStatusMsg] = useState('')

  useEffect(() => {
    api<{ ai_provider: string; version: string }>('/health')
      .then(setHealthInfo)
      .catch(() => {})
  }, [])

  const handleSave = async () => {
    if (!ventureId) return
    const next: Business = {
      ...business,
      name,
      stage,
      sales_channel: channel,
      share_with_incubator: shareConsent,
    }
    await put(`/ventures/${ventureId}`, sanitizeBusinessPayload(next))
    await patch(`/ventures/${ventureId}/consent`, { share_with_incubator: shareConsent })
    await onSaveBusiness(next)
    setStatusMsg('Venture profile and privacy preferences saved to database.')
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Workspace & Privacy Settings</span>
          <h1>Manage ventures, persistence, and mentor sharing.</h1>
          <p>
            Configure founder consent for incubator visibility, persist edits, or switch between
            multiple ventures.
          </p>
        </div>
      </div>

      <section className="card" style={{ marginBottom: 16 }}>
        <CardHeader title="Appearance" subtitle="Pick a color theme — saved on this device." />
        <ThemeGrid theme={theme} onChange={onThemeChange} />
      </section>

      <div className="two-col">
        <section className="card">
          <CardHeader title="Active Venture Configuration & Consent" />
          <label className="field">
            <span>Venture Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="form-grid-2">
            <label className="field">
              <span>Current Venture Stage</span>
              <select value={stage} onChange={(e) => setStage(e.target.value)}>
                <option value="Idea Validation">Idea Validation</option>
                <option value="Controlled Pilot">Controlled Pilot</option>
                <option value="First Sale Achieved">First Sale Achieved</option>
                <option value="Early Repeat Sales">Early Repeat Sales</option>
              </select>
            </label>
            <label className="field">
              <span>Primary Sales Channel</span>
              <input value={channel} onChange={(e) => setChannel(e.target.value)} />
            </label>
          </div>

          <label className="consent-box">
            <input
              type="checkbox"
              checked={shareConsent}
              onChange={(e) => setShareConsent(e.target.checked)}
            />
            <div>
              <b>Share summary metrics with College Incubator / Mentor Dashboard</b>
              <small>
                When unchecked, your venture is strictly excluded from mentor cohort views.
              </small>
            </div>
          </label>

          <button className="button primary full-width" onClick={handleSave} disabled={!ventureId}>
            <Save /> Save Venture & Privacy Settings
          </button>
          {statusMsg && <div className="success">{statusMsg}</div>}
        </section>

        <section className="card">
          <CardHeader title="Account, Workspace Ventures & Engine Status" />
          <div className="account-box">
            {user ? (
              <>
                <div>
                  <b>{user.full_name}</b>
                  <small>
                    {user.email} · Role: {user.role}{' '}
                    {user.institution ? `· ${user.institution}` : ''}
                  </small>
                </div>
                <button className="button ghost small" onClick={onLogout}>
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <div>
                  <b>Anonymous Demo Workspace</b>
                  <small>Sign in to isolate private ventures under your own account</small>
                </div>
                <button className="button primary small" onClick={onOpenAuth}>
                  Sign In / Register
                </button>
              </>
            )}
          </div>

          <h4 style={{ margin: '16px 0 8px' }}>Saved Ventures in Current Workspace</h4>
          <div className="saved-scenarios-table">
            {ventures.map((v) => (
              <div className="saved-scenario-row" key={v.id}>
                <div>
                  <b>{v.name}</b>
                  <small>
                    {v.category} · Price {inr(v.selling_price)}
                  </small>
                </div>
                <div className="saved-scenario-nums">
                  <button
                    type="button"
                    className="button ghost small"
                    onClick={() => onSelectVenture(v)}
                  >
                    {v.id === ventureId ? 'Active' : 'Switch'}
                  </button>
                  {user && ventures.length > 1 && (
                    <button
                      type="button"
                      className="icon-button danger"
                      onClick={() => onDeleteVenture(v.id)}
                      aria-label={`Delete ${v.name}`}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {healthInfo && (
            <div className="thresholds-strip" style={{ marginTop: 16 }}>
              <div>
                <small>API Version</small>
                <b>v{healthInfo.version}</b>
              </div>
              <div>
                <small>Active AI Adapter</small>
                <b>{healthInfo.ai_provider}</b>
              </div>
              <div>
                <small>Persistence</small>
                <b>SQLAlchemy / SQLite</b>
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
