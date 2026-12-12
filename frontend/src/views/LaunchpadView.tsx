import { useEffect, useState } from 'react'
import {
  Check,
  Compass,
  Layers,
  ListChecks,
  PlusCircle,
  Rocket,
  Search,
  ShieldAlert,
  Wand2,
} from 'lucide-react'
import { api, post } from '../api'
import { CardHeader, MetricCard } from '../components/UiPrimitives'
import { inr } from '../format'
import type {
  Business,
  CostItem,
  IdeaAnalysisResponse,
  SuggestedCostItem,
  TemplateItem,
} from '../types'

const SAMPLE_IDEAS = [
  'I want to start a homemade snack business in my college with an initial budget of ₹5,000 selling snack boxes at ₹100.',
  'I want to offer peer coding and math tutoring for first-year students with ₹3,000 budget charging ₹500 per session.',
  'I want to launch a curated campus thrift clothing store on Instagram with ₹10,000 capital selling hoodies at ₹699.',
  'I want to build an AI lab-report formatting micro-SaaS for college students at ₹299 per month with ₹8,000 budget.',
]

export function LaunchpadView({
  onCreateVenture,
}: {
  onCreateVenture: (business: Business) => Promise<void>
}) {
  const [subTab, setSubTab] = useState<'analyzer' | 'templates'>('analyzer')
  const [ideaText, setIdeaText] = useState(SAMPLE_IDEAS[0])
  const [budgetInput, setBudgetInput] = useState<string>('5000')
  const [hoursInput, setHoursInput] = useState<string>('14')
  const [analyzing, setAnalyzing] = useState(false)
  const [creating, setCreating] = useState(false)
  const [analysis, setAnalysis] = useState<IdeaAnalysisResponse | null>(null)

  // Editable draft fields after idea analysis
  const [draftName, setDraftName] = useState('')
  const [draftCategory, setDraftCategory] = useState('')
  const [draftPrice, setDraftPrice] = useState(100)
  const [draftSales, setDraftSales] = useState(150)
  const [draftFixed, setDraftFixed] = useState(2500)
  const [draftStartup, setDraftStartup] = useState(3000)
  const [draftCash, setDraftCash] = useState(5000)
  const [draftChannel, setDraftChannel] = useState('')
  const [draftTarget, setDraftTarget] = useState('')
  const [selectedCosts, setSelectedCosts] = useState<Record<number, boolean>>({})

  const [templates, setTemplates] = useState<TemplateItem[]>([])
  const [categoryFilter, setCategoryFilter] = useState<string>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api<{ items: TemplateItem[] }>('/templates')
      .then((res) => setTemplates(res.items))
      .catch(() => {})
  }, [])

  const runIdeaAnalysis = async () => {
    setAnalyzing(true)
    setError('')
    try {
      const res = await post<IdeaAnalysisResponse>('/ideas/analyze', {
        idea: ideaText,
        budget: budgetInput ? Number(budgetInput) : null,
        working_hours_weekly: hoursInput ? Number(hoursInput) : 14,
      })
      setAnalysis(res)
      setDraftName(res.draft_business.name)
      setDraftCategory(res.draft_business.category)
      setDraftPrice(res.draft_business.selling_price)
      setDraftSales(res.draft_business.monthly_sales)
      setDraftFixed(res.draft_business.monthly_fixed_costs)
      setDraftStartup(res.draft_business.startup_investment)
      setDraftCash(res.draft_business.available_cash)
      setDraftChannel(res.draft_business.sales_channel || 'Direct outreach')
      setDraftTarget(res.draft_business.target_customers || '')

      const initialSelected: Record<number, boolean> = {}
      res.suggestions.suggested_cost_items.forEach((_, idx) => {
        initialSelected[idx] = true
      })
      setSelectedCosts(initialSelected)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not analyze idea')
    } finally {
      setAnalyzing(false)
    }
  }

  const handleAcceptAnalyzedVenture = async () => {
    if (!analysis) return
    setCreating(true)
    try {
      const chosenCosts: CostItem[] = analysis.suggestions.suggested_cost_items
        .filter((_, idx) => selectedCosts[idx])
        .map((item: SuggestedCostItem) => ({
          name: item.name,
          amount: item.amount,
          kind: item.kind,
          category: item.category,
          is_cash: item.is_cash,
        }))

      const newBiz: Business = {
        name: draftName || 'New Student Venture',
        description: ideaText,
        category: draftCategory || 'General',
        business_model: analysis.suggestions.revenue_model,
        target_customers: draftTarget,
        location: analysis.extracted.location,
        sales_channel: draftChannel,
        stage: 'Idea Validation',
        working_hours_weekly: Number(hoursInput) || 14,
        selling_price: Number(draftPrice),
        monthly_sales: Number(draftSales),
        monthly_fixed_costs: Number(draftFixed),
        startup_investment: Number(draftStartup),
        available_cash: Number(draftCash),
        discount_rate: 0,
        refund_rate: 0,
        recoverable_return_rate: 0,
        costs: chosenCosts,
      }
      await onCreateVenture(newBiz)
    } finally {
      setCreating(false)
    }
  }

  const launchTemplate = async (tpl: TemplateItem) => {
    setCreating(true)
    try {
      const biz: Business = {
        name: tpl.name,
        description: tpl.description,
        category: tpl.name,
        business_model: tpl.business_model || `${tpl.category} model`,
        target_customers: 'Campus & local early adopters',
        location: 'Campus / Local',
        sales_channel: tpl.sales_channel || 'Direct outreach',
        stage: 'Controlled Pilot',
        working_hours_weekly: 14,
        selling_price: tpl.selling_price,
        monthly_sales: tpl.monthly_sales,
        monthly_fixed_costs: tpl.monthly_fixed_costs,
        startup_investment: tpl.startup_investment ?? Math.round(tpl.monthly_fixed_costs * 1.2),
        available_cash: tpl.available_cash ?? Math.round(tpl.monthly_fixed_costs * 2),
        discount_rate: 0,
        refund_rate: 0,
        recoverable_return_rate: 0,
        costs: tpl.costs.map((c) => ({
          name: c.name,
          amount: c.amount,
          kind: c.kind || 'per_unit',
          category: c.category,
          is_cash: c.is_cash ?? true,
        })),
      }
      await onCreateVenture(biz)
    } finally {
      setCreating(false)
    }
  }

  const filteredTemplates = templates.filter((tpl) => {
    const catOk = categoryFilter === 'All' || tpl.category === categoryFilter
    const q = searchQuery.trim().toLowerCase()
    const qOk =
      !q ||
      tpl.name.toLowerCase().includes(q) ||
      tpl.description.toLowerCase().includes(q) ||
      tpl.category.toLowerCase().includes(q)
    return catOk && qOk
  })

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Venture Launchpad</span>
          <h1>Turn a raw idea into a structured financial model.</h1>
          <p>
            Describe your venture in plain language or start from 16 illustrative product, service,
            and digital templates.
          </p>
        </div>
        <div className="segmented-tabs compact">
          <button
            className={subTab === 'analyzer' ? 'active' : ''}
            onClick={() => setSubTab('analyzer')}
          >
            <Wand2 /> Idea Analyzer
          </button>
          <button
            className={subTab === 'templates' ? 'active' : ''}
            onClick={() => setSubTab('templates')}
          >
            <Layers /> 16 Templates
          </button>
        </div>
      </div>

      {error && <div className="inline-alert error">{error}</div>}

      {subTab === 'analyzer' ? (
        <div className="launchpad-stack">
          <section className="card">
            <CardHeader
              title="Natural-Language Business Idea Analyzer"
              subtitle="Extracts illustrative budget, pricing, channel, hidden costs, and assumptions to validate"
            />
            <textarea
              className="idea-textarea"
              rows={3}
              value={ideaText}
              onChange={(e) => setIdeaText(e.target.value)}
              placeholder="Describe what you want to sell, to whom, at what price, and your starting budget…"
            />
            <div className="sample-prompts">
              <span>Sample ideas:</span>
              {SAMPLE_IDEAS.map((sample, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setIdeaText(sample)}
                  className="chip-button"
                >
                  Example {i + 1}
                </button>
              ))}
            </div>
            <div className="analyzer-inputs-row">
              <label className="field">
                <span>Initial Available Budget (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Weekly Founder Hours Available</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={hoursInput}
                  onChange={(e) => setHoursInput(e.target.value)}
                />
              </label>
              <button
                className="button primary"
                onClick={runIdeaAnalysis}
                disabled={analyzing || ideaText.trim().length < 10}
              >
                <ListChecks /> {analyzing ? 'Analyzing Idea…' : 'Extract & Structure Plan'}
              </button>
            </div>
          </section>

          {analysis && (
            <div className="analyzer-results">
              <div className="notice">
                <ShieldAlert />
                <div>
                  <b>Review & edit every suggestion</b>
                  <p>{analysis.notice}</p>
                </div>
              </div>

              <div className="metric-grid">
                <MetricCard
                  label="Preview Contribution / Unit"
                  value={inr(analysis.preview_unit_economics.economic_contribution_per_unit)}
                  detail={`${analysis.preview_unit_economics.contribution_margin_pct}% margin`}
                  tone="green"
                />
                <MetricCard
                  label="Preview Monthly Surplus"
                  value={inr(analysis.preview_unit_economics.monthly_economic_profit)}
                  detail="under initial draft volume"
                />
                <MetricCard
                  label="Operating Break-Even"
                  value={
                    analysis.preview_break_even.units
                      ? `${analysis.preview_break_even.units} units`
                      : 'Unachievable'
                  }
                  detail={`Min viable price: ${inr(analysis.preview_break_even.minimum_viable_price)}`}
                />
                <MetricCard
                  label="Detected Budget"
                  value={inr(analysis.budget_detected)}
                  detail={analysis.suggestions.revenue_model}
                />
              </div>

              <div className="two-col">
                <section className="card">
                  <CardHeader
                    title="1. Review & Edit Extracted Parameters"
                    subtitle="Adjust any assumption before creating your venture"
                  />
                  <div className="form-grid-2">
                    <label className="field">
                      <span>Venture Name</span>
                      <input value={draftName} onChange={(e) => setDraftName(e.target.value)} />
                    </label>
                    <label className="field">
                      <span>Category</span>
                      <input value={draftCategory} onChange={(e) => setDraftCategory(e.target.value)} />
                    </label>
                    <label className="field">
                      <span>Selling Price (₹)</span>
                      <input
                        type="number"
                        min={1}
                        value={draftPrice}
                        onChange={(e) => setDraftPrice(Number(e.target.value))}
                      />
                    </label>
                    <label className="field">
                      <span>Expected Monthly Sales (units)</span>
                      <input
                        type="number"
                        min={0}
                        value={draftSales}
                        onChange={(e) => setDraftSales(Number(e.target.value))}
                      />
                    </label>
                    <label className="field">
                      <span>Monthly Fixed Costs (₹)</span>
                      <input
                        type="number"
                        min={0}
                        value={draftFixed}
                        onChange={(e) => setDraftFixed(Number(e.target.value))}
                      />
                    </label>
                    <label className="field">
                      <span>One-Time Startup Spend (₹)</span>
                      <input
                        type="number"
                        min={0}
                        value={draftStartup}
                        onChange={(e) => setDraftStartup(Number(e.target.value))}
                      />
                    </label>
                    <label className="field">
                      <span>Available Capital (₹)</span>
                      <input
                        type="number"
                        min={0}
                        value={draftCash}
                        onChange={(e) => setDraftCash(Number(e.target.value))}
                      />
                    </label>
                    <label className="field">
                      <span>Primary Sales Channel</span>
                      <input
                        value={draftChannel}
                        onChange={(e) => setDraftChannel(e.target.value)}
                      />
                    </label>
                  </div>
                  <label className="field">
                    <span>Target Customer Segment</span>
                    <input value={draftTarget} onChange={(e) => setDraftTarget(e.target.value)} />
                  </label>
                </section>

                <section className="card">
                  <CardHeader
                    title="2. Accept or Reject Suggested Cost Items"
                    subtitle="Uncheck any cost that does not apply to your delivery model"
                  />
                  <div className="suggestion-checklist">
                    {analysis.suggestions.suggested_cost_items.map((item, idx) => (
                      <label key={idx} className="cost-check-item">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedCosts[idx])}
                          onChange={(e) =>
                            setSelectedCosts((prev) => ({ ...prev, [idx]: e.target.checked }))
                          }
                        />
                        <div>
                          <div className="cost-check-head">
                            <b>{item.name}</b>
                            <span className="tag-pill">
                              {item.kind === 'percentage'
                                ? `${(item.amount * 100).toFixed(1)}%`
                                : inr(item.amount)}{' '}
                              · {item.is_cash ? 'Cash' : 'Economic'}
                            </span>
                          </div>
                          <small>{item.why}</small>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="assumptions-box">
                    <b>Key Assumptions Requiring Validation:</b>
                    <ul>
                      {analysis.suggestions.validation_assumptions.map((a) => (
                        <li key={a}>
                          <Compass /> {a}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    className="button primary full-width"
                    onClick={handleAcceptAnalyzedVenture}
                    disabled={creating}
                  >
                    <Rocket /> {creating ? 'Creating Venture…' : 'Create & Open Venture Workspace'}
                  </button>
                </section>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="templates-section">
          <div className="templates-toolbar">
            <div className="search-box">
              <Search />
              <input
                placeholder="Search 16 templates (food, SaaS, thrift, tutoring, photography…)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="segmented-tabs compact">
              {['All', 'Product', 'Service', 'Digital'].map((cat) => (
                <button
                  key={cat}
                  className={categoryFilter === cat ? 'active' : ''}
                  onClick={() => setCategoryFilter(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="notice" style={{ marginBottom: 16 }}>
            <ShieldAlert />
            <div>
              <b>Illustrative Starter Estimates</b>
              <p>
                All template prices, volumes, and costs are illustrative starting points—validate
                local supplier pricing and buyer demand in your own market.
              </p>
            </div>
          </div>

          <div className="templates-grid">
            {filteredTemplates.map((tpl) => (
              <article className="card template-card" key={tpl.slug}>
                <div className="template-card-top">
                  <span className="tag-pill">{tpl.category} · Illustrative</span>
                  <small>{tpl.business_model}</small>
                </div>
                <h3>{tpl.name}</h3>
                <p>{tpl.description}</p>
                <div className="template-metrics">
                  <div>
                    <small>Price</small>
                    <b>{inr(tpl.selling_price)}</b>
                  </div>
                  <div>
                    <small>Est. Volume</small>
                    <b>{tpl.monthly_sales}/mo</b>
                  </div>
                  <div>
                    <small>Fixed / mo</small>
                    <b>{inr(tpl.monthly_fixed_costs)}</b>
                  </div>
                </div>
                <div className="template-milestone">
                  <Check /> <span>First sale: {tpl.first_sale}</span>
                </div>
                <button
                  className="button secondary full-width"
                  onClick={() => launchTemplate(tpl)}
                  disabled={creating}
                >
                  <PlusCircle /> Load & Customize Template
                </button>
              </article>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
