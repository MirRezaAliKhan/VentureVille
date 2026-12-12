import { useState } from 'react'
import {
  ArrowRight,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { post } from '../api'
import { CardHeader, MetricCard } from '../components/UiPrimitives'
import { CHART_COLORS, inr } from '../format'
import type { BreakEven, Business, CostItem, CostKind, SuggestedCostItem, UnitEconomics } from '../types'

export function EconomicsView({
  business,
  unit,
  be,
  onUpdateBusiness,
}: {
  business: Business
  unit: UnitEconomics
  be: BreakEven
  onUpdateBusiness: (next: Business) => void
}) {
  const [newName, setNewName] = useState('')
  const [newCategory, setNewCategory] = useState('Packaging')
  const [newKind, setNewKind] = useState<CostKind>('per_unit')
  const [newAmount, setNewAmount] = useState('10')
  const [newIsCash, setNewIsCash] = useState(true)
  const [discovered, setDiscovered] = useState<SuggestedCostItem[]>([])
  const [discovering, setDiscovering] = useState(false)

  const addCost = () => {
    const numeric = Number(newAmount)
    if (!newName.trim() || Number.isNaN(numeric) || numeric < 0) return
    const normalizedAmount = newKind === 'percentage' && numeric > 1 ? numeric / 100 : numeric
    const item: CostItem = {
      name: newName.trim(),
      category: newCategory,
      kind: newKind,
      amount: normalizedAmount,
      is_cash: newIsCash,
    }
    onUpdateBusiness({
      ...business,
      costs: [...business.costs, item],
    })
    setNewName('')
  }

  const removeCost = (idx: number) => {
    onUpdateBusiness({
      ...business,
      costs: business.costs.filter((_, i) => i !== idx),
    })
  }

  const updateCostAmount = (idx: number, rawVal: number) => {
    if (Number.isNaN(rawVal) || rawVal < 0) return
    const nextCosts = [...business.costs]
    nextCosts[idx] = { ...nextCosts[idx], amount: rawVal }
    onUpdateBusiness({ ...business, costs: nextCosts })
  }

  const toggleCostCash = (idx: number) => {
    const nextCosts = [...business.costs]
    nextCosts[idx] = { ...nextCosts[idx], is_cash: !nextCosts[idx].is_cash }
    onUpdateBusiness({ ...business, costs: nextCosts })
  }

  const runDiscovery = async () => {
    setDiscovering(true)
    try {
      const res = await post<{ items: SuggestedCostItem[] }>('/costs/discover', {
        category: business.category,
        business_model: business.business_model || 'Product sales',
        sales_channel: business.sales_channel || 'Direct outreach',
        selling_price: business.selling_price,
      })
      const existingNames = new Set(business.costs.map((c) => c.name.toLowerCase()))
      setDiscovered(res.items.filter((i) => !existingNames.has(i.name.toLowerCase())))
    } finally {
      setDiscovering(false)
    }
  }

  const importDiscovered = (item: SuggestedCostItem) => {
    onUpdateBusiness({
      ...business,
      costs: [
        ...business.costs,
        {
          name: item.name,
          amount: item.amount,
          kind: item.kind,
          category: item.category,
          is_cash: item.is_cash,
        },
      ],
    })
    setDiscovered((prev) => prev.filter((d) => d.name !== item.name))
  }

  const pieData = unit.cost_breakdown
    .filter((c) => c.per_unit > 0)
    .map((c) => ({ name: c.name, value: c.per_unit }))

  const comparisonBar = [
    {
      stage: 'Perceived Profit',
      amount: unit.founder_original_estimated_profit,
    },
    {
      stage: 'Gross Margin',
      amount: unit.gross_margin_per_unit,
    },
    {
      stage: 'Cash Contribution',
      amount: unit.cash_contribution_per_unit,
    },
    {
      stage: 'Economic Contribution',
      amount: unit.economic_contribution_per_unit,
    },
  ]

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Hidden Cost Engine & Unit Economics</span>
          <h1>Profit you can defend down to the rupee.</h1>
          <p>
            Distinguishes gross margin, cash contribution, and true economic contribution without
            double-counting refunds or founder time.
          </p>
        </div>
        <button className="button secondary" onClick={runDiscovery} disabled={discovering}>
          <Search /> {discovering ? 'Scanning…' : 'Discover Overlooked Costs'}
        </button>
      </div>

      <div className="comparison">
        <article>
          <small>Founder’s Initial Perceived Profit</small>
          <strong>{inr(unit.founder_original_estimated_profit)}</strong>
          <span>Selling price minus primary direct cost only</span>
        </article>
        <ArrowRight />
        <article>
          <small>Cash Contribution / Sale</small>
          <strong>{inr(unit.cash_contribution_per_unit)}</strong>
          <span>{unit.cash_contribution_margin_pct}% cash margin (bank impact)</span>
        </article>
        <ArrowRight />
        <article className="highlight">
          <small>True Economic Contribution / Sale</small>
          <strong>{inr(unit.economic_contribution_per_unit)}</strong>
          <span>{unit.contribution_margin_pct}% margin after imputed founder time</span>
        </article>
      </div>

      {discovered.length > 0 && (
        <section className="card discovery-drawer">
          <CardHeader
            title="Suggested Hidden Costs for Your Category & Channel"
            subtitle="Click + Add on any overlooked expense relevant to your operation"
          />
          <div className="discovered-grid">
            {discovered.map((item) => (
              <div className="discovered-item" key={item.name}>
                <div>
                  <span className="tag-pill">
                    {item.group} · {item.is_cash ? 'Cash' : 'Economic'}
                  </span>
                  <h4>{item.name}</h4>
                  <p>{item.why}</p>
                </div>
                <button className="button ghost small" onClick={() => importDiscovered(item)}>
                  <Plus /> Add (
                  {item.kind === 'percentage'
                    ? `${(item.amount * 100).toFixed(1)}%`
                    : inr(item.amount)}
                  )
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="metric-grid">
        <MetricCard
          label="Expected Net Revenue / Unit"
          value={inr(unit.expected_net_revenue_per_unit, 2)}
          detail={`Gross price: ${inr(unit.gross_revenue_per_unit)}`}
        />
        <MetricCard
          label="Gross Margin / Unit"
          value={inr(unit.gross_margin_per_unit, 2)}
          detail={`${unit.gross_margin_pct}% after direct product costs`}
        />
        <MetricCard
          label="Total Economic Variable Cost"
          value={inr(unit.economic_variable_cost_per_unit, 2)}
          detail={`Cash variable: ${inr(unit.cash_variable_cost_per_unit, 2)}`}
        />
        <MetricCard
          label="Monthly Economic Profit"
          value={inr(unit.monthly_economic_profit)}
          detail={`Cash profit: ${inr(unit.monthly_cash_profit)}`}
          tone={unit.monthly_economic_profit >= 0 ? 'green' : 'red'}
        />
      </div>

      <div className="two-col">
        <section className="card">
          <CardHeader
            title="Interactive Cost Structure Editor"
            subtitle="Supports per-unit, per-order, % of price, monthly fixed, and one-time startup costs"
          />
          <div className="editable-cost-list">
            {business.costs.map((c, idx) => (
              <div className="editable-cost-row" key={`${c.name}-${idx}`}>
                <div className="cost-row-meta">
                  <b>{c.name}</b>
                  <small>
                    {c.category} · {c.kind.replace('_', ' ')}
                  </small>
                </div>
                <button
                  type="button"
                  className={c.is_cash ? 'chip-toggle cash' : 'chip-toggle econ'}
                  onClick={() => toggleCostCash(idx)}
                  title="Toggle Cash vs Imputed Economic Cost"
                >
                  {c.is_cash ? 'Cash' : 'Economic'}
                </button>
                <input
                  type="number"
                  step={c.kind === 'percentage' ? '0.01' : '1'}
                  min={0}
                  className="cost-inline-input"
                  value={c.amount}
                  onChange={(e) => updateCostAmount(idx, Number(e.target.value))}
                  aria-label={`${c.name} amount`}
                />
                <button
                  type="button"
                  className="icon-button danger"
                  onClick={() => removeCost(idx)}
                  aria-label={`Remove ${c.name}`}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>

          <div className="add-cost-bar">
            <input
              placeholder="Cost name (e.g. Sticker seal)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)}>
              <option value="Ingredients">Ingredients</option>
              <option value="Materials">Materials</option>
              <option value="Packaging">Packaging</option>
              <option value="Delivery">Delivery</option>
              <option value="Marketing">Marketing / CAC</option>
              <option value="Platform">Platform Fee</option>
              <option value="Payment fees">Payment Fees</option>
              <option value="Wastage">Wastage</option>
              <option value="Returns">Returns</option>
              <option value="Labour">Founder / Labour</option>
              <option value="Software">Software</option>
            </select>
            <select value={newKind} onChange={(e) => setNewKind(e.target.value as CostKind)}>
              <option value="per_unit">Per unit (₹)</option>
              <option value="per_order">Per order (₹)</option>
              <option value="percentage">% of price (e.g. 0.03)</option>
              <option value="monthly">Monthly fixed (₹)</option>
              <option value="startup">One-time startup (₹)</option>
            </select>
            <input
              type="number"
              min={0}
              step="any"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
            />
            <label className="cash-check">
              <input
                type="checkbox"
                checked={newIsCash}
                onChange={(e) => setNewIsCash(e.target.checked)}
              />
              Cash
            </label>
            <button type="button" className="button primary small" onClick={addCost}>
              <Plus /> Add
            </button>
          </div>
        </section>

        <section className="card">
          <CardHeader title="Variable Cost Composition & Margin Ladder" />
          <div style={{ width: '100%', height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={2}
                >
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => inr(Number(v), 2)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div style={{ width: '100%', height: 155, marginTop: 10 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonBar}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
                <YAxis />
                <Tooltip formatter={(v) => inr(Number(v), 2)} />
                <Bar dataKey="amount" radius={[6, 6, 0, 0]} fill="#0c8b69" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="card">
        <CardHeader
          title="Operating Break-Even Simulator"
          subtitle={
            be.achievable
              ? `Break-even at ${be.units} units (${inr(be.revenue)}/month · ${be.sales_per_day}/day · ${be.sales_per_week}/week)`
              : be.message
          }
        />

        {!be.achievable && (
          <div className="inline-alert error" style={{ marginBottom: 14 }}>
            <ShieldAlert /> {be.message}
          </div>
        )}

        <div className="metric-grid" style={{ marginBottom: 16 }}>
          <MetricCard
            label="Minimum Viable Price"
            value={inr(be.minimum_viable_price, 2)}
            detail={`at ${business.monthly_sales} units/month`}
          />
          <MetricCard
            label="Max Sustainable Variable Cost"
            value={inr(be.maximum_sustainable_variable_cost, 2)}
            detail="per unit before monthly loss"
          />
          <MetricCard
            label="Margin of Safety"
            value={
              be.margin_of_safety_units !== null ? `${be.margin_of_safety_units} units` : 'None'
            }
            detail={
              be.margin_of_safety_pct !== null
                ? `${be.margin_of_safety_pct}% volume cushion`
                : undefined
            }
          />
          <MetricCard
            label="Startup Investment Recovery"
            value={be.recovery_months !== null ? `${be.recovery_months} months` : 'Not recovered'}
            detail={`Startup capital: ${inr(unit.startup_investment)}`}
          />
        </div>

        {be.chart && (
          <div style={{ width: '100%', height: 310 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={be.chart}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="units" tickFormatter={(v) => `${Math.round(Number(v))}`} />
                <YAxis />
                <Tooltip formatter={(v) => inr(Number(v))} />
                <Legend />
                {be.units !== null && (
                  <ReferenceLine
                    x={be.units}
                    stroke="#7657d6"
                    strokeDasharray="4 4"
                    label={{ value: `BE: ${be.units}u`, position: 'top', fill: '#7657d6', fontSize: 11 }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="revenue"
                  name="Net Revenue"
                  stroke="#0c8b69"
                  strokeWidth={3}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="total_cost"
                  name="Total Operating Cost"
                  stroke="#d95061"
                  strokeWidth={3}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </>
  )
}
