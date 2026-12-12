import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Bot,
  Briefcase,
  CheckCircle2,
  Handshake,
  MessageSquareText,
  UserCheck,
} from 'lucide-react'
import { api, post, sanitizeBusinessPayload } from '../api'
import { CardHeader } from '../components/UiPrimitives'
import { inr } from '../format'
import type {
  Business,
  StakeholderEvaluation,
  StakeholderPersona,
  StakeholderPersonaInfo,
  StakeholderReplyResponse,
  UnitEconomics,
} from '../types'

interface ChatItem {
  role: 'user' | 'mentor'
  text: string
  provider?: string
  actions?: string[]
  evaluation?: StakeholderEvaluation
}

const SUGGESTED_QUESTIONS = [
  'Is my business profitable?',
  'What should my selling price be?',
  'How can I reduce my expenses?',
  'What happens if my supplier increases prices?',
  'How do I get my first customer?',
  'Should I purchase more inventory?',
  'Why is my readiness score low?',
  'Which business assumption should I validate first?',
  'How can I improve my profit margin?',
]

const PERSONA_PROMPTS: Record<StakeholderPersona, string[]> = {
  customer: [
    'What frustrates you most about your current late-night options on campus?',
    'Would you reserve a small Friday pilot batch via UPI pre-order if quality beats the canteen?',
    'How much did you actually spend on snacks or delivery apps last week?',
  ],
  investor: [
    'We earn positive economic contribution per unit with clear break-even volume and low cash burn—here is our validation plan.',
    'Why we are raising a milestone-linked micro-round only after proving repeat paid orders.',
    'Here is how we protect our downside if demand drops 25% or supplier costs rise 20%.',
  ],
  supplier: [
    'If we commit to a predictable weekly batch pickup for 4 weeks, can you offer an 8% volume discount and 7-day credit?',
    'We are comparing 3 local wholesale quotes—what MOQ tier unlocks better per-unit rates?',
    'Can we start with a paid pilot batch this week and move to credit settlement after order #2?',
  ],
}

export function MentorView({
  ventureId,
  business,
  unit,
}: {
  ventureId: number | null
  business: Business
  unit: UnitEconomics
}) {
  const [studioMode, setStudioMode] = useState<'mentor' | 'roleplay'>('mentor')

  // Existing AI Business Mentor state
  const [messages, setMessages] = useState<ChatItem[]>([
    {
      role: 'mentor',
      provider: 'local-rule-based',
      text: `I have loaded the exact deterministic model for ${business.name} (${inr(unit.economic_contribution_per_unit)}/unit economic contribution, ${inr(unit.monthly_economic_profit)}/month surplus). Ask me anything about pricing, supplier risk, inventory, or earning your first rupee.`,
    },
  ])
  const [question, setQuestion] = useState('')
  const [providerBadge, setProviderBadge] = useState('local-rule-based')
  const [sending, setSending] = useState(false)

  // Stakeholder Roleplay Lab state
  const [personas, setPersonas] = useState<StakeholderPersonaInfo[]>([])
  const [activePersona, setActivePersona] = useState<StakeholderPersona>('customer')
  const [roleplayLogs, setRoleplayLogs] = useState<Record<StakeholderPersona, ChatItem[]>>({
    customer: [],
    investor: [],
    supplier: [],
  })
  const [roleplayInput, setRoleplayInput] = useState('')
  const [roleplaySending, setRoleplaySending] = useState(false)
  const [lastEval, setLastEval] = useState<StakeholderEvaluation | null>(null)

  useEffect(() => {
    api<{ items: StakeholderPersonaInfo[] }>('/stakeholder/personas')
      .then((res) => {
        setPersonas(res.items)
        setRoleplayLogs((prev) => {
          const next = { ...prev }
          for (const p of res.items) {
            if (next[p.id].length === 0) {
              next[p.id] = [{ role: 'mentor', text: p.opening, provider: p.name }]
            }
          }
          return next
        })
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!ventureId) return
    api<Array<{ role: 'user' | 'mentor'; text: string; provider: string }>>(
      `/ventures/${ventureId}/mentor-history`,
    )
      .then((rows) => {
        if (rows.length > 0) {
          setMessages(rows)
          const lastMentor = [...rows].reverse().find((r) => r.role === 'mentor')
          if (lastMentor?.provider) setProviderBadge(lastMentor.provider)
        }
      })
      .catch(() => {})
  }, [ventureId])

  const ask = async (promptText = question) => {
    const trimmed = promptText.trim()
    if (!trimmed || sending) return
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }])
    setQuestion('')
    setSending(true)
    try {
      const res = await post<{
        provider: string
        answer: string
        recommended_actions?: string[]
      }>('/mentor', {
        question: trimmed,
        business: sanitizeBusinessPayload(business),
        venture_id: ventureId,
      })
      setProviderBadge(res.provider)
      setMessages((prev) => [
        ...prev,
        {
          role: 'mentor',
          provider: res.provider,
          text: res.answer,
          actions: res.recommended_actions,
        },
      ])
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'mentor',
          provider: 'offline-guard',
          text: 'Could not reach mentor service, but all financial calculators remain active.',
        },
      ])
    } finally {
      setSending(false)
    }
  }

  const sendRoleplay = async (promptText = roleplayInput) => {
    const trimmed = promptText.trim()
    if (!trimmed || roleplaySending) return
    const currentMsgs = roleplayLogs[activePersona]
    const turnNum = Math.max(1, Math.ceil(currentMsgs.length / 2))

    setRoleplayLogs((prev) => ({
      ...prev,
      [activePersona]: [...prev[activePersona], { role: 'user', text: trimmed }],
    }))
    setRoleplayInput('')
    setRoleplaySending(true)

    try {
      const res = await post<StakeholderReplyResponse>('/stakeholder/roleplay', {
        persona: activePersona,
        message: trimmed,
        business: sanitizeBusinessPayload(business),
        venture_id: ventureId,
        turn_number: turnNum,
      })
      setLastEval(res.evaluation)
      setRoleplayLogs((prev) => ({
        ...prev,
        [activePersona]: [
          ...prev[activePersona],
          {
            role: 'mentor',
            provider: res.provider,
            text: res.reply,
            evaluation: res.evaluation,
          },
        ],
      }))
    } catch {
      setRoleplayLogs((prev) => ({
        ...prev,
        [activePersona]: [
          ...prev[activePersona],
          { role: 'mentor', text: 'Stakeholder roleplay engine is temporarily unreachable.' },
        ],
      }))
    } finally {
      setRoleplaySending(false)
    }
  }

  const personaMeta = personas.find((p) => p.id === activePersona)
  const activeRoleplayMessages = roleplayLogs[activePersona] ?? []

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">AI Business Mentor & Stakeholder Roleplay Lab</span>
          <h1>
            {studioMode === 'mentor'
              ? 'Every answer is anchored in your calculated numbers.'
              : 'Practice pitching investors, interviewing customers & negotiating suppliers.'}
          </h1>
          <p>
            {studioMode === 'mentor'
              ? 'Supports Google Gemini, OpenAI, and automatic local rule-based fallback—never invents financial figures.'
              : 'Simulate tough real-world stakeholder conversations grounded in your exact unit economics with live negotiation scoring.'}
          </p>
        </div>
        <div className="segmented-tabs compact">
          <button
            type="button"
            className={studioMode === 'mentor' ? 'active' : ''}
            onClick={() => setStudioMode('mentor')}
          >
            <Bot /> AI Mentor
          </button>
          <button
            type="button"
            className={studioMode === 'roleplay' ? 'active' : ''}
            onClick={() => setStudioMode('roleplay')}
          >
            <MessageSquareText /> Stakeholder Roleplay
          </button>
        </div>
      </div>

      {studioMode === 'mentor' ? (
        <div className="mentor-grid">
          <div className="chat">
            <div className="messages">
              {messages.map((m, idx) => (
                <div className={`message ${m.role}`} key={idx}>
                  {m.role === 'mentor' && (
                    <span>
                      <Bot />
                    </span>
                  )}
                  <div className="message-bubble-wrap">
                    <p>{m.text}</p>
                    {m.actions && m.actions.length > 0 && (
                      <div className="mentor-action-list">
                        {m.actions.map((act) => (
                          <small key={act}>
                            <CheckCircle2 /> {act}
                          </small>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="suggestions">
              {SUGGESTED_QUESTIONS.map((s) => (
                <button type="button" key={s} onClick={() => ask(s)} disabled={sending}>
                  {s}
                </button>
              ))}
            </div>

            <div className="composer">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && ask()}
                placeholder="Ask about pricing, margins, supplier hikes, inventory, or first customers…"
              />
              <button type="button" onClick={() => ask()} disabled={sending} aria-label="Send question">
                <ArrowRight />
              </button>
            </div>
          </div>

          <aside className="card mentor-evidence-card">
            <CardHeader
              title="Live Grounding Evidence"
              subtitle={`Engine: ${providerBadge}`}
            />
            <div className="evidence-kv">
              <div>
                <span>Venture</span>
                <b>{business.name}</b>
              </div>
              <div>
                <span>Selling Price</span>
                <b>{inr(business.selling_price)}</b>
              </div>
              <div>
                <span>Perceived Margin</span>
                <b>{inr(unit.founder_original_estimated_profit)}/u</b>
              </div>
              <div>
                <span>Cash Contribution</span>
                <b>{inr(unit.cash_contribution_per_unit)}/u</b>
              </div>
              <div>
                <span>Economic Contribution</span>
                <b>{inr(unit.economic_contribution_per_unit)}/u</b>
              </div>
              <div>
                <span>Monthly Surplus</span>
                <b>{inr(unit.monthly_economic_profit)}</b>
              </div>
              <div>
                <span>Monthly Fixed Cost</span>
                <b>{inr(unit.effective_monthly_fixed_costs)}</b>
              </div>
              <div>
                <span>Available Cash</span>
                <b>{inr(business.available_cash)}</b>
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <>
          <div className="persona-switcher-grid">
            {(
              [
                ['customer', 'Skeptical Customer', 'Discovery Interview', UserCheck],
                ['investor', 'Campus Angel Investor', 'Seed Diligence Pitch', Briefcase],
                ['supplier', 'Wholesale Supplier', 'Cost & Credit Negotiation', Handshake],
              ] as const
            ).map(([id, label, sub, Icon]) => (
              <button
                key={id}
                type="button"
                className={`persona-card ${activePersona === id ? 'active' : ''}`}
                onClick={() => {
                  setActivePersona(id)
                  const latest = [...(roleplayLogs[id] ?? [])].reverse().find((m) => m.evaluation)
                  setLastEval(latest?.evaluation ?? null)
                }}
              >
                <Icon size={20} />
                <div>
                  <b>{label}</b>
                  <small>{sub}</small>
                </div>
              </button>
            ))}
          </div>

          <div className="mentor-grid">
            <div className="chat">
              {personaMeta && (
                <div className="persona-bio-bar">
                  <b>{personaMeta.name}</b> — <span>{personaMeta.bio}</span>
                </div>
              )}
              <div className="messages">
                {activeRoleplayMessages.map((m, idx) => (
                  <div className={`message ${m.role}`} key={idx}>
                    {m.role === 'mentor' && (
                      <span>
                        <Bot />
                      </span>
                    )}
                    <div className="message-bubble-wrap">
                      <p>{m.text}</p>
                      {m.evaluation && (
                        <div className="mentor-action-list">
                          <small>
                            <CheckCircle2 /> {m.evaluation.deal_outcome_hint}
                          </small>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="suggestions">
                {PERSONA_PROMPTS[activePersona].map((p) => (
                  <button
                    type="button"
                    key={p}
                    onClick={() => void sendRoleplay(p)}
                    disabled={roleplaySending}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="composer">
                <input
                  value={roleplayInput}
                  onChange={(e) => setRoleplayInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void sendRoleplay()}
                  placeholder={`Respond to ${personaMeta?.name ?? 'stakeholder'}…`}
                />
                <button
                  type="button"
                  onClick={() => void sendRoleplay()}
                  disabled={roleplaySending}
                  aria-label="Send roleplay message"
                >
                  <ArrowRight />
                </button>
              </div>
            </div>

            <aside className="card mentor-evidence-card">
              <CardHeader
                title="Live Conversation Rubric"
                subtitle="Evaluates clarity, financial evidence, and negotiation leverage"
              />
              {lastEval ? (
                <div className="roleplay-rubric">
                  <div className="roleplay-overall">
                    <span>Overall Pitch / Interview Score</span>
                    <strong>{lastEval.scores.overall} / 100</strong>
                    <small>{lastEval.deal_outcome_hint}</small>
                  </div>

                  <div className="sim-gauge">
                    <div>
                      <span>Clarity & Framing</span>
                      <b>{lastEval.scores.clarity}/100</b>
                    </div>
                    <div className="gauge-track">
                      <div className="gauge-fill green" style={{ width: `${lastEval.scores.clarity}%` }} />
                    </div>
                  </div>
                  <div className="sim-gauge">
                    <div>
                      <span>Financial Evidence Use</span>
                      <b>{lastEval.scores.evidence_use}/100</b>
                    </div>
                    <div className="gauge-track">
                      <div className="gauge-fill purple" style={{ width: `${lastEval.scores.evidence_use}%` }} />
                    </div>
                  </div>
                  <div className="sim-gauge">
                    <div>
                      <span>Negotiation / Discovery Leverage</span>
                      <b>{lastEval.scores.negotiation_leverage}/100</b>
                    </div>
                    <div className="gauge-track">
                      <div className="gauge-fill amber" style={{ width: `${lastEval.scores.negotiation_leverage}%` }} />
                    </div>
                  </div>

                  <div className="postmortem-summary">
                    <b>Mentor Coaching Tip:</b> {lastEval.coaching_tip}
                  </div>
                </div>
              ) : (
                <p className="muted-copy">
                  Send your first message (or click a starter prompt) to receive live structured
                  scoring and negotiation coaching grounded in {business.name}&apos;s exact numbers.
                </p>
              )}
            </aside>
          </div>
        </>
      )}
    </>
  )
}
