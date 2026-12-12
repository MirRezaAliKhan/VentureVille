import {
  ArrowRight,
  Award,
  Lightbulb,
  PlusCircle,
  ShieldAlert,
  SlidersHorizontal,
  Store,
  TrendingUp,
  WalletCards,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CardHeader, MetricCard } from '../components/UiPrimitives'
import { inr } from '../format'
import type {
  BreakEven,
  Business,
  CashFlow,
  MonteCarlo,
  NavTab,
  Readiness,
  Roadmap,
  Sensitivity,
  TransactionLedgerResponse,
  UnitEconomics,
} from '../types'

export function OverviewView({
  business,
  unit,
  be,
  monte,
  cash,
  readiness,
  roadmap,
  sensitivity,
  ledger,
  setTab,
}: {
  business: Business
  unit: UnitEconomics
  be: BreakEven
  monte: MonteCarlo | null
  cash: CashFlow | null
  readiness: Readiness | null
  roadmap: Roadmap | null
  sensitivity: Sensitivity | null
  ledger: TransactionLedgerResponse | null
  setTab: (tab: NavTab) => void
}) {
  const totalMonthlyExpenses =
    unit.economic_variable_cost_per_unit * business.monthly_sales +
    unit.effective_monthly_fixed_costs

  const completedTasks = roadmap
    ? roadmap.tasks.filter((t) => t.completed).length
    : 0
  const totalTasks = roadmap ? roadmap.tasks.length : 7

  const waterfallData = [
    { name: 'Price', value: business.selling_price, kind: 'revenue' },
    ...unit.cost_breakdown.map((c) => ({
      name: c.name,
      value: -c.per_unit,
      kind: c.is_cash ? 'cash_cost' : 'economic_cost',
    })),
    {
      name: 'Contribution',
      value: unit.economic_contribution_per_unit,
      kind: 'profit',
    },
  ]

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="stage-banner">
            <span className="eyebrow">Founder Command Center</span>
            <span className="tag-pill">{business.stage || 'Controlled Pilot'}</span>
            {ledger?.first_rupee_achieved && (
              <span className="tag-pill gold">
                <Award /> First Sale Made
              </span>
            )}
          </div>
          <h1>{business.name} — Decision Overview</h1>
          <p>
            {business.description || 'Modelled unit economics, survival runway, and validation status.'}
          </p>
        </div>
        <div className="heading-actions">
          <button className="button ghost" onClick={() => setTab('launchpad')}>
            <PlusCircle /> New Idea / Template
          </button>
          <button className="button secondary" onClick={() => setTab('simulator')}>
            <SlidersHorizontal /> What-If Sandbox
          </button>
          <button className="button secondary" onClick={() => setTab('tycoon')}>
            <Store /> Play the campus game
          </button>
          <button className="button primary" onClick={() => setTab('sim_studio')}>
            <TrendingUp /> Play Live Sim Studio
          </button>
        </div>
      </div>

      {ledger && ledger.warnings.length > 0 && (
        <div className="warning-strip">
          <ShieldAlert />
          <div>
            <b>Active Drift Warning: {ledger.warnings[0].title}</b>
            <p>{ledger.warnings[0].detail}</p>
          </div>
          <button className="button ghost small" onClick={() => setTab('tracker')}>
            Inspect Ledger
          </button>
        </div>
      )}

      <div className="metric-grid">
        <MetricCard
          label="Monthly Net Revenue"
          value={inr(unit.monthly_revenue)}
          detail={`${business.monthly_sales} units × ${inr(unit.expected_net_revenue_per_unit)}`}
          tooltip="Expected monthly revenue after discounts and refunded sales."
        />
        <MetricCard
          label="Economic Contribution / Sale"
          value={inr(unit.economic_contribution_per_unit)}
          detail={`${unit.contribution_margin_pct}% margin · Cash: ${inr(unit.cash_contribution_per_unit)}`}
          tone={unit.economic_contribution_per_unit > 0 ? 'green' : 'red'}
          tooltip="Net revenue per unit minus all cash and imputed founder-time variable costs."
        />
        <MetricCard
          label="Monthly Operating Surplus"
          value={inr(unit.monthly_economic_profit)}
          detail={`Total economic costs: ${inr(totalMonthlyExpenses)}`}
          tone={unit.monthly_economic_profit >= 0 ? 'green' : 'red'}
        />
        <MetricCard
          label="Operating Break-Even"
          value={be.units !== null ? `${be.units} units` : 'Not achievable'}
          detail={be.sales_per_day ? `${be.sales_per_day} sales/day · ${inr(be.revenue)}` : be.message}
        />
      </div>

      <div className="metric-grid">
        <MetricCard
          label="Available Capital"
          value={inr(ledger ? ledger.remaining_cash : business.available_cash)}
          detail={`Startup outlay: ${inr(unit.startup_investment)}`}
        />
        <MetricCard
          label="Cash Runway"
          value={
            cash
              ? cash.no_projected_net_burn
                ? 'Cash-flow positive'
                : `${cash.runway_months} months`
              : '…'
          }
          detail={
            cash?.shortage_month
              ? `Shortage in Month ${cash.shortage_month}`
              : 'No cash deficit in 12m forecast'
          }
        />
        <MetricCard
          label="Profit Probability"
          value={monte ? `${monte.probability_of_profit_pct}%` : '…'}
          detail="5,000 conditional Monte Carlo runs"
          tone="purple"
        />
        <MetricCard
          label="First-Sale Progress"
          value={`${completedTasks} / ${totalTasks} steps`}
          detail={roadmap ? `${roadmap.timeline_days}-day validation plan` : 'Execution roadmap'}
        />
      </div>

      <div className="dashboard-grid">
        <section className="card wide">
          <CardHeader
            title={`How ${inr(business.selling_price)} becomes ${inr(unit.economic_contribution_per_unit)} per sale`}
            subtitle={`Perceived margin (${inr(unit.founder_original_estimated_profit)}) vs true economic contribution`}
            action={
              <button className="text-button" onClick={() => setTab('economics')}>
                Edit costs <ArrowRight />
              </button>
            }
          />
          <div style={{ width: '100%', height: 265 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfallData}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                <YAxis />
                <Tooltip formatter={(v) => inr(Number(v), 2)} />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {waterfallData.map((entry, i) => (
                    <Cell
                      key={i}
                      fill={
                        entry.kind === 'revenue'
                          ? '#0d292e'
                          : entry.kind === 'profit'
                            ? entry.value >= 0
                              ? '#0c8b69'
                              : '#d95061'
                            : entry.kind === 'economic_cost'
                              ? '#7657d6'
                              : '#d68b2f'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card action-card">
          <CardHeader title="Recommended Next Action" subtitle="Highest learning per rupee" />
          <div className="action-icon">
            <Lightbulb />
          </div>
          <h3>
            {unit.economic_contribution_per_unit <= 0
              ? 'Fix negative unit margin before selling'
              : !ledger?.first_rupee_achieved
                ? 'Secure 5 paid customer reservations'
                : 'Audit actual CAC & supplier batch pricing'}
          </h3>
          <p>
            {sensitivity?.top_three_fragile?.[0]?.mitigation ||
              'Validate willingness-to-pay with real pre-orders before purchasing bulk stock.'}
          </p>
          <div className="quick-links-stack">
            <button className="text-button" onClick={() => setTab('roadmap')}>
              Open First-Sale Roadmap <ArrowRight />
            </button>
            <button className="text-button" onClick={() => setTab('mentor')}>
              Ask AI Business Mentor <ArrowRight />
            </button>
          </div>
        </section>

        <section className="card">
          <CardHeader title="Readiness Score" subtitle="Explainable 100-point rubric" />
          <div className="readiness-row">
            <div
              className="score-ring"
              style={{ '--score': `${readiness?.score || 0}%` } as React.CSSProperties}
            >
              <strong>{readiness?.score ?? '…'}</strong>
              <span>/ 100</span>
            </div>
            <div>
              <b>{readiness?.classification || 'Calculating…'}</b>
              <p>
                {readiness?.critical_risks?.[0] ||
                  'Complete validation checks to strengthen pilot readiness.'}
              </p>
              <button className="text-button" onClick={() => setTab('readiness')}>
                Improve score <ArrowRight />
              </button>
            </div>
          </div>
        </section>

        <section className="card wide risk-preview">
          <ShieldAlert />
          <div>
            <span className="eyebrow">Top Fragile Assumption</span>
            <h3>{sensitivity?.risks[0]?.assumption || 'Evaluating sensitivity…'}</h3>
            <p>{sensitivity?.insight}</p>
          </div>
          <div className="risk-preview-actions">
            <button className="button ghost small" onClick={() => setTab('cash')}>
              <WalletCards /> Cash Flow
            </button>
            <button className="button secondary small" onClick={() => setTab('risk')}>
              <TrendingUp /> Risk Lab
            </button>
          </div>
        </section>
      </div>
    </>
  )
}
