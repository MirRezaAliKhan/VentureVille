import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Building2,
  Check,
  Coffee,
  FileCheck,
  Landmark,
  Megaphone,
  Store,
  Users,
  Warehouse,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import { api, post } from '../api'
import { inr } from '../format'
import type {
  TycoonArchetypeCard,
  TycoonArchetypeId,
  TycoonAssessment,
  TycoonFinalReport,
  TycoonGame,
  TycoonGameSummary,
  TycoonItem,
  TycoonLedgerEntry,
  TycoonPlaceId,
  TycoonWeekReport,
} from '../types'

const TycoonWeekChart = lazy(() => import('./TycoonWeekChart'))

const PLACE_ICONS: Record<TycoonPlaceId, LucideIcon> = {
  wholesale: Warehouse,
  equipment: Wrench,
  estates: Building2,
  media: Megaphone,
  jobs: Users,
  office: FileCheck,
  bank: Landmark,
  cafe: Coffee,
}

// 3x3 campus grid; null is the player's own stall in the middle.
const MAP_LAYOUT: Array<TycoonPlaceId | null> = [
  'wholesale',
  'estates',
  'equipment',
  'media',
  null,
  'office',
  'jobs',
  'bank',
  'cafe',
]

export type Panel = TycoonPlaceId | 'stall'

function priceTag(item: TycoonItem): string {
  if (item.price < 0) return `+${inr(-item.price)}`
  if (item.price === 0 && item.recurring_weekly > 0) return `${inr(item.recurring_weekly)}/wk`
  if (item.price === 0) return 'Free'
  return inr(item.price)
}

function signed(amount: number): string {
  if (amount === 0) return inr(0)
  return amount > 0 ? `+${inr(amount)}` : `−${inr(-amount)}`
}

export function TycoonView() {
  const [archetypes, setArchetypes] = useState<TycoonArchetypeCard[]>([])
  const [startingCash, setStartingCash] = useState(25000)
  const [totalWeeks, setTotalWeeks] = useState(12)
  const [saved, setSaved] = useState<TycoonGameSummary[]>([])
  const [game, setGame] = useState<TycoonGame | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let activeFlag = true
    Promise.all([
      api<{ items: TycoonArchetypeCard[]; starting_cash: number; total_weeks: number }>(
        '/tycoon/archetypes',
      ),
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
        if (activeFlag) setError(err instanceof Error ? err.message : 'Could not load the game.')
      })
    return () => {
      activeFlag = false
    }
  }, [])

  const startGame = async (archetype: TycoonArchetypeId, name: string) => {
    setBusy(true)
    setError('')
    try {
      setGame(await post<TycoonGame>('/tycoon/games', { archetype, startup_name: name }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the game.')
    } finally {
      setBusy(false)
    }
  }

  const resumeGame = async (id: number) => {
    setBusy(true)
    setError('')
    try {
      setGame(await api<TycoonGame>(`/tycoon/games/${id}`))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that game.')
    } finally {
      setBusy(false)
    }
  }

  const backToMenu = async () => {
    setGame(null)
    try {
      setSaved(await api<TycoonGameSummary[]>('/tycoon/games'))
    } catch {
      // keep the old list
    }
  }

  return (
    <div className="ty-root">
      {error && (
        <div className="ty-alert" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss">
            <X />
          </button>
        </div>
      )}
      {game ? (
        <TycoonPlay
          game={game}
          onGame={setGame}
          onError={setError}
          onExit={() => void backToMenu()}
          onRestart={() => void startGame(game.archetype.id, game.state.startup_name)}
        />
      ) : (
        <TycoonStart
          archetypes={archetypes}
          saved={saved}
          busy={busy}
          startingCash={startingCash}
          totalWeeks={totalWeeks}
          onStart={(a, n) => void startGame(a, n)}
          onResume={(id) => void resumeGame(id)}
        />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------------ */
/* Start screen                                                              */
/* ------------------------------------------------------------------------ */

export function TycoonStart({
  archetypes,
  saved,
  busy,
  startingCash,
  totalWeeks,
  onStart,
  onResume,
}: {
  archetypes: TycoonArchetypeCard[]
  saved: TycoonGameSummary[]
  busy: boolean
  startingCash: number
  totalWeeks: number
  onStart: (archetype: TycoonArchetypeId, name: string) => void
  onResume: (id: number) => void
}) {
  const [choice, setChoice] = useState<TycoonArchetypeId>('chai_cart')
  const [name, setName] = useState('')
  const archName = (id: TycoonArchetypeId) => archetypes.find((a) => a.id === id)?.name ?? id

  return (
    <div className="ty-start">
      <section className="ty-intro card">
        <h3>Run a business for one semester</h3>
        <p>
          You get {inr(startingCash)} of pretend money and {totalWeeks} weeks. Finish with more than you
          started. The money isn't real, but the decisions work like real ones.
        </p>
        <ol className="ty-howto">
          <li>
            <b>Choose what to sell</b> from the three options below and name your business.
          </li>
          <li>
            <b>Set up:</b> follow the gold line to rent a spot, buy equipment and buy stock.
          </li>
          <li>
            <b>Open for the week</b> and watch customers come to your stall.
          </li>
          <li>
            <b>Read the results</b>, change your price or stock, and go again.
          </li>
        </ol>
        <p>
          Before every purchase you see a spend check: what it costs, what it adds to your weekly bills, and
          whether it will likely pay off.
        </p>
      </section>

      <section className="card">
        <div className="ty-section-head">
          <h4>Pick a business</h4>
        </div>
        <div className="ty-arch-grid" aria-busy={archetypes.length === 0}>
          {archetypes.length === 0 && <p className="ty-muted">Loading the businesses you can run…</p>}
          {archetypes.map((a) => (
            <button
              type="button"
              key={a.id}
              className={choice === a.id ? 'ty-arch selected' : 'ty-arch'}
              onClick={() => setChoice(a.id)}
              aria-pressed={choice === a.id}
            >
              <strong>{a.name}</strong>
              <p>{a.pitch}</p>
              <dl>
                <div>
                  <dt>Cost per {a.unit}</dt>
                  <dd>{inr(a.unit_cost)}</dd>
                </div>
                <div>
                  <dt>Usual campus price</dt>
                  <dd>{inr(a.reference_price)}</dd>
                </div>
                <div>
                  <dt>Standard setup</dt>
                  <dd>{inr(a.starter_setup)}</dd>
                </div>
              </dl>
              <div className="ty-tags">
                {a.perishable && <span>Stock goes stale</span>}
                {a.license_required && <span>Needs a food licence</span>}
                {!a.perishable && <span>Stock keeps</span>}
              </div>
            </button>
          ))}
        </div>
        <form
          className="ty-name-row"
          onSubmit={(e) => {
            e.preventDefault()
            onStart(choice, name)
          }}
        >
          <label>
            Business name
            <input
              value={name}
              maxLength={60}
              placeholder={archName(choice)}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button type="submit" className="button primary" disabled={busy || archetypes.length === 0}>
            Start the semester
          </button>
        </form>
      </section>

      {saved.length > 0 && (
        <section className="card">
          <div className="ty-section-head">
            <h4>Your saved games</h4>
          </div>
          <table className="ty-table">
            <thead>
              <tr>
                <th>Business</th>
                <th>Type</th>
                <th>Week</th>
                <th className="num">Net worth</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {saved.map((g) => (
                <tr key={g.id}>
                  <td>{g.startup_name}</td>
                  <td>{archName(g.archetype)}</td>
                  <td>
                    {g.status === 'active'
                      ? `${g.week} of ${totalWeeks}`
                      : g.status === 'bankrupt'
                        ? 'Went broke'
                        : 'Finished'}
                  </td>
                  <td className="num">{inr(g.net_worth)}</td>
                  <td className="num">
                    <button type="button" className="ty-link" onClick={() => onResume(g.id)} disabled={busy}>
                      {g.status === 'active' ? 'Continue' : 'View'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------------ */
/* Main game                                                                 */
/* ------------------------------------------------------------------------ */

function TycoonPlay({
  game,
  onGame,
  onError,
  onExit,
  onRestart,
}: {
  game: TycoonGame
  onGame: (g: TycoonGame) => void
  onError: (msg: string) => void
  onExit: () => void
  onRestart: () => void
}) {
  const st = game.state
  const active = st.status === 'active'
  const [panel, setPanel] = useState<Panel>(st.spot ? 'stall' : 'estates')
  const [check, setCheck] = useState<TycoonAssessment | null>(null)
  const [working, setWorking] = useState(false)
  const [flash, setFlash] = useState('')
  const [reportWeek, setReportWeek] = useState<number | null>(null)

  const base = `/tycoon/games/${game.id}`
  const pendingByPlace = useMemo(() => {
    const out: Partial<Record<TycoonPlaceId, number>> = {}
    for (const c of game.checklist) {
      if (!c.done && c.place) out[c.place] = (out[c.place] ?? 0) + 1
    }
    return out
  }, [game.checklist])

  const report =
    game.reports.find((r) => r.week === reportWeek) ?? game.reports[game.reports.length - 1] ?? null

  const run = async (fn: () => Promise<void>) => {
    setWorking(true)
    onError('')
    try {
      await fn()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setWorking(false)
    }
  }

  const openCheck = (item: TycoonItem) =>
    run(async () => {
      setCheck(await post<TycoonAssessment>(`${base}/assess`, { item_id: item.id }))
    })

  const confirmBuy = () =>
    run(async () => {
      if (!check) return
      const next = await post<TycoonGame>(`${base}/buy`, { item_id: check.item.id })
      const amt = check.item.price
      setFlash(
        amt < 0
          ? `${inr(-amt)} added to your wallet.`
          : amt > 0
            ? `Paid ${inr(amt)} for ${check.item.name.toLowerCase()}.`
            : `${check.item.name} — done.`,
      )
      setCheck(null)
      onGame(next)
    })

  const walkAway = () =>
    run(async () => {
      if (!check) return
      const next = await post<TycoonGame>(`${base}/skip`, { item_id: check.item.id })
      setFlash(
        check.verdict === 'sound' ? 'Kept your money.' : `Skipped. ${inr(Math.max(0, check.item.price))} saved.`,
      )
      setCheck(null)
      onGame(next)
    })

  const saveSettings = (price: number, par: number) =>
    run(async () => {
      onGame(await post<TycoonGame>(`${base}/settings`, { price, par_level: par }))
      setFlash('Stall settings saved.')
    })

  const openWeek = (settings?: StallSettings) =>
    run(async () => {
      if (settings) await post<TycoonGame>(`${base}/settings`, { price: settings.price, par_level: settings.par })
      const next = await post<TycoonGame>(`${base}/advance`, {})
      setReportWeek(null)
      setFlash('')
      onGame(next)
    })

  return (
    <div className="ty-play">
      <div className="ty-topline">
        <button type="button" className="ty-link" onClick={onExit}>
          <ArrowLeft /> All games
        </button>
        <span className="ty-title">
          <strong>{st.startup_name}</strong>
          {st.startup_name !== game.archetype.name && <small>{game.archetype.name}</small>}
        </span>
      </div>

      <Hud game={game} />

      {game.final_report && (
        <ReportCard final={game.final_report} game={game} onRestart={onRestart} onExit={onExit} />
      )}

      <div className="ty-layout">
        <section className="card ty-map-card">
          <div className="ty-section-head">
            <h4>Campus</h4>
            <span className="ty-muted">Click a place to go there</span>
          </div>
          <div className="ty-map">
            {MAP_LAYOUT.map((pid) => {
              if (pid === null) {
                return (
                  <button
                    type="button"
                    key="stall"
                    className={panel === 'stall' ? 'ty-tile stall here' : 'ty-tile stall'}
                    onClick={() => setPanel('stall')}
                  >
                    <Store />
                    <strong>Your stall</strong>
                    <small>{game.spot_name ?? 'No spot yet'}</small>
                  </button>
                )
              }
              const place = game.places.find((p) => p.id === pid)
              const Icon = PLACE_ICONS[pid]
              const pending = pendingByPlace[pid]
              return (
                <button
                  type="button"
                  key={pid}
                  className={panel === pid ? 'ty-tile here' : 'ty-tile'}
                  onClick={() => setPanel(pid)}
                >
                  <Icon />
                  <strong>{place?.name ?? pid}</strong>
                  {pending ? <span className="ty-todo">To do</span> : null}
                </button>
              )
            })}
          </div>
          {game.notebook.length > 0 && (
            <div className="ty-notebook">
              <h5>Notebook</h5>
              <ul>
                {game.notebook.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="card ty-panel">
          {flash && <p className="ty-flash">{flash}</p>}
          {panel === 'stall' ? (
            <StallPanel
              key={`${st.week}-${st.price}-${st.par_level}`}
              game={game}
              working={working}
              active={active}
              onSave={saveSettings}
              onOpen={(s) => void openWeek(s)}
              onGo={setPanel}
            />
          ) : (
            <ShopPanel
              game={game}
              placeId={panel}
              working={working}
              active={active}
              onPick={(item) => void openCheck(item)}
            />
          )}
        </section>
      </div>

      {report && (
        <WeekReport
          report={report}
          game={game}
          weeks={game.reports.map((r) => r.week)}
          onPickWeek={setReportWeek}
        />
      )}

      <div className="ty-layout ty-bottom">
        <Ledger entries={game.ledger} />
        <Milestones game={game} />
      </div>

      {check && (
        <SpendCheck
          check={check}
          working={working}
          onBuy={() => void confirmBuy()}
          onWalk={() => void walkAway()}
          onClose={() => setCheck(null)}
        />
      )}
    </div>
  )
}

function Hud({ game }: { game: TycoonGame }) {
  const st = game.state
  const cells: Array<{ label: string; value: string; sub?: string; tone?: string }> = [
    { label: 'Wallet', value: inr(st.cash), tone: st.cash < game.weekly_bills ? 'bad' : '' },
    { label: 'Net worth', value: inr(game.net_worth), sub: `Started at ${inr(25000)}` },
    {
      label: 'Week',
      value: st.status === 'active' ? `${st.week} / ${game.total_weeks}` : 'Done',
      sub: st.status === 'active' ? game.week_label : undefined,
    },
    {
      label: 'Stock',
      value: `${st.stock} ${game.archetype.units}`,
      sub: game.capacity > 0 ? `Serve up to ${game.capacity}/day` : 'No equipment yet',
    },
    { label: 'Reputation', value: `${Math.round(st.reputation)} / 100` },
    {
      label: 'Weekly bills',
      value: inr(game.weekly_bills),
      sub: st.loan.weeks_left > 0 ? `Loan: ${st.loan.weeks_left} weeks left` : undefined,
    },
  ]
  return (
    <div className="ty-hud">
      {cells.map((c) => (
        <div key={c.label} className={c.tone ? `ty-hud-cell ${c.tone}` : 'ty-hud-cell'}>
          <span>{c.label}</span>
          <strong>{c.value}</strong>
          {c.sub && <small>{c.sub}</small>}
        </div>
      ))}
      {st.status === 'active' && (
        <div className="ty-calendar" aria-label="Coming weeks">
          {game.upcoming.map((u) => (
            <span key={u.week} className={`ty-cal ${u.outlook}`}>
              <b>W{u.week}</b> {u.label}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------------ */
/* Places                                                                    */
/* ------------------------------------------------------------------------ */

export function ShopPanel({
  game,
  placeId,
  working,
  active,
  onPick,
}: {
  game: TycoonGame
  placeId: TycoonPlaceId
  working: boolean
  active: boolean
  onPick: (item: TycoonItem) => void
}) {
  const place = game.places.find((p) => p.id === placeId)
  const items = game.items.filter((i) => i.place === placeId)
  const Icon = PLACE_ICONS[placeId]
  const survey = game.state.research.survey

  return (
    <div className="ty-shop">
      <header className="ty-shop-head">
        <Icon />
        <div>
          <h4>{place?.name}</h4>
          <p>{place?.blurb}</p>
        </div>
      </header>
      <ul className="ty-items">
        {items.map((item) => (
          <li key={item.id} className={item.available ? '' : 'off'}>
            <div className="ty-item-main">
              <strong>{item.name}</strong>
              <span>{item.effect}</span>
              {item.note && <small>{item.note}</small>}
              {!item.available && item.unavailable_reason && (
                <small className="ty-muted">{item.unavailable_reason}</small>
              )}
            </div>
            <div className="ty-item-side">
              <span className="ty-price">{priceTag(item)}</span>
              {item.recurring_weekly > 0 && item.price !== 0 && (
                <small>then {inr(item.recurring_weekly)}/wk</small>
              )}
              <button
                type="button"
                className="button ghost small"
                disabled={!active || working || !item.available}
                onClick={() => onPick(item)}
              >
                {item.owned ? 'Owned' : item.kind === 'loan' ? 'Apply' : item.kind === 'cancel' ? 'Do it' : 'Buy'}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {placeId === 'cafe' && survey && (
        <div className="ty-survey">
          <h5>Survey results · {survey.spot} (week {survey.week})</h5>
          <table className="ty-table compact">
            <thead>
              <tr>
                <th>If you charge</th>
                <th className="num">Buyers per day</th>
              </tr>
            </thead>
            <tbody>
              {survey.points.map((p) => (
                <tr key={p.price}>
                  <td>{inr(p.price)}</td>
                  <td className="num">{p.buyers_per_day}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Best price for your setup: <b>{inr(survey.best_price)}</b>, about{' '}
            {inr(survey.best_daily_margin)} a day before rent and wages.
          </p>
        </div>
      )}
    </div>
  )
}

export interface StallSettings {
  price: number
  par: number
}

export function StallPanel({
  game,
  working,
  active,
  onSave,
  onOpen,
  onGo,
}: {
  game: TycoonGame
  working: boolean
  active: boolean
  onSave: (price: number, par: number) => void
  /** Receives the edited settings when they differ from the saved ones. */
  onOpen: (settings?: StallSettings) => void
  onGo: (p: Panel) => void
}) {
  const st = game.state
  const arch = game.archetype
  const [price, setPrice] = useState(String(st.price))
  const [par, setPar] = useState(String(st.par_level))
  const priceNum = Number(price)
  const parNum = Math.max(0, Math.round(Number(par) || 0))
  const margin = priceNum - arch.unit_cost
  const dirty = priceNum !== st.price || parNum !== st.par_level
  const missing = game.checklist.filter((c) => !c.done && c.id !== 'first_week')

  return (
    <div className="ty-stall">
      <header className="ty-shop-head">
        <Store />
        <div>
          <h4>{game.spot_name ?? 'Your stall'}</h4>
          <p>
            {game.equipment_name ?? 'No equipment yet'}
            {st.helpers > 0 && ` · ${st.helpers} helper${st.helpers > 1 ? 's' : ''}`}
            {st.license && ' · Licensed'}
            {st.insurance && ' · Insured'}
          </p>
        </div>
      </header>

      <ol className="ty-checklist">
        {game.checklist.map((c) => (
          <li key={c.id} className={c.done ? 'done' : ''}>
            <span className="ty-check">{c.done ? <Check /> : null}</span>
            {c.place && !c.done ? (
              <button type="button" className="ty-link" onClick={() => onGo(c.place as Panel)}>
                {c.label}
              </button>
            ) : (
              c.label
            )}
          </li>
        ))}
      </ol>

      <div className="ty-fields">
        <label>
          Your price per {arch.unit}
          <input
            type="number"
            min={1}
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            disabled={!active}
          />
          <small className={margin <= 0 ? 'bad' : ''}>
            {margin > 0
              ? `Each sale: the customer pays ${inr(priceNum)}, it cost you ${inr(arch.unit_cost)}, you keep ${inr(margin)}. Most stalls charge about ${inr(arch.reference_price)}.`
              : `At this price you lose ${inr(-margin)} on every sale. It costs you ${inr(arch.unit_cost)} to make one.`}
          </small>
        </label>
        <label>
          Daily restock (keep this many ready)
          <input
            type="number"
            min={0}
            inputMode="numeric"
            value={par}
            onChange={(e) => setPar(e.target.value)}
            disabled={!active}
          />
          <small>
            Every morning the supplier tops you up to this number at their price + 8%.{' '}
            {arch.perishable
              ? 'Keeps stock fresh so less goes stale. Set 0 to buy batches yourself.'
              : 'Set 0 to buy batches yourself at the Supplier.'}
          </small>
        </label>
        <button
          type="button"
          className="button ghost"
          disabled={!active || working || !dirty || !(priceNum > 0)}
          onClick={() => onSave(priceNum, parNum)}
        >
          Save without opening
        </button>
      </div>

      <div className="ty-open">
        {missing.length > 0 && active && (
          <p className="ty-warn">Still missing: {missing.map((m) => m.label.toLowerCase()).join(', ')}.</p>
        )}
        {dirty && active && priceNum > 0 && <p className="ty-muted">Your new price and restock will be saved when you open.</p>}
        <button
          type="button"
          className="button primary"
          disabled={!active || working || !(priceNum > 0)}
          onClick={() => onOpen(dirty ? { price: priceNum, par: parNum } : undefined)}
        >
          {active ? `Open for week ${st.week}` : 'Semester over'}
        </button>
        {active && <small>Bills due at the end of the week: {inr(game.weekly_bills)}</small>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------------ */
/* Spend check                                                               */
/* ------------------------------------------------------------------------ */

export function SpendCheck({
  check,
  working,
  onBuy,
  onWalk,
  onClose,
}: {
  check: TycoonAssessment
  working: boolean
  onBuy: () => void
  onWalk: () => void
  onClose: () => void
}) {
  const item = check.item
  const isCredit = item.price < 0
  const risky = check.verdict !== 'sound'

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="ty-modal-backdrop" onClick={onClose}>
      <div
        className={`ty-modal ${check.blocked ? 'blocked' : check.verdict}`}
        role="dialog"
        aria-modal="true"
        aria-label="Spend check"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <span className="ty-modal-kicker">Spend check</span>
          <h4>{item.name}</h4>
          <button type="button" className="ty-close" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </header>

        <div className={`ty-verdict ${check.blocked ? 'blocked' : check.verdict}`}>{check.headline}</div>

        <ul className="ty-reasons">
          {check.reasons.map((r) => (
            <li key={r.text} className={r.level}>
              {r.text}
            </li>
          ))}
        </ul>

        <dl className="ty-receipt">
          <div>
            <dt>Wallet now</dt>
            <dd>{inr(check.cash_before)}</dd>
          </div>
          <div>
            <dt>{isCredit ? 'You receive' : 'You pay today'}</dt>
            <dd>{isCredit ? `+${inr(-item.price)}` : inr(item.price)}</dd>
          </div>
          <div className="total">
            <dt>Wallet after</dt>
            <dd className={check.cash_after < 0 ? 'bad' : ''}>{inr(check.cash_after)}</dd>
          </div>
          <div>
            <dt>Weekly bills after</dt>
            <dd>{inr(check.weekly_bills_after)}</dd>
          </div>
          {check.runway_weeks_after != null && (
            <div>
              <dt>Weeks you could cover with no sales</dt>
              <dd>{check.runway_weeks_after.toFixed(1)}</dd>
            </div>
          )}
        </dl>

        <footer>
          {check.blocked ? (
            <button type="button" className="button primary" onClick={onClose}>
              OK
            </button>
          ) : risky ? (
            <>
              <button type="button" className="button primary" onClick={onWalk} disabled={working}>
                Walk away
              </button>
              <button type="button" className="button ghost ty-danger" onClick={onBuy} disabled={working}>
                Buy anyway
              </button>
            </>
          ) : (
            <>
              <button type="button" className="button primary" onClick={onBuy} disabled={working}>
                {isCredit ? 'Take the money' : item.price > 0 ? `Pay ${inr(item.price)}` : 'Confirm'}
              </button>
              <button type="button" className="button ghost" onClick={onWalk} disabled={working}>
                Not now
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------------ */
/* Weekly report                                                             */
/* ------------------------------------------------------------------------ */

export function WeekReport({
  report,
  game,
  weeks,
  onPickWeek,
}: {
  report: TycoonWeekReport
  game: TycoonGame
  weeks: number[]
  onPickWeek: (w: number) => void
}) {
  const units = game.archetype.units
  const chart = report.days.map((d) => ({ day: d.day.slice(0, 3), Sold: d.sold, 'Turned away': d.missed }))
  const lines: Array<[string, number]> = [
    ['Sales', report.revenue],
    [`Cost of ${units} sold`, -report.cogs],
    ['Stale stock thrown out', -report.spoilage_cost],
    ['Storm damage', -report.storm_loss],
    ['Rent', -report.rent],
    ['Helper wages', -report.wages],
    ['Ambassador', -report.ambassador],
    ['Loan interest', -report.interest],
    ['Inspection fine', -report.fine],
    ['Repairs', -report.repair],
    ['Marketing and one-off spends', -report.one_off_expenses],
  ]

  return (
    <section className="card ty-report">
      <div className="ty-section-head">
        <h4>
          Week {report.week} results <span className="ty-muted">· {report.calendar}</span>
        </h4>
        {weeks.length > 1 && (
          <div className="ty-week-tabs" role="tablist" aria-label="Pick a week">
            {weeks.map((w) => (
              <button
                type="button"
                key={w}
                role="tab"
                aria-selected={w === report.week}
                className={w === report.week ? 'on' : ''}
                onClick={() => onPickWeek(w)}
              >
                {w}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="ty-report-grid">
        <div>
          <div className="ty-report-stats">
            <span>
              <b>{report.units_sold}</b> {units} sold at {inr(report.price)}
            </span>
            {report.missed_stock > 0 && (
              <span className="bad">
                <b>{report.missed_stock}</b> lost to empty shelves
              </span>
            )}
            {report.missed_capacity > 0 && (
              <span className="bad">
                <b>{report.missed_capacity}</b> lost to long queues
              </span>
            )}
            {report.spoiled > 0 && (
              <span className="bad">
                <b>{report.spoiled}</b> went stale
              </span>
            )}
          </div>
          <div className="ty-chart">
            <Suspense fallback={<div className="ty-chart-wait" aria-hidden="true" />}>
              <TycoonWeekChart data={chart} />
            </Suspense>
          </div>
          {(report.events.length > 0 || report.notes.length > 0) && (
            <ul className="ty-notes">
              {[...report.events, ...report.notes].map((n) => (
                <li key={n.text} className={n.tone}>
                  {n.text}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="ty-pnl">
          <h5>Profit and loss</h5>
          <dl>
            {lines
              .filter(([, v], i) => i === 0 || v !== 0)
              .map(([label, v]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className={v < 0 ? 'neg' : ''}>{signed(v)}</dd>
                </div>
              ))}
            <div className="total">
              <dt>Operating profit</dt>
              <dd className={report.operating_profit < 0 ? 'bad' : 'good'}>{signed(report.operating_profit)}</dd>
            </div>
            {report.loan_payment > 0 && (
              <div>
                <dt>Loan principal repaid</dt>
                <dd className="neg">{signed(-(report.loan_payment - report.interest))}</dd>
              </div>
            )}
            <div>
              <dt>Wallet at week end</dt>
              <dd>{inr(report.cash_end)}</dd>
            </div>
            <div>
              <dt>Net worth</dt>
              <dd>{inr(report.net_worth_end)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------------ */
/* Ledger, milestones, report card                                           */
/* ------------------------------------------------------------------------ */

export function Ledger({ entries }: { entries: TycoonLedgerEntry[] }) {
  return (
    <section className="card ty-ledger">
      <div className="ty-section-head">
        <h4>Ledger</h4>
        <span className="ty-muted">Every rupee in and out</span>
      </div>
      {entries.length === 0 ? (
        <p className="ty-muted">Nothing spent yet.</p>
      ) : (
        <ol>
          {entries.map((e) => (
            <li key={e.id}>
              <span className="ty-ledger-week">W{e.week}</span>
              <span className="ty-ledger-label">
                {e.label}
                <small>
                  {e.place}
                  {e.verdict && e.verdict !== 'sound' && (
                    <em className={e.verdict}>{e.verdict === 'wasteful' ? 'flagged wasteful' : 'flagged risky'}</em>
                  )}
                </small>
              </span>
              <span className={e.amount < 0 ? 'ty-amt neg' : 'ty-amt pos'}>{signed(e.amount)}</span>
              <span className="ty-amt bal">{inr(e.balance_after)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export function Milestones({ game }: { game: TycoonGame }) {
  const done = game.milestones.filter((m) => m.week != null).length
  return (
    <section className="card ty-milestones">
      <div className="ty-section-head">
        <h4>Milestones</h4>
        <span className="ty-muted">
          {done} of {game.milestones.length}
        </span>
      </div>
      <ul>
        {game.milestones.map((m) => (
          <li key={m.id} className={m.week != null ? 'done' : ''}>
            <span className="ty-check">{m.week != null ? <Check /> : null}</span>
            <div>
              <strong>{m.label}</strong>
              <small>{m.week != null ? `Week ${m.week}` : m.description}</small>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ReportCard({
  final,
  game,
  onRestart,
  onExit,
}: {
  final: TycoonFinalReport
  game: TycoonGame
  onRestart: () => void
  onExit: () => void
}) {
  const losses = Object.entries(final.avoidable_losses)
  return (
    <section className={`card ty-final grade-${final.grade.toLowerCase()}`}>
      <div className="ty-final-grade">
        <span>Grade</span>
        <strong>{final.grade}</strong>
      </div>
      <div className="ty-final-body">
        <h4>
          {final.status === 'bankrupt'
            ? `${game.state.startup_name} ran out of cash in week ${final.weeks_played}.`
            : `Semester over. ${game.state.startup_name} finished with ${inr(final.net_worth)}.`}
        </h4>
        <div className="ty-final-stats">
          <div>
            <span>Return on {inr(25000)}</span>
            <strong className={final.roi_pct < 0 ? 'bad' : 'good'}>
              {final.roi_pct > 0 ? '+' : ''}
              {final.roi_pct.toFixed(1)}%
            </strong>
          </div>
          <div>
            <span>Loss-avoidance score</span>
            <strong>{final.loss_avoidance_score} / 100</strong>
          </div>
          <div>
            <span>{game.archetype.units} sold</span>
            <strong>{final.units_sold.toLocaleString('en-IN')}</strong>
          </div>
          <div>
            <span>Purchases you walked away from</span>
            <strong>{final.smart_skips}</strong>
          </div>
        </div>
        <div className="ty-final-cols">
          <div>
            <h5>Money you didn't need to lose</h5>
            <dl className="ty-receipt">
              {losses.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd className={v > 0 ? 'neg' : ''}>{inr(v)}</dd>
                </div>
              ))}
              <div className="total">
                <dt>Total</dt>
                <dd className={final.avoidable_total > 0 ? 'bad' : ''}>{inr(final.avoidable_total)}</dd>
              </div>
            </dl>
          </div>
          <div>
            <h5>Also worth knowing</h5>
            <dl className="ty-receipt">
              <div>
                <dt>Sales you missed (no stock or queue too long)</dt>
                <dd>{inr(final.missed_revenue)}</dd>
              </div>
              <div>
                <dt>Interest paid to the bank</dt>
                <dd>{inr(final.interest_paid)}</dd>
              </div>
              {final.best_week && (
                <div>
                  <dt>Best week</dt>
                  <dd>
                    W{final.best_week.week} · {signed(final.best_week.profit)}
                  </dd>
                </div>
              )}
              {final.worst_week && (
                <div>
                  <dt>Worst week</dt>
                  <dd>
                    W{final.worst_week.week} · {signed(final.worst_week.profit)}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
        <div className="ty-final-actions">
          <button type="button" className="button primary" onClick={onRestart}>
            Play this business again
          </button>
          <button type="button" className="button ghost" onClick={onExit}>
            Try a different business
          </button>
        </div>
      </div>
    </section>
  )
}
