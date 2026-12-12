import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CircleDollarSign,
  GraduationCap,
  LogIn,
  Play,
  Rocket,
  ShieldAlert,
  Target,
  TrendingUp,
} from 'lucide-react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { ThemePicker } from '../components/ThemePicker'
import { Logo } from '../components/UiPrimitives'
import { CHART_COLORS, inr } from '../format'
import type { ThemeId } from '../theme'
import type { UserProfile } from '../types'

export function LandingView({
  theme,
  onThemeChange,
  onEnterDemo,
  onStartIdea,
  onOpenAuth,
  onPlayGame,
  user,
  loading,
}: {
  theme: ThemeId
  onThemeChange: (id: ThemeId) => void
  onPlayGame?: () => void
  onEnterDemo: () => void
  onStartIdea: () => void
  onOpenAuth: () => void
  user: UserProfile | null
  loading: boolean
}) {
  const [previewIngredient, setPreviewIngredient] = useState(35)
  const otherHidden = 41 // Packaging 8 + Delivery 10 + CAC 8 + Wastage 5 + Founder time 7 + Payment 3
  const trueCost = previewIngredient + otherHidden
  const contribution = 100 - trueCost
  const breakEvenUnits = contribution > 0 ? Math.ceil(5000 / contribution) : null
  const monthlySurplus = 300 * contribution - 5000

  const previewChart = [
    { name: 'Price', value: 100 },
    { name: 'Perceived', value: 100 - previewIngredient },
    { name: 'True Cost', value: trueCost },
    { name: 'True Margin', value: Math.max(0, contribution) },
  ]

  const sampleTemplates = [
    { name: 'Homemade Snacks', tag: 'Product', price: '₹120', margin: '₹34/unit', first: '10 paid hostel tasting boxes' },
    { name: 'Peer Tutoring', tag: 'Service', price: '₹600', margin: '₹335/session', first: '1 paid diagnostic workshop' },
    { name: 'Micro-SaaS', tag: 'Digital', price: '₹499/mo', margin: '₹314/user', first: '3 paid pilot design partners' },
    { name: 'Thrift Apparel', tag: 'Product', price: '₹699', margin: '₹264/item', first: '5-item Instagram paid drop' },
  ]

  return (
    <div className="landing">
      <header className="landing-nav">
        <Logo />
        <nav aria-label="Landing sections">
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
          <a href="#templates">Templates</a>
          <a href="#ecosystem">For Campuses</a>
        </nav>
        <div className="landing-nav-actions">
          <ThemePicker theme={theme} onChange={onThemeChange} variant="icon" />
          {onPlayGame && (
            <button className="button ghost small" onClick={onPlayGame}>
              Play the game
            </button>
          )}
          <button className="button ghost small" onClick={onOpenAuth}>
            <LogIn /> {user ? user.full_name.split(' ')[0] : 'Sign In'}
          </button>
          <button className="button primary small" onClick={onEnterDemo} disabled={loading}>
            Explore Live Demo
          </button>
        </div>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="pill">VentureVille · learn business by running one</div>
            <h1>
              Don’t Just Start a Business. <em>Simulate Your Success.</em>
            </h1>
            <p>
              Turn your business idea into a financially evaluated plan, discover hidden costs,
              understand your risks and find your path to your first paying customer.
            </p>
            <div className="hero-actions">
              <button className="button primary" onClick={onStartIdea}>
                <Rocket /> Start Your Business Simulation
              </button>
              <button className="button secondary" onClick={onEnterDemo}>
                <Play /> Explore Live Demo
              </button>
            </div>
            <small className="trust-line">
              <ShieldAlert /> Works locally without paid AI keys · Deterministic NumPy & financial engine
            </small>
          </div>

          <motion.div
            className="preview"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <div className="preview-head">
              <span>
                <i /> Campus Bites · Interactive Preview
              </span>
              <b>₹100 Snack · 300 Sales/mo</b>
            </div>
            <div className="preview-main">
              <div>
                <small>Perceived ₹{100 - previewIngredient} → True Economic Contribution</small>
                <strong>{inr(contribution)}</strong>
                <span>
                  per snack · Break-even:{' '}
                  <b>{breakEvenUnits ? `${breakEvenUnits} units` : 'Unachievable'}</b> · Monthly:{' '}
                  <b>{inr(monthlySurplus)}</b>
                </span>
              </div>
              <div className="mini-gauge">
                <span>{Math.max(0, contribution)}%</span>
                <small>Margin</small>
              </div>
            </div>

            <div className="landing-mini-slider">
              <div className="mini-slider-row">
                <span>Try dragging Ingredient Cost:</span>
                <b>₹{previewIngredient} / unit</b>
              </div>
              <input
                type="range"
                min={25}
                max={60}
                value={previewIngredient}
                onChange={(e) => setPreviewIngredient(Number(e.target.value))}
                aria-label="Preview ingredient cost"
              />
            </div>

            <div style={{ width: '100%', height: 155 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={previewChart}>
                  <XAxis dataKey="name" tickLine={false} axisLine={false} />
                  <Tooltip formatter={(val) => inr(Number(val))} />
                  <Bar dataKey="value" radius={[7, 7, 0, 0]}>
                    {previewChart.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="preview-alert">
              <ShieldAlert />
              <span>
                At ₹50 ingredients, contribution drops from ₹24 to ₹9 and break-even jumps from 209
                to 556 units.
              </span>
            </div>
          </motion.div>
        </section>

        <section className="stats" id="research">
          <div>
            <strong>22%</strong>
            <span>of Indian college students have started a business</span>
          </div>
          <div>
            <strong>50%</strong>
            <span>do not know an entrepreneur beyond their parents</span>
          </div>
          <div>
            <strong>
              10% <i>vs</i> 23%
            </strong>
            <span>of active student ventures have made a first sale: India vs globally</span>
          </div>
          <p>
            Source: Supplied Datanyx ’26 problem statement & GUESSS India research summary (marked
            pending independent verification against the original GUESSS report).
          </p>
        </section>

        <section className="section" id="how">
          <span className="eyebrow">How VentureVille works</span>
          <h2>Ideas are exciting. Blind spots are expensive.</h2>
          <div className="steps">
            {[
              ['01', 'Describe or Pick a Template', 'Enter your business idea in plain English or customize 16 student-ready venture templates.'],
              ['02', 'Expose Hidden Costs', 'Uncover packaging, delivery, gateway fees, wastage, returns, and unpaid founder hours.'],
              ['03', 'Simulate Risk & Runway', 'Run 5,000 Monte Carlo trials, sensitivity shocks, and 12-month cash runway forecasts.'],
              ['04', 'Make Your First Sale', 'Follow a low-risk validation roadmap, track actual transactions, and receive drift alerts.'],
            ].map((step) => (
              <article key={step[0]}>
                <b>{step[0]}</b>
                <h3>{step[1]}</h3>
                <p>{step[2]}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section features" id="features">
          <div>
            <span className="eyebrow">Decision intelligence, not guesswork</span>
            <h2>Every recommendation is backed by auditable maths.</h2>
            <p>
              Deterministic backend engines compute unit economics, break-even thresholds, cash flow,
              and stochastic distributions. The AI mentor explains calculated numbers—never invents
              them.
            </p>
          </div>
          <div className="feature-grid">
            {[
              [CircleDollarSign, 'Hidden Cost & Cash vs Economic Split', 'Separate bank-balance cash contribution from economic profit after imputed founder time.'],
              [TrendingUp, '5,000-Trial Seeded Monte Carlo', 'Model bounded triangular uncertainty across price, demand, and costs with reproducible seeds.'],
              [ShieldAlert, 'Tornado & 2D Risk Heatmap', 'Pinpoint the exact price, cost, or volume threshold where your venture turns unprofitable.'],
              [Target, 'Virtual Sandbox & First-Sale Tracker', 'Compare Pickup vs Delivery or Pre-Orders vs Stock before spending a single rupee.'],
            ].map(([Icon, title, text]) => {
              const IconComp = Icon as typeof CircleDollarSign
              return (
                <article key={String(title)}>
                  <IconComp />
                  <h3>{String(title)}</h3>
                  <p>{String(text)}</p>
                </article>
              )
            })}
          </div>
        </section>

        <section className="section" id="templates">
          <div className="section-split-head">
            <div>
              <span className="eyebrow">16 Editable Starter Models</span>
              <h2>Launch from illustrative product, service, or digital templates.</h2>
            </div>
            <button className="button ghost" onClick={onStartIdea}>
              Browse all 16 templates <ArrowRight />
            </button>
          </div>
          <div className="template-preview-grid">
            {sampleTemplates.map((tpl) => (
              <article className="card template-mini-card" key={tpl.name}>
                <span className="tag-pill">{tpl.tag} · Illustrative</span>
                <h3>{tpl.name}</h3>
                <div className="template-mini-stats">
                  <div>
                    <small>Illustrative Price</small>
                    <b>{tpl.price}</b>
                  </div>
                  <div>
                    <small>Est. Contribution</small>
                    <b>{tpl.margin}</b>
                  </div>
                </div>
                <p>First milestone: {tpl.first}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section audience-grid" id="ecosystem">
          <article className="card audience-card">
            <div className="audience-icon">
              <GraduationCap />
            </div>
            <span className="eyebrow">For Students & First-Time Founders</span>
            <h3>Validate before you spend your savings.</h3>
            <ul>
              <li>
                <CheckCircle2 /> Understand real unit margin with zero accounting jargon
              </li>
              <li>
                <CheckCircle2 /> Compare low-capital pre-order strategies in the Virtual Sandbox
              </li>
              <li>
                <CheckCircle2 /> Step-by-step roadmap to your first genuine paid order
              </li>
            </ul>
          </article>
          <article className="card audience-card">
            <div className="audience-icon purple">
              <Building2 />
            </div>
            <span className="eyebrow">For College E-Cells & Startup Incubators</span>
            <h3>Structured diagnostics for student cohorts.</h3>
            <ul>
              <li>
                <CheckCircle2 /> Consent-protected cohort readiness & fragility overview
              </li>
              <li>
                <CheckCircle2 /> Standardised printable feasibility dossiers for review panels
              </li>
              <li>
                <CheckCircle2 /> Spot negative-margin or over-inventoried teams early
              </li>
            </ul>
          </article>
        </section>

        <section className="cta">
          <div>
            <span>Datanyx ’26 · EdTech · Problem Statement 1602</span>
            <h2>Ready to stress-test your first venture?</h2>
          </div>
          <div className="cta-buttons">
            <button className="button light" onClick={onStartIdea}>
              Analyze My Idea <ArrowRight />
            </button>
            <button className="button secondary-invert" onClick={onEnterDemo}>
              Open Campus Bites Demo
            </button>
          </div>
        </section>
      </main>

      <footer>
        <Logo />
        <p>
          Educational decision support—not financial or legal advice. Template and simulated outputs
          are conditional on stated assumptions.
        </p>
      </footer>
    </div>
  )
}
