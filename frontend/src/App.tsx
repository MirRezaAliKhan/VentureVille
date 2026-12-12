import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  BarChart3,
  Bot,
  Building2,
  ChevronRight,
  CircleDollarSign,
  Compass,
  Database,
  Download,
  FileText,
  Gamepad2,
  Gauge,
  LoaderCircle,
  LogIn,
  Menu,
  ReceiptIndianRupee,
  Save,
  Settings,
  ShieldAlert,
  Store,
  Swords,
  Target,
  TrendingUp,
  WalletCards,
  X,
} from 'lucide-react'
import {
  SESSION_EXPIRED_EVENT,
  api,
  clearStoredSession,
  del,
  getStoredUser,
  openExecutiveReport,
  post,
  put,
  sanitizeBusinessPayload,
} from './api'
import { AuthModal } from './components/AuthModal'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ThemePicker } from './components/ThemePicker'
import { applyTheme, loadTheme, type ThemeId } from './theme'
import { LoadingPanel, Logo } from './components/UiPrimitives'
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
  UserProfile,
} from './types'
import './firstrupee.css'

const CHUNK_RELOAD_KEY = 'ventureville-chunk-reload'

function reloadOnStaleChunk<M>(load: () => Promise<M>): () => Promise<M> {
  return () =>
    load()
      .then((mod) => {
        sessionStorage.removeItem(CHUNK_RELOAD_KEY)
        return mod
      })
      .catch((err: unknown) => {
        // A rebuild replaces hashed chunk files; reload once to pick up the new index.html.
        if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
          window.location.reload()
          return new Promise<M>(() => {})
        }
        throw err
      })
}

const LandingView = lazy(
  reloadOnStaleChunk(() => import('./views/LandingView').then((m) => ({ default: m.LandingView }))),
)
const OverviewView = lazy(
  reloadOnStaleChunk(() =>
    import('./views/OverviewView').then((m) => ({ default: m.OverviewView })),
  ),
)
const LaunchpadView = lazy(
  reloadOnStaleChunk(() =>
    import('./views/LaunchpadView').then((m) => ({ default: m.LaunchpadView })),
  ),
)
const EconomicsView = lazy(
  reloadOnStaleChunk(() =>
    import('./views/EconomicsView').then((m) => ({ default: m.EconomicsView })),
  ),
)
const SandboxView = lazy(
  reloadOnStaleChunk(() => import('./views/SandboxView').then((m) => ({ default: m.SandboxView }))),
)
const FounderTycoonGame = lazy(
  reloadOnStaleChunk(() =>
    import('./game/FounderTycoonGame').then((m) => ({
      default: m.FounderTycoonGame,
    })),
  ),
)
const SimulationStudioView = lazy(
  reloadOnStaleChunk(() =>
    import('./views/SimulationStudioView').then((m) => ({
      default: m.SimulationStudioView,
    })),
  ),
)
const MultiplayerArenaView = lazy(
  reloadOnStaleChunk(() =>
    import('./views/MultiplayerArenaView').then((m) => ({
      default: m.MultiplayerArenaView,
    })),
  ),
)
const RiskView = lazy(
  reloadOnStaleChunk(() => import('./views/RiskView').then((m) => ({ default: m.RiskView }))),
)
const CashFlowView = lazy(
  reloadOnStaleChunk(() =>
    import('./views/CashFlowView').then((m) => ({ default: m.CashFlowView })),
  ),
)
const ReadinessView = lazy(
  reloadOnStaleChunk(() =>
    import('./views/ReadinessView').then((m) => ({ default: m.ReadinessView })),
  ),
)
const RoadmapView = lazy(
  reloadOnStaleChunk(() => import('./views/RoadmapView').then((m) => ({ default: m.RoadmapView }))),
)
const TrackerView = lazy(
  reloadOnStaleChunk(() => import('./views/TrackerView').then((m) => ({ default: m.TrackerView }))),
)
const MentorView = lazy(
  reloadOnStaleChunk(() => import('./views/MentorView').then((m) => ({ default: m.MentorView }))),
)
const ReportsView = lazy(
  reloadOnStaleChunk(() =>
    import('./views/ReportsIncubatorView').then((m) => ({
      default: m.ReportsView,
    })),
  ),
)
const IncubatorView = lazy(
  reloadOnStaleChunk(() =>
    import('./views/ReportsIncubatorView').then((m) => ({
      default: m.IncubatorView,
    })),
  ),
)
const DataCheckView = lazy(
  reloadOnStaleChunk(() =>
    import('./views/DataCheckView').then((m) => ({ default: m.DataCheckView })),
  ),
)
const SettingsView = lazy(
  reloadOnStaleChunk(() =>
    import('./views/ReportsIncubatorView').then((m) => ({
      default: m.SettingsView,
    })),
  ),
)

interface DemoBootstrap {
  venture_id: number | null
  business: Business
  unit_economics: UnitEconomics
  break_even: BreakEven
  sensitivity: Sensitivity
}

type Screen = 'game' | 'landing' | 'workspace'

export default function App() {
  const [screen, setScreen] = useState<Screen>('game')
  const entered = screen === 'workspace'
  const setEntered = (value: boolean) => setScreen(value ? 'workspace' : 'landing')
  const [theme, setTheme] = useState<ThemeId>(() => loadTheme())
  const [mobileOpen, setMobileOpen] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [user, setUser] = useState<UserProfile | null>(() => getStoredUser())
  const [tab, setTab] = useState<NavTab>('overview')

  const [ventures, setVentures] = useState<Array<Business & { id: number }>>([])
  const [ventureId, setVentureId] = useState<number | null>(null)
  const [baselineBusiness, setBaselineBusiness] = useState<Business | null>(null)
  const [business, setBusiness] = useState<Business | null>(null)
  const [unit, setUnit] = useState<UnitEconomics | null>(null)
  const [breakEven, setBreakEven] = useState<BreakEven | null>(null)
  const [sensitivity, setSensitivity] = useState<Sensitivity | null>(null)
  const [monte, setMonte] = useState<MonteCarlo | null>(null)
  const [cash, setCash] = useState<CashFlow | null>(null)
  const [readiness, setReadiness] = useState<Readiness | null>(null)
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null)
  const [ledger, setLedger] = useState<TransactionLedgerResponse | null>(null)

  const [loading, setLoading] = useState(true)
  const [savingModel, setSavingModel] = useState(false)
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(''), 3500)
  }, [])

  const runFullSuiteForBusiness = useCallback(async (biz: Business, vId: number | null) => {
    const payload = sanitizeBusinessPayload(biz)
    const [u, b, s] = await Promise.all([
      post<UnitEconomics>('/financials/unit-economics', payload),
      post<BreakEven>('/financials/break-even', payload),
      post<Sensitivity>('/financials/sensitivity', payload),
    ])
    setUnit(u)
    setBreakEven(b)
    setSensitivity(s)

    const monthlyCashExpenses =
      u.cash_variable_cost_per_unit * payload.monthly_sales + u.monthly_cash_fixed_costs

    const [m, c, r, road, txs] = await Promise.all([
      post<MonteCarlo>('/financials/monte-carlo', {
        business: payload,
        venture_id: vId,
        iterations: 5000,
        seed: 1602,
        variables: {},
      }),
      post<CashFlow>('/financials/cash-flow', {
        available_cash: payload.available_cash,
        startup_investment: u.startup_investment,
        monthly_revenue: u.monthly_revenue,
        monthly_cash_expenses: monthlyCashExpenses,
        months: 12,
      }),
      vId
        ? api<{ result: Readiness }>(`/ventures/${vId}/readiness`).then((x) => x.result)
        : post<Readiness>('/readiness', {
            business: payload,
            target_audience_identified: true,
            hidden_costs_reviewed: true,
            recurring_expenses_calculated: true,
            sales_channel_identified: true,
            sensitivity_completed: true,
            runway_reviewed: true,
          }),
      vId ? api<Roadmap>(`/ventures/${vId}/roadmap`) : post<Roadmap>('/roadmap', payload),
      vId ? api<TransactionLedgerResponse>(`/ventures/${vId}/transactions`) : Promise.resolve(null),
    ])

    setMonte(m)
    setCash(c)
    setReadiness(r)
    setRoadmap(road)
    if (txs) setLedger(txs)
  }, [])

  const loadWorkspaceVentures = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const list = await api<Array<Business & { id: number }>>('/ventures')
      setVentures(list)
      if (list.length > 0) {
        const active = list[0]
        setVentureId(active.id)
        setBusiness(active)
        setBaselineBusiness(active)
        await runFullSuiteForBusiness(active, active.id)
        return
      }
      const demo = await api<DemoBootstrap>('/demo')
      setVentureId(demo.venture_id)
      setBusiness(demo.business)
      setBaselineBusiness(demo.business)
      setUnit(demo.unit_economics)
      setBreakEven(demo.break_even)
      setSensitivity(demo.sensitivity)
      await runFullSuiteForBusiness(demo.business, demo.venture_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to the VentureVille server')
    } finally {
      setLoading(false)
    }
  }, [runFullSuiteForBusiness])

  useEffect(() => {
    let active = true
    ;(async () => {
      if (active) {
        await loadWorkspaceVentures()
      }
    })()
    return () => {
      active = false
    }
  }, [loadWorkspaceVentures])

  useEffect(() => {
    const onExpired = () => {
      setUser(null)
      showToast('Your session expired — please sign in again. Showing your guest workspace.')
      void loadWorkspaceVentures()
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [loadWorkspaceVentures, showToast])

  const handleOpenReport = async () => {
    if (!business) return
    try {
      await openExecutiveReport(business)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate executive report.')
    }
  }

  const recalculateInteractive = useCallback(async (next: Business) => {
    setBusiness(next)
    const payload = sanitizeBusinessPayload(next)
    try {
      const [u, b, s] = await Promise.all([
        post<UnitEconomics>('/financials/unit-economics', payload),
        post<BreakEven>('/financials/break-even', payload),
        post<Sensitivity>('/financials/sensitivity', payload),
      ])
      setUnit(u)
      setBreakEven(b)
      setSensitivity(s)
      const c = await post<CashFlow>('/financials/cash-flow', {
        available_cash: payload.available_cash,
        startup_investment: u.startup_investment,
        monthly_revenue: u.monthly_revenue,
        monthly_cash_expenses:
          u.cash_variable_cost_per_unit * payload.monthly_sales + u.monthly_cash_fixed_costs,
        months: 12,
      })
      setCash(c)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calculation error')
    }
  }, [])

  const handlePersistCurrentModel = async () => {
    if (!business || !ventureId) return
    setSavingModel(true)
    try {
      const saved = await put<Business & { id: number }>(
        `/ventures/${ventureId}`,
        sanitizeBusinessPayload(business),
      )
      setBaselineBusiness(saved)
      setVentures((prev) => prev.map((v) => (v.id === saved.id ? saved : v)))
      showToast('Model assumptions saved to workspace.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save venture')
    } finally {
      setSavingModel(false)
    }
  }

  const handleCreateVenture = async (draft: Business) => {
    try {
      const created = await post<Business & { id: number }>(
        '/ventures',
        sanitizeBusinessPayload(draft),
      )
      setVentures((prev) => [created, ...prev])
      setVentureId(created.id)
      setBusiness(created)
      setBaselineBusiness(created)
      await runFullSuiteForBusiness(created, created.id)
      setTab('overview')
      showToast(`Created and loaded '${created.name}'.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create venture')
    }
  }

  const handleSelectVenture = async (selected: Business & { id: number }) => {
    setVentureId(selected.id)
    setBusiness(selected)
    setBaselineBusiness(selected)
    await runFullSuiteForBusiness(selected, selected.id)
    showToast(`Switched active venture to '${selected.name}'.`)
  }

  const handleDeleteVenture = async (id: number) => {
    try {
      await del(`/ventures/${id}`)
      await loadWorkspaceVentures()
      showToast('Venture deleted.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete venture')
    }
  }

  const handleAuthSuccess = async (loggedUser: UserProfile) => {
    setUser(loggedUser)
    setAuthModalOpen(false)
    if (screen !== 'game') setEntered(true)
    if (loggedUser.role === 'incubator') {
      setTab('incubator')
    }
    await loadWorkspaceVentures()
    showToast(`Welcome, ${loggedUser.full_name}!`)
  }

  const handleLogout = async () => {
    clearStoredSession()
    setUser(null)
    await loadWorkspaceVentures()
    showToast('Signed out — switched back to Demo Workspace.')
  }

  const navGroups: Array<{
    heading: string
    items: Array<[NavTab, string, typeof BarChart3]>
  }> = [
    {
      heading: 'Plan & Model',
      items: [
        ['overview', 'Dashboard', BarChart3],
        ['launchpad', 'Idea & Templates', Compass],
        ['economics', 'Unit Economics', CircleDollarSign],
      ],
    },
    {
      heading: 'Simulate & Stress-Test',
      items: [
        ['tycoon', 'Play the campus game', Store],
        ['sim_studio', 'Live Sim Studio', Gamepad2],
        ['simulator', 'What-If & Sandbox', TrendingUp],
        ['risk', 'Risk & Monte Carlo', ShieldAlert],
        ['cash', 'Cash & Runway', WalletCards],
      ],
    },
    {
      heading: 'Execute & Validate',
      items: [
        ['readiness', 'Readiness Score', Gauge],
        ['roadmap', 'First-Sale Roadmap', Target],
        ['tracker', 'Actuals Tracker', ReceiptIndianRupee],
        ['mentor', 'AI Mentor & Roleplay', Bot],
      ],
    },
    {
      heading: 'Ecosystem & Export',
      items: [
        ['arena', 'Multiplayer Arena', Swords],
        ['reports', 'Reports & CSV', FileText],
        ['incubator', 'Incubator Cohort', Building2],
        ['data', 'Data check', Database],
        ['settings', 'Settings', Settings],
      ],
    },
  ]

  const goTab = (next: NavTab) => {
    if (next === 'tycoon') {
      setScreen('game')
      return
    }
    setTab(next)
    setScreen('workspace')
  }

  const authModal = authModalOpen && (
    <AuthModal onClose={() => setAuthModalOpen(false)} onSuccess={handleAuthSuccess} />
  )

  if (screen === 'game') {
    return (
      <>
        <Suspense
          fallback={
            <div className="loading-screen" role="status">
              Loading campus…
            </div>
          }
        >
          <FounderTycoonGame
            sections={navGroups.map((g) => ({
              heading: g.heading,
              items: g.items
                .filter(([id]) => id !== 'tycoon')
                .map(([id, label]) => [id, label] as [NavTab, string]),
            }))}
            onOpenSection={goTab}
            onHome={() => setScreen('landing')}
            onSignIn={() => setAuthModalOpen(true)}
            user={user}
            theme={theme}
            onThemeChange={setTheme}
          />
        </Suspense>
        {authModal}
      </>
    )
  }

  if (!entered) {
    return (
      <>
        <Suspense
          fallback={
            <div className="loading-screen" role="status">
              <LoaderCircle className="spin" aria-hidden="true" /> Loading…
            </div>
          }
        >
          <LandingView
            onPlayGame={() => setScreen('game')}
            theme={theme}
            onThemeChange={setTheme}
            loading={loading}
            user={user}
            onEnterDemo={() => {
              setTab('overview')
              setEntered(true)
            }}
            onStartIdea={() => {
              setTab('launchpad')
              setEntered(true)
            }}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        </Suspense>
        {authModalOpen && (
          <AuthModal onClose={() => setAuthModalOpen(false)} onSuccess={handleAuthSuccess} />
        )}
      </>
    )
  }

  if (!business || !unit || !breakEven || !baselineBusiness) {
    if (!loading && error) {
      return (
        <div className="loading-screen offline-screen" role="alert">
          <Logo />
          <h2>We couldn’t load your workspace</h2>
          <p>{error}</p>
          <div className="crash-actions">
            <button
              type="button"
              className="button primary"
              onClick={() => void loadWorkspaceVentures()}
            >
              Retry connection
            </button>
            <button type="button" className="button ghost" onClick={() => setEntered(false)}>
              Back to home
            </button>
          </div>
        </div>
      )
    }
    return (
      <div className="loading-screen" role="status">
        <LoaderCircle className="spin" aria-hidden="true" /> Loading your workspace…
      </div>
    )
  }

  const allNavItems = navGroups.flatMap((g) => g.items)
  const currentTitle = allNavItems.find((n) => n[0] === tab)?.[1] || 'Workspace'
  const ventureKey = `${ventureId ?? 'demo'}-${business.name}`

  return (
    <div className="app-shell">
      <aside className={mobileOpen ? 'sidebar open' : 'sidebar'}>
        <div className="brand">
          <button
            type="button"
            className="logo-home-btn"
            onClick={() => setEntered(false)}
            title="Back to Landing Page"
          >
            <Logo />
          </button>
          <button
            className="icon-button mobile-only"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X />
          </button>
        </div>

        <div className="venture-chip">
          <span>{user ? `${user.full_name.split(' ')[0]}’s Venture` : 'Active Demo Venture'}</span>
          {ventures.length > 1 ? (
            <select
              className="venture-switcher"
              value={ventureId ?? ''}
              onChange={(e) => {
                const chosen = ventures.find((v) => v.id === Number(e.target.value))
                if (chosen) handleSelectVenture(chosen)
              }}
              aria-label="Switch active venture"
            >
              {ventures.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          ) : (
            <strong>{business.name}</strong>
          )}
          <small>
            {business.stage || 'Controlled Pilot'} · {user ? user.role : 'Registration-free demo'}
          </small>
        </div>

        <nav aria-label="Workspace navigation">
          {navGroups.map((group) => (
            <div className="nav-group" key={group.heading}>
              <span className="nav-group-label">{group.heading}</span>
              {group.items.map(([id, label, IconComponent]) => (
                <button
                  type="button"
                  className={tab === id ? 'active' : ''}
                  key={id}
                  onClick={() => {
                    goTab(id)
                    setMobileOpen(false)
                  }}
                >
                  <IconComponent />
                  {label}
                  {tab === id && <ChevronRight className="chevron" />}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <ThemePicker theme={theme} onChange={setTheme} />
          <button
            type="button"
            onClick={() => (user ? setTab('settings') : setAuthModalOpen(true))}
          >
            <LogIn />
            {user ? user.email : 'Sign In / Save Account'}
          </button>
          <p>Datanyx ’26 · PS 1602 · v2.1</p>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button
            className="icon-button mobile-only"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu />
          </button>
          <div>
            <span className="eyebrow">
              {user ? `${user.role.toUpperCase()} WORKSPACE` : 'DEMO WORKSPACE'}
            </span>
            <h2>{currentTitle}</h2>
          </div>

          <div className="top-actions">
            <button
              type="button"
              className="button primary"
              onClick={() => setScreen('game')}
              aria-label="Back to game"
            >
              <Gamepad2 /> <span className="ta-label-long">Back to game</span>
              <span className="ta-label-short">Game</span>
            </button>
            {ventureId && (
              <button
                type="button"
                className="button ghost"
                onClick={handlePersistCurrentModel}
                disabled={savingModel}
                aria-label={savingModel ? 'Saving' : 'Save changes'}
              >
                <Save /> <span className="ta-label">{savingModel ? 'Saving…' : 'Save Changes'}</span>
              </button>
            )}
            <button
              type="button"
              className="button ghost"
              onClick={() => void handleOpenReport()}
              aria-label="PDF dossier"
            >
              <Download /> <span className="ta-label">PDF Dossier</span>
            </button>
            <span className="live-dot">Deterministic Live</span>
          </div>
        </header>

        {toast && <div className="toast-banner">{toast}</div>}
        {error && (
          <div className="error-banner">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')}>
              ×
            </button>
          </div>
        )}

        <ErrorBoundary resetKey={`${tab}-${ventureKey}`}>
          <motion.div
            key={tab}
            className="page"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.3, 1] }}
          >
            <Suspense fallback={<LoadingPanel label="Loading…" />}>
              {tab === 'overview' && (
                <OverviewView
                  business={business}
                  unit={unit}
                  be={breakEven}
                  monte={monte}
                  cash={cash}
                  readiness={readiness}
                  roadmap={roadmap}
                  sensitivity={sensitivity}
                  ledger={ledger}
                  setTab={goTab}
                />
              )}
              {tab === 'launchpad' && <LaunchpadView onCreateVenture={handleCreateVenture} />}
              {tab === 'economics' && (
                <EconomicsView
                  business={business}
                  unit={unit}
                  be={breakEven}
                  onUpdateBusiness={recalculateInteractive}
                />
              )}
              {tab === 'sim_studio' && (
                <SimulationStudioView ventureId={ventureId} business={business} />
              )}
              {tab === 'simulator' && (
                <SandboxView
                  ventureId={ventureId}
                  baselineBusiness={baselineBusiness}
                  business={business}
                  unit={unit}
                  be={breakEven}
                  onUpdateBusiness={recalculateInteractive}
                />
              )}
              {tab === 'risk' && (
                <RiskView
                  key={`${ventureKey}-${business.selling_price}-${business.monthly_sales}-${unit.economic_variable_cost_per_unit}`}
                  ventureId={ventureId}
                  business={business}
                  unit={unit}
                  sensitivity={sensitivity}
                  monte={monte}
                  onMonteUpdate={setMonte}
                />
              )}
              {tab === 'cash' && (
                <CashFlowView
                  key={`${ventureKey}-${business.available_cash}-${unit.startup_investment}`}
                  business={business}
                  unit={unit}
                  initialCashFlow={cash}
                />
              )}
              {tab === 'readiness' && (
                <ReadinessView
                  ventureId={ventureId}
                  business={business}
                  readiness={readiness}
                  onReadinessUpdate={setReadiness}
                />
              )}
              {tab === 'roadmap' && (
                <RoadmapView ventureId={ventureId} roadmap={roadmap} onRoadmapUpdate={setRoadmap} />
              )}
              {tab === 'tracker' && (
                <TrackerView
                  ventureId={ventureId}
                  business={business}
                  ledger={ledger}
                  onLedgerUpdate={setLedger}
                />
              )}
              {tab === 'mentor' && (
                <MentorView ventureId={ventureId} business={business} unit={unit} />
              )}
              {tab === 'arena' && <MultiplayerArenaView business={business} />}
              {tab === 'reports' && <ReportsView ventureId={ventureId} business={business} />}
              {tab === 'incubator' && <IncubatorView />}
              {tab === 'data' && <DataCheckView />}
              {tab === 'settings' && (
                <SettingsView
                  key={ventureKey}
                  ventureId={ventureId}
                  business={business}
                  ventures={ventures}
                  user={user}
                  onSelectVenture={handleSelectVenture}
                  onSaveBusiness={recalculateInteractive}
                  onDeleteVenture={handleDeleteVenture}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onLogout={handleLogout}
                  theme={theme}
                  onThemeChange={setTheme}
                />
              )}
            </Suspense>
          </motion.div>
        </ErrorBoundary>
      </main>

      {authModalOpen && (
        <AuthModal onClose={() => setAuthModalOpen(false)} onSuccess={handleAuthSuccess} />
      )}
    </div>
  )
}
