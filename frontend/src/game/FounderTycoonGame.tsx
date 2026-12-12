import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  BookMarked,
  BookOpen,
  Box,
  Check,
  Flag,
  HelpCircle,
  Lock,
  Map as MapIcon,
  Menu,
  Navigation,
  ReceiptText,
  Star,
  Wallet,
  X,
} from 'lucide-react'
import { api, post } from '../api'
import { inr } from '../format'
import { ThemeGrid } from '../components/ThemePicker'
import type { ThemeId } from '../theme'
import type {
  NavTab,
  TycoonArchetypeCard,
  TycoonArchetypeId,
  TycoonAssessment,
  TycoonDecision,
  TycoonGame,
  TycoonGameSummary,
  TycoonItem,
  TycoonPlaceId,
  TycoonWeekReport,
  UserProfile,
} from '../types'
import {
  Ledger,
  Milestones,
  ReportCard,
  ShopPanel,
  SpendCheck,
  StallPanel,
  TycoonStart,
  WeekReport,
  type StallSettings,
} from '../views/TycoonView'
import type { CanvasApi, GameTarget } from './sim'
import { GameView, type MapMode } from './GameView'
import { DecisionCard, PlaceDock, SideRail, StrategyBook } from './GameHud'
import { BRAND, BRAND_LINE, STAT_HELP, currentObjective, lockHint, lockedPlaces, tourSteps, type TourStep } from './guide'

export interface MenuSection {
  heading: string
  items: Array<[NavTab, string]>
}

type GameWindow =
  | { kind: 'place'; id: TycoonPlaceId }
  | { kind: 'stall' }
  | { kind: 'ledger' }
  | { kind: 'goals' }
  | { kind: 'report' }
  | { kind: 'menu' }
  | { kind: 'book' }
  | { kind: 'plan' }

interface WeekAnim {
  report: TycoonWeekReport
  day: number
}

const TOUR_KEY = 'ventureville-tour-done'
const MAP_KEY = 'ventureville-map'

function tourDone(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === '1'
  } catch {
    return true
  }
}

function savedMapMode(): MapMode {
  try {
    return localStorage.getItem(MAP_KEY) === '2d' ? '2d' : '3d'
  } catch {
    return '3d'
  }
}

function Window({
  title,
  onClose,
  wide,
  children,
  footer,
}: {
  title: string
  onClose?: () => void
  wide?: boolean
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="gm-window-layer" onClick={onClose}>
      <section
        className={wide ? 'gm-window wide' : 'gm-window'}
        role="dialog"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="gm-window-bar">
          <h3>{title}</h3>
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close window">
              <X />
            </button>
          )}
        </header>
        <div className="gm-window-body ty-root">{children}</div>
        {footer && <footer className="gm-window-foot">{footer}</footer>}
      </section>
    </div>
  )
}

function Tour({
  steps,
  index,
  onNext,
  onBack,
  onClose,
}: {
  steps: TourStep[]
  index: number
  onNext: () => void
  onBack: () => void
  onClose: () => void
}) {
  const step = steps[index]
  useEffect(() => {
    if (!step.spot) return
    const el = document.querySelector(`[data-tour="${step.spot}"]`)
    el?.classList.add('gm-tour-focus')
    return () => el?.classList.remove('gm-tour-focus')
  }, [step.spot])
  const lastStep = index === steps.length - 1
  return (
    <div className="gm-tour-layer">
      <section className="gm-tour" role="dialog" aria-label="How to play">
        <span className="gm-tour-count">
          {index + 1} / {steps.length}
        </span>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <div className="gm-tour-dots" aria-hidden="true">
          {steps.map((s, i) => (
            <i key={s.title} className={i === index ? 'on' : i < index ? 'seen' : ''} />
          ))}
        </div>
        <footer>
          <button type="button" className="gm-tour-skip" onClick={onClose}>
            Skip tutorial
          </button>
          {index > 0 && (
            <button type="button" className="button ghost" onClick={onBack}>
              Back
            </button>
          )}
          <button type="button" className="button primary" onClick={lastStep ? onClose : onNext}>
            {lastStep ? 'Start playing' : 'Next'}
          </button>
        </footer>
      </section>
    </div>
  )
}

export function FounderTycoonGame({
  sections,
  onOpenSection,
  onHome,
  onSignIn,
  user,
  theme,
  onThemeChange,
}: {
  sections: MenuSection[]
  onOpenSection: (tab: NavTab) => void
  onHome: () => void
  onSignIn: () => void
  user: UserProfile | null
  theme: ThemeId
  onThemeChange: (id: ThemeId) => void
}) {
  const [archetypes, setArchetypes] = useState<TycoonArchetypeCard[]>([])
  const [startingCash, setStartingCash] = useState(25000)
  const [totalWeeks, setTotalWeeks] = useState(12)
  const [saved, setSaved] = useState<TycoonGameSummary[]>([])
  const [game, setGame] = useState<TycoonGame | null>(null)
  const [win, setWin] = useState<GameWindow | null>(null)
  const [check, setCheck] = useState<TycoonAssessment | null>(null)
  const [near, setNear] = useState<GameTarget | null>(null)
  const [anim, setAnim] = useState<WeekAnim | null>(null)
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState('')
  const [error, setError] = useState('')
  const [statHelp, setStatHelp] = useState<string | null>(null)
  const [tour, setTour] = useState<number | null>(null)
  const [decision, setDecision] = useState<TycoonDecision | null>(null)
  const [mapMode, setMapMode] = useState<MapMode>(savedMapMode)
  const canvasApi = useRef<CanvasApi | null>(null)
  const flashTimer = useRef<number | undefined>(undefined)
  const lockedBefore = useRef<Set<TycoonPlaceId>>(new Set())

  const touch = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none)').matches, [])
  const locked = useMemo(() => lockedPlaces(game), [game])
  const objective = useMemo(() => (game ? currentObjective(game) : null), [game])
  const steps = useMemo(() => tourSteps(touch, inr(startingCash), totalWeeks), [touch, startingCash, totalWeeks])

  useEffect(() => {
    let activeFlag = true
    Promise.all([
      api<{ items: TycoonArchetypeCard[]; starting_cash: number; total_weeks: number }>('/tycoon/archetypes'),
      api<TycoonGameSummary[]>('/tycoon/games'),
    ])
      .then(([arch, games]) => {
        if (!activeFlag) return
        setArchetypes(arch.items)
        setStartingCash(arch.starting_cash)
        setTotalWeeks(arch.total_weeks)
        setSaved(games)
      })
      .catch((err) => {
        if (activeFlag) setError(err instanceof Error ? err.message : 'Could not reach the game server.')
      })
    return () => {
      activeFlag = false
      window.clearTimeout(flashTimer.current)
    }
  }, [])

  const showFlash = (msg: string, ms = 3200) => {
    setFlash(msg)
    window.clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setFlash(''), ms)
  }

  const placeName = useCallback(
    (id: TycoonPlaceId) => game?.places.find((p) => p.id === id)?.name ?? id,
    [game],
  )

  /** Sets the game and announces any buildings that just unlocked. */
  const applyGame = (next: TycoonGame, announce = true) => {
    const after = lockedPlaces(next)
    const opened = [...lockedBefore.current].filter((id) => !after.has(id))
    lockedBefore.current = after
    setGame(next)
    if (announce && opened.length) {
      const names = opened.map((id) => next.places.find((p) => p.id === id)?.name ?? id)
      showFlash(`New on the map: ${names.join(', ')}`, 4200)
    }
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.'
      // Serverless cold starts used to wipe /tmp SQLite; a missing game means start again.
      if (/game not found/i.test(msg)) {
        setGame(null)
        setWin(null)
        setCheck(null)
        setAnim(null)
        setDecision(null)
        try {
          setSaved(await api<TycoonGameSummary[]>('/tycoon/games'))
        } catch {
          setSaved([])
        }
        setError('That save is gone (server restarted). Start a new semester from the title screen.')
      } else {
        setError(msg)
      }
    } finally {
      setBusy(false)
    }
  }

  const base = game ? `/tycoon/games/${game.id}` : ''

  const startGame = (archetype: TycoonArchetypeId, name: string) =>
    run(async () => {
      const g = await post<TycoonGame>('/tycoon/games', { archetype, startup_name: name })
      applyGame(g, false)
      setWin(null)
      if (!tourDone()) setTour(0)
    })

  const resumeGame = (id: number) =>
    run(async () => {
      const g = await api<TycoonGame>(`/tycoon/games/${id}`)
      applyGame(g, false)
      setWin(g.final_report ? { kind: 'report' } : null)
    })

  const toTitle = () =>
    run(async () => {
      setGame(null)
      setWin(null)
      setSaved(await api<TycoonGameSummary[]>('/tycoon/games'))
    })

  const openCheck = (item: TycoonItem) =>
    run(async () => {
      setCheck(await post<TycoonAssessment>(`${base}/assess`, { item_id: item.id }))
    })

  const confirmBuy = () =>
    run(async () => {
      if (!check) return
      const next = await post<TycoonGame>(`${base}/buy`, { item_id: check.item.id })
      const amt = check.item.price
      showFlash(
        amt < 0
          ? `${inr(-amt)} added to your wallet.`
          : amt > 0
            ? `Paid ${inr(amt)} for ${check.item.name}`
            : `${check.item.name}: done.`,
      )
      setCheck(null)
      applyGame(next)
      setDecision(next.decision ?? null)
    })

  const walkAway = () =>
    run(async () => {
      if (!check) return
      const next = await post<TycoonGame>(`${base}/skip`, { item_id: check.item.id })
      showFlash(check.verdict === 'sound' ? 'Kept your money.' : `Walked away. ${inr(Math.max(0, check.item.price))} saved.`)
      setCheck(null)
      applyGame(next)
      setDecision(next.decision ?? null)
    })

  const saveSettings = (price: number, par: number) =>
    run(async () => {
      applyGame(await post<TycoonGame>(`${base}/settings`, { price, par_level: par }))
      showFlash('Price and restock saved.')
    })

  const startWeek = (settings?: StallSettings) =>
    run(async () => {
      if (settings) await post<TycoonGame>(`${base}/settings`, { price: settings.price, par_level: settings.par })
      const next = await post<TycoonGame>(`${base}/advance`, {})
      const report = next.latest_report
      setWin(null)
      const done = () => {
        setAnim(null)
        applyGame(next)
        setWin({ kind: 'report' })
      }
      if (!report || !canvasApi.current) {
        done()
        return
      }
      setAnim({ report, day: 0 })
      canvasApi.current.runWeek(report, {
        onDay: (day) => setAnim({ report, day }),
        onDone: done,
      })
    })

  const onInteract = useCallback((target: GameTarget) => {
    setWin(target === 'stall' ? { kind: 'stall' } : { kind: 'place', id: target })
  }, [])

  const onLocked = useCallback(
    (id: TycoonPlaceId) => {
      setFlash(`${placeName(id)} is closed for now. ${lockHint(id)}.`)
      window.clearTimeout(flashTimer.current)
      flashTimer.current = window.setTimeout(() => setFlash(''), 3200)
    },
    [placeName],
  )

  const walkTo = (target: GameTarget) => {
    setWin(null)
    canvasApi.current?.walkTo(target)
  }

  const closeTour = () => {
    try {
      localStorage.setItem(TOUR_KEY, '1')
    } catch {
      /* private mode: the tour will just show again next time */
    }
    setTour(null)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || check || anim) return
      if (decision) {
        setDecision(null)
        return
      }
      if (tour !== null) {
        setTour(null)
        return
      }
      setWin((w) => (w ? null : { kind: 'menu' }))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [check, anim, tour, decision])

  const changeMapMode = (mode: MapMode) => {
    try {
      localStorage.setItem(MAP_KEY, mode)
    } catch {
      /* private mode: the choice lasts for this visit */
    }
    setMapMode(mode)
  }

  const paused =
    !game || win !== null || check !== null || busy || anim !== null || tour !== null || decision !== null
  const st = game?.state
  const nearLocked = near !== null && near !== 'stall' && locked.has(near)
  const nearLabel = near ? (near === 'stall' ? (st?.spot ? 'your stall' : 'the empty plot') : placeName(near)) : ''

  const stats = game && st
    ? [
        { id: 'wallet', label: 'Wallet', value: inr(st.cash), warn: st.cash < game.weekly_bills, icon: Wallet },
        { id: 'bills', label: 'Bills / week', value: inr(game.weekly_bills), warn: false, icon: ReceiptText },
        { id: 'stock', label: 'Stock', value: `${st.stock} ${game.archetype.units}`, warn: !!st.equipment && st.stock === 0 && st.par_level === 0, icon: Box },
        { id: 'worth', label: 'Net worth', value: inr(game.net_worth), warn: false, icon: Flag },
        { id: 'rep', label: 'Reputation', value: `${Math.round(st.reputation)}/100`, warn: false, icon: Star },
      ]
    : []
  const weeksDone = game ? game.reports.length : 0
  const lastDecision = game?.reports.length ? game.reports[game.reports.length - 1].decision : undefined

  const planCards = () =>
    game &&
    st && (
      <>
        <section className="gm-card" aria-label="Checklist">
          <h4>Setup checklist</h4>
          <ul className="gm-quests">
            {game.checklist.map((c) => {
              const target: GameTarget = c.place ?? 'stall'
              const isLocked = target !== 'stall' && locked.has(target)
              return (
                <li key={c.id} className={c.done ? 'done' : ''}>
                  <button
                    type="button"
                    onClick={() => walkTo(target)}
                    disabled={c.done || st.status !== 'active' || !!anim}
                    title={c.place ? `Walk to ${placeName(c.place)}` : 'Walk to your stall'}
                  >
                    <span className="gm-box">{c.done && <Check />}</span>
                    <span>{c.label}</span>
                    {isLocked && !c.done && <Lock className="gm-lock" />}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        {game.notebook.length > 0 && (
          <section className="gm-card gm-tip">
            <h4>
              <BookOpen /> Tips for your next move
            </h4>
            <ul>
              {game.notebook.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </section>
        )}

        {st.status === 'active' && (
          <section className="gm-card">
            <h4>Coming up</h4>
            <ul className="gm-weeks">
              {game.upcoming.map((u) => (
                <li key={u.week} className={u.outlook}>
                  <b>Wk {u.week}</b>
                  <span>{u.label}</span>
                  <em>{u.outlook === 'busy' ? 'More buyers' : u.outlook === 'slow' ? 'Fewer buyers' : ''}</em>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="gm-card gm-help">
          <h4>Controls</h4>
          <p>{touch ? 'Tap the map to walk, tap a building to go in' : 'Click the map to walk, click a building to go in'}</p>
          {!touch && (
            <>
              <p>
                <kbd>W</kbd>
                <kbd>A</kbd>
                <kbd>S</kbd>
                <kbd>D</kbd> or arrow keys also walk
              </p>
              <p>
                <kbd>E</kbd> go in &nbsp; <kbd>Esc</kbd> menu
              </p>
            </>
          )}
        </section>
      </>
    )

  const rootClass = ['gm-root', game ? '' : 'no-side', touch ? 'touch' : ''].filter(Boolean).join(' ')

  return (
    <div className={rootClass}>
      {!game && (
        <header className="gm-hud">
          <div className="gm-hud-name gm-brand">
            <strong>{BRAND}</strong>
            <span>{BRAND_LINE}</span>
          </div>
        </header>
      )}
      {game && st && (
        <header className="gm-hud">
          <div className="gm-hud-name">
            <strong>{st.startup_name}</strong>
            <span>
              {st.status === 'active' ? `Week ${st.week} of ${game.total_weeks}` : 'Semester over'}
              {st.status === 'active' && ` · ${game.week_label}`}
            </span>
          </div>
          <div className="gm-hud-stats" data-tour="stats">
            {stats.map((s) => (
              <button
                type="button"
                key={s.id}
                className={[s.warn ? 'warn' : '', statHelp === s.id ? 'on' : ''].filter(Boolean).join(' ')}
                onClick={() => setStatHelp((cur) => (cur === s.id ? null : s.id))}
                title={STAT_HELP[s.id]}
              >
                <s.icon className={`gm-stat-icon ${s.id}`} />
                <span>{s.label}</span>
                <b>{s.value}</b>
              </button>
            ))}
          </div>
          <div
            className="gm-progress"
            role="progressbar"
            aria-label="Semester progress"
            aria-valuemin={0}
            aria-valuemax={game.total_weeks}
            aria-valuenow={weeksDone}
          >
            <i style={{ width: `${(weeksDone / game.total_weeks) * 100}%` }} />
            <span>
              {weeksDone} of {game.total_weeks} weeks played
            </span>
          </div>
          <div className="gm-hud-actions">
            <button type="button" onClick={() => setWin({ kind: 'ledger' })} disabled={!!anim} aria-label="Ledger">
              <ReceiptText /> <span>Ledger</span>
            </button>
            <button type="button" onClick={() => setWin({ kind: 'goals' })} disabled={!!anim} aria-label="Goals">
              <Flag /> <span>Goals</span>
            </button>
            <button type="button" onClick={() => setWin({ kind: 'menu' })} disabled={!!anim} aria-label="Menu">
              <Menu /> <span>Menu</span>
            </button>
          </div>
          {statHelp && (
            <div className="gm-stat-help" role="status">
              <b>{stats.find((s) => s.id === statHelp)?.label}</b>
              <span>{STAT_HELP[statHelp]}</span>
              <button type="button" onClick={() => setStatHelp(null)} aria-label="Close explanation">
                <X />
              </button>
            </div>
          )}
        </header>
      )}

      {game && objective && (
        <section className="gm-goal" data-tour="goal" aria-label="Your goal">
          <div className="gm-goal-steps" aria-label={`Step ${objective.step} of ${objective.steps}`}>
            {Array.from({ length: objective.steps }, (_, i) => (
              <i key={i} className={i < objective.step - 1 ? 'done' : i === objective.step - 1 ? 'now' : ''} />
            ))}
          </div>
          <div className="gm-goal-text">
            <span className="gm-goal-kicker">
              {st?.status === 'active' && game.reports.length === 0
                ? `Step ${objective.step} of ${objective.steps}`
                : st?.status === 'active'
                  ? 'Next'
                  : 'Finished'}
            </span>
            <strong>{objective.title}</strong>
            {objective.why && <p>{objective.why}</p>}
          </div>
          {objective.target ? (
            <button
              type="button"
              className="gm-goal-go"
              onClick={() => objective.target && walkTo(objective.target)}
              disabled={!!anim || busy}
            >
              <Navigation /> Take me there
            </button>
          ) : (
            game.final_report && (
              <button type="button" className="gm-goal-go" onClick={() => setWin({ kind: 'report' })}>
                See report card
              </button>
            )
          )}
        </section>
      )}

      <div className="gm-stage-wrap" data-tour="map">
        <GameView
          mode={mapMode}
          game={game}
          paused={paused}
          apiRef={canvasApi}
          locked={locked}
          objective={objective?.target ?? null}
          onInteract={onInteract}
          onLocked={onLocked}
          onNear={setNear}
        />

        {near && !paused && (
          <button
            type="button"
            className={nearLocked ? 'gm-prompt locked' : 'gm-prompt'}
            onClick={() => (nearLocked ? onLocked(near as TycoonPlaceId) : onInteract(near))}
          >
            {nearLocked ? (
              <>
                <Lock /> {nearLabel} · {lockHint(near as TycoonPlaceId)}
              </>
            ) : (
              <>
                {!touch && <kbd>E</kbd>} {touch ? 'Tap to go into' : 'Go into'} {nearLabel}
              </>
            )}
          </button>
        )}

        {flash && win?.kind !== 'place' && win?.kind !== 'stall' && (
          <div className="gm-flash" role="status" key={flash}>
            {flash}
          </div>
        )}
        {error && (
          <div className="gm-error" role="alert">
            {error}
            <button type="button" onClick={() => setError('')} aria-label="Dismiss">
              <X />
            </button>
          </div>
        )}

        {anim && game && <WeekBanner game={game} anim={anim} onSkip={() => canvasApi.current?.skipWeek()} />}

        {game && !anim && (
          <SideRail
            game={game}
            disabled={busy}
            onOpen={(what) => setWin({ kind: what })}
          />
        )}
      </div>

      {game && st && !anim && (
        <PlaceDock
          game={game}
          locked={locked}
          objective={objective?.target ?? null}
          disabled={busy || st.status !== 'active'}
          onGo={walkTo}
          onLocked={onLocked}
        />
      )}

      {game && st && <aside className="gm-side">{planCards()}</aside>}

      {/* Title screen */}
      {!game && (!win || win.kind !== 'menu') && (
        <Window
          title={`${BRAND} · New semester`}
          wide
          footer={
            <>
              <span className="gm-foot-note">Business planner, sign in and themes are in the menu.</span>
              <button type="button" className="button ghost" onClick={() => setWin({ kind: 'menu' })}>
                <Menu /> Menu
              </button>
            </>
          }
        >
          <TycoonStart
            archetypes={archetypes}
            saved={saved}
            busy={busy}
            startingCash={startingCash}
            totalWeeks={totalWeeks}
            onStart={(a, n) => void startGame(a, n)}
            onResume={(id) => void resumeGame(id)}
          />
        </Window>
      )}

      {/* Windows */}
      {game && win?.kind === 'place' && (
        <Window title={placeName(win.id)} onClose={() => setWin(null)}>
          {flash && <p className="ty-flash">{flash}</p>}
          <ShopPanel
            game={game}
            placeId={win.id}
            working={busy}
            active={game.state.status === 'active'}
            onPick={(item) => void openCheck(item)}
          />
        </Window>
      )}

      {game && win?.kind === 'stall' && (
        <Window title={game.spot_name ? `Your stall · ${game.spot_name}` : 'Empty plot'} onClose={() => setWin(null)}>
          {flash && <p className="ty-flash">{flash}</p>}
          <StallPanel
            key={`${game.state.week}-${game.state.price}-${game.state.par_level}`}
            game={game}
            working={busy}
            active={game.state.status === 'active'}
            onSave={(p, par) => void saveSettings(p, par)}
            onOpen={(s) => void startWeek(s)}
            onGo={(p) => walkTo(p)}
          />
        </Window>
      )}

      {game && win?.kind === 'ledger' && (
        <Window title="Ledger: every rupee in and out" onClose={() => setWin(null)}>
          <Ledger entries={game.ledger} />
        </Window>
      )}

      {game && win?.kind === 'plan' && (
        <Window title="Your plan" onClose={() => setWin(null)}>
          <div className="gm-plan">{planCards()}</div>
        </Window>
      )}

      {win?.kind === 'book' && (
        <Window title="Strategy book" onClose={() => setWin(null)} wide>
          <StrategyBook />
        </Window>
      )}

      {game && win?.kind === 'goals' && (
        <Window title="Goals" onClose={() => setWin(null)}>
          <Milestones game={game} />
        </Window>
      )}

      {game && win?.kind === 'report' && game.reports.length > 0 && (
        <Window
          title={game.final_report ? 'End of semester' : `Week ${game.reports[game.reports.length - 1].week} results`}
          wide
          onClose={() => setWin(null)}
          footer={
            game.final_report ? null : (
              <>
                {objective && <span className="gm-foot-note">Next: {objective.title}</span>}
                <button type="button" className="button primary" onClick={() => setWin(null)}>
                  Back to campus
                </button>
              </>
            )
          }
        >
          {game.final_report && (
            <ReportCard
              final={game.final_report}
              game={game}
              onRestart={() => void startGame(game.archetype.id, game.state.startup_name)}
              onExit={() => void toTitle()}
            />
          )}
          {lastDecision && <DecisionCard decision={lastDecision} inline />}
          <WeekReport
            report={game.reports[game.reports.length - 1]}
            game={game}
            weeks={[]}
            onPickWeek={() => undefined}
          />
        </Window>
      )}

      {win?.kind === 'menu' && (
        <Window title="Menu" onClose={() => setWin(null)} wide>
          <div className="gm-menu">
            <div className="gm-menu-col">
              <h4>Game</h4>
              <button type="button" className="button primary" onClick={() => setWin(null)}>
                {game ? 'Resume' : 'Back to the game'}
              </button>
              {game && (
                <button
                  type="button"
                  className="button ghost"
                  onClick={() => {
                    setWin(null)
                    setTour(0)
                  }}
                >
                  <HelpCircle /> How to play
                </button>
              )}
              {game && (
                <button type="button" className="button ghost" onClick={() => void toTitle()}>
                  Switch business / saved games
                </button>
              )}
              {game && game.reports.length > 0 && (
                <button type="button" className="button ghost" onClick={() => setWin({ kind: 'report' })}>
                  Last week's results
                </button>
              )}
              <button type="button" className="button ghost" onClick={() => setWin({ kind: 'book' })}>
                <BookMarked /> Strategy book
              </button>
              <div className="gm-map-mode" role="radiogroup" aria-label="Map style">
                <MapIcon />
                {(['3d', '2d'] as const).map((m) => (
                  <button
                    type="button"
                    key={m}
                    role="radio"
                    aria-checked={mapMode === m}
                    className={mapMode === m ? 'on' : ''}
                    onClick={() => changeMapMode(m)}
                  >
                    {m === '3d' ? '3D town' : 'Classic 2D'}
                  </button>
                ))}
              </div>
              <p className="gm-menu-note">Your game saves after every move.</p>
              <h4>Account</h4>
              <button type="button" className="button ghost" onClick={onSignIn}>
                {user ? `Signed in as ${user.full_name}` : 'Sign in to keep your progress'}
              </button>
              <button type="button" className="button ghost" onClick={onHome}>
                About {BRAND}
              </button>
            </div>
            <div className="gm-menu-col wide">
              <h4>Plan your real business</h4>
              <div className="gm-menu-sections">
                {sections.map((s) => (
                  <div key={s.heading}>
                    <span>{s.heading}</span>
                    {s.items.map(([id, label]) => (
                      <button type="button" key={id} onClick={() => onOpenSection(id)}>
                        {label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
              <h4>Theme</h4>
              <ThemeGrid theme={theme} onChange={onThemeChange} />
            </div>
          </div>
        </Window>
      )}

      {check && (
        <SpendCheck
          check={check}
          working={busy}
          onBuy={() => void confirmBuy()}
          onWalk={() => void walkAway()}
          onClose={() => setCheck(null)}
        />
      )}

      {decision && !check && (
        <DecisionCard
          decision={decision}
          onClose={() => setDecision(null)}
          onBook={() => {
            setDecision(null)
            setWin({ kind: 'book' })
          }}
        />
      )}

      {tour !== null && game && (
        <Tour
          steps={steps}
          index={tour}
          onNext={() => setTour((t) => (t === null ? null : Math.min(steps.length - 1, t + 1)))}
          onBack={() => setTour((t) => (t === null ? null : Math.max(0, t - 1)))}
          onClose={closeTour}
        />
      )}
    </div>
  )
}

function WeekBanner({ game, anim, onSkip }: { game: TycoonGame; anim: WeekAnim; onSkip: () => void }) {
  const days = anim.report.days
  const today = days[anim.day]
  const soFar = days.slice(0, anim.day)
  const sold = soFar.reduce((s, d) => s + d.sold, 0)
  const revenue = soFar.reduce((s, d) => s + d.revenue, 0)
  return (
    <div className="gm-banner" role="status">
      <div className="gm-banner-day">
        <strong>Week {anim.report.week}</strong>
        <span>{today?.day ?? ''}</span>
      </div>
      <div className="gm-days">
        {days.map((d, i) => (
          <i key={d.day} className={i < anim.day ? 'done' : i === anim.day ? 'now' : ''} title={d.day}>
            {i < anim.day ? <Check /> : d.day.slice(0, 1)}
          </i>
        ))}
      </div>
      <div className="gm-banner-tally">
        <span>
          {sold} {game.archetype.units} sold
        </span>
        <b>{inr(revenue)}</b>
      </div>
      {today?.closed && <span className="gm-banner-note">Closed today</span>}
      <button type="button" onClick={onSkip}>
        Skip
      </button>
    </div>
  )
}
