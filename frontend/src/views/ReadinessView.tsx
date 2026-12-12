import { useEffect, useState } from 'react'
import { CheckCircle2, ShieldAlert, Target } from 'lucide-react'
import { api, post, sanitizeBusinessPayload } from '../api'
import { CardHeader, LoadingPanel } from '../components/UiPrimitives'
import type { Business, Readiness, ReadinessChecks } from '../types'

const CHECK_GROUPS: Array<{
  title: string
  items: Array<{ key: keyof ReadinessChecks; label: string; pts: number }>
}> = [
  {
    title: 'Customer Validation (25 pts)',
    items: [
      { key: 'target_audience_identified', label: 'Narrow target audience identified', pts: 5 },
      { key: 'customer_interviews_completed', label: '5+ customer interviews completed', pts: 5 },
      { key: 'demand_tested', label: 'Demand tested with real offer/pricing', pts: 5 },
      { key: 'purchase_commitments', label: 'Pre-orders or paid reservations collected', pts: 5 },
      { key: 'paying_customer', label: 'First genuine paying customer acquired', pts: 5 },
    ],
  },
  {
    title: 'Cost Preparedness (20 pts)',
    items: [
      { key: 'hidden_costs_reviewed', label: 'Hidden & selling costs reviewed', pts: 5 },
      { key: 'supplier_quotes_collected', label: 'Real supplier quotations collected', pts: 5 },
      { key: 'recurring_expenses_calculated', label: 'Monthly fixed expenses calculated', pts: 5 },
    ],
  },
  {
    title: 'Operational Readiness (15 pts)',
    items: [
      { key: 'mvp_prepared', label: 'Minimum viable sample / MVP prepared', pts: 4 },
      { key: 'sales_channel_identified', label: 'Primary sales channel selected', pts: 4 },
      { key: 'fulfilment_defined', label: 'Order delivery / fulfilment process defined', pts: 4 },
      { key: 'compliance_checked', label: 'Basic campus / safety compliance checked', pts: 3 },
    ],
  },
  {
    title: 'Financial Risk Preparedness (15 pts)',
    items: [
      { key: 'sensitivity_completed', label: 'Sensitivity & fragility analysis reviewed', pts: 4 },
      { key: 'contingency_budget', label: '10–15% cash contingency reserve allocated', pts: 4 },
      { key: 'runway_reviewed', label: 'Cash flow & collection delays reviewed', pts: 4 },
      { key: 'mitigation_actions_identified', label: 'Mitigation set for #1 fragile assumption', pts: 3 },
    ],
  },
]

const DEFAULT_CHECKS: ReadinessChecks = {
  target_audience_identified: true,
  customer_interviews_completed: false,
  demand_tested: false,
  purchase_commitments: false,
  paying_customer: false,
  hidden_costs_reviewed: true,
  supplier_quotes_collected: false,
  recurring_expenses_calculated: true,
  mvp_prepared: false,
  sales_channel_identified: true,
  fulfilment_defined: false,
  compliance_checked: false,
  sensitivity_completed: true,
  contingency_budget: false,
  runway_reviewed: true,
  mitigation_actions_identified: false,
}

export function ReadinessView({
  ventureId,
  business,
  readiness,
  onReadinessUpdate,
}: {
  ventureId: number | null
  business: Business
  readiness: Readiness | null
  onReadinessUpdate: (next: Readiness) => void
}) {
  const [checks, setChecks] = useState<ReadinessChecks>(DEFAULT_CHECKS)

  useEffect(() => {
    if (!ventureId) return
    api<{ checks: ReadinessChecks; result: Readiness }>(`/ventures/${ventureId}/readiness`)
      .then((res) => {
        setChecks(res.checks)
        onReadinessUpdate(res.result)
      })
      .catch(() => {})
  }, [ventureId, onReadinessUpdate])

  const toggleCheck = async (key: keyof ReadinessChecks) => {
    const next = { ...checks, [key]: !checks[key] }
    setChecks(next)
    try {
      const updated = await post<Readiness>('/readiness', {
        business: sanitizeBusinessPayload(business),
        venture_id: ventureId,
        ...next,
      })
      onReadinessUpdate(updated)
    } catch {
      // Keep UI responsive
    }
  }

  if (!readiness) return <LoadingPanel label="Scoring launch readiness…" />

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Explainable Business Readiness Score</span>
          <h1>A deterministic 100-point launch rubric.</h1>
          <p>{readiness.disclaimer}</p>
        </div>
      </div>

      {readiness.critical_risks.length > 0 && (
        <div className="warning-strip">
          <ShieldAlert />
          <div>
            <b>Critical Launch Blockers Remain Visible Regardless of Total Score</b>
            {readiness.critical_risks.map((risk) => (
              <p key={risk}>{risk}</p>
            ))}
          </div>
        </div>
      )}

      <div className="readiness-layout">
        <section className="card readiness-hero">
          <div
            className="score-ring large"
            style={{ '--score': `${readiness.score}%` } as React.CSSProperties}
          >
            <strong>{readiness.score}</strong>
            <span>/ 100</span>
          </div>
          <h2>{readiness.classification}</h2>
          <p>
            0–39: Not ready · 40–59: Requires improvement · 60–79: Moderately ready · 80–100:
            Ready for a controlled pilot.
          </p>

          <div className="score-bars" style={{ width: '100%', textAlign: 'left' }}>
            {Object.entries(readiness.breakdown).map(([k, val]) => {
              const max = readiness.max_points?.[k] || 25
              return (
                <div key={k}>
                  <span>
                    {k.replaceAll('_', ' ')}
                    <b>
                      {val} / {max}
                    </b>
                  </span>
                  <i>
                    <em style={{ width: `${Math.min(100, (val / max) * 100)}%` }} />
                  </i>
                </div>
              )
            })}
          </div>
        </section>

        <section className="card">
          <CardHeader
            title="Interactive Evidence Checklist"
            subtitle="Financial viability (25 pts) + itemized costs (5 pts) are auto-scored from your model"
          />
          <div className="readiness-groups">
            {CHECK_GROUPS.map((group) => (
              <div className="readiness-group" key={group.title}>
                <h4>{group.title}</h4>
                {group.items.map((item) => (
                  <label className="readiness-check-row" key={item.key}>
                    <input
                      type="checkbox"
                      checked={checks[item.key]}
                      onChange={() => toggleCheck(item.key)}
                    />
                    <span>{item.label}</span>
                    <b>+{item.pts}</b>
                  </label>
                ))}
              </div>
            ))}
          </div>
        </section>

        <section className="card full">
          <div className="two-col" style={{ marginBottom: 0 }}>
            <div>
              <CardHeader title="Verified Strengths" />
              <div className="checks single-col">
                {readiness.strengths.map((s) => (
                  <div key={s}>
                    <CheckCircle2 /> {s}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <CardHeader title="Highest-Impact Actions to Improve Score" />
              <div className="checks single-col">
                {readiness.improvement_actions.length > 0 ? (
                  readiness.improvement_actions.map((act) => (
                    <div className="pending" key={act.action}>
                      <Target /> {act.action} (+{act.points_gain} pts)
                    </div>
                  ))
                ) : (
                  <div>
                    <CheckCircle2 /> All readiness milestones verified for controlled pilot!
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
