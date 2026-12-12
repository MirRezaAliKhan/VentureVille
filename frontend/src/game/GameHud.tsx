import { useEffect, useState, type ComponentType } from 'react'
import {
  AlertTriangle,
  BookMarked,
  Check,
  ClipboardList,
  FileText,
  Flag,
  Landmark,
  Lock,
  MapPin,
  Megaphone,
  Package,
  ReceiptText,
  Search,
  Store,
  Users,
  Wrench,
  X,
} from 'lucide-react'
import { api } from '../api'
import { inr } from '../format'
import type { TycoonDecision, TycoonGame, TycoonPlaceId, TycoonPrinciple } from '../types'
import type { GameTarget } from './sim'
import { BUILDINGS } from './world'

type Icon = ComponentType<{ className?: string }>

const PLACE_ICON: Record<TycoonPlaceId, Icon> = {
  wholesale: Package,
  estates: MapPin,
  equipment: Wrench,
  media: Megaphone,
  jobs: Users,
  office: FileText,
  bank: Landmark,
  cafe: Search,
}

const CARD_COLOR = Object.fromEntries(BUILDINGS.map((b) => [b.id, b.roof])) as Record<TycoonPlaceId, string>

const DOCK_ORDER: TycoonPlaceId[] = ['estates', 'equipment', 'wholesale', 'office', 'jobs', 'media', 'bank', 'cafe']

/** Bottom row of place cards: tap one to walk there. */
export function PlaceDock({
  game,
  locked,
  objective,
  disabled,
  onGo,
  onLocked,
}: {
  game: TycoonGame
  locked: ReadonlySet<TycoonPlaceId>
  objective: GameTarget | null
  disabled: boolean
  onGo: (target: GameTarget) => void
  onLocked: (id: TycoonPlaceId) => void
}) {
  const st = game.state
  const cards = DOCK_ORDER.map((id) => {
    const items = game.items.filter((i) => i.place === id)
    const prices = items.filter((i) => i.available && !i.owned && i.price > 0).map((i) => i.price)
    return {
      id,
      name: game.places.find((p) => p.id === id)?.name ?? id,
      owned: items.filter((i) => i.owned).length,
      from: prices.length ? Math.min(...prices) : null,
      isLocked: locked.has(id),
    }
  })
  return (
    <nav className="gd-dock" aria-label="Places in town" data-tour="dock">
      <button
        type="button"
        className={['gd-card stall', objective === 'stall' ? 'next' : ''].filter(Boolean).join(' ')}
        onClick={() => onGo('stall')}
        disabled={disabled}
      >
        <span className="gd-badge">{st.spot ? 'Wk ' + st.week : 'Plot'}</span>
        <span className="gd-icon">
          <Store />
        </span>
        <span className="gd-name">{st.spot ? 'Your stall' : 'Empty plot'}</span>
        <span className="gd-strip go">{st.spot && st.equipment ? 'Open week' : 'Set up'}</span>
      </button>
      {cards.map((c) => {
        const Icon = PLACE_ICON[c.id]
        return (
          <button
            type="button"
            key={c.id}
            className={['gd-card', c.isLocked ? 'locked' : '', objective === c.id ? 'next' : ''].filter(Boolean).join(' ')}
            style={{ backgroundColor: CARD_COLOR[c.id] }}
            onClick={() => (c.isLocked ? onLocked(c.id) : onGo(c.id))}
            disabled={disabled}
            aria-label={c.isLocked ? `${c.name}, locked` : `Walk to ${c.name}`}
          >
            {c.owned > 0 && <span className="gd-badge">{c.owned} owned</span>}
            {objective === c.id && <span className="gd-next">Next</span>}
            <span className="gd-icon">{c.isLocked ? <Lock /> : <Icon />}</span>
            <span className="gd-name">{c.name}</span>
            <span className="gd-strip">
              {c.isLocked ? 'Locked' : c.from !== null ? (
                <>
                  <i className="gd-coin" aria-hidden="true" />
                  {inr(c.from)}
                </>
              ) : (
                'Browse'
              )}
            </span>
          </button>
        )
      })}
    </nav>
  )
}

/** Round buttons down the right edge of the map. */
export function SideRail({
  game,
  disabled,
  onOpen,
}: {
  game: TycoonGame
  disabled: boolean
  onOpen: (what: 'plan' | 'book' | 'ledger' | 'goals') => void
}) {
  const todo = game.checklist.filter((c) => !c.done).length
  const reached = game.milestones.filter((m) => m.week !== null).length
  const buttons: Array<{ id: 'plan' | 'book' | 'ledger' | 'goals'; label: string; icon: Icon; count: string | null; mobileOnly?: boolean }> = [
    { id: 'plan', label: 'Plan', icon: ClipboardList, count: todo ? String(todo) : null, mobileOnly: true },
    { id: 'book', label: 'Book', icon: BookMarked, count: null },
    { id: 'ledger', label: 'Ledger', icon: ReceiptText, count: game.ledger.length ? String(game.ledger.length) : null },
    { id: 'goals', label: 'Goals', icon: Flag, count: `${reached}/${game.milestones.length}` },
  ]
  return (
    <div className="gd-rail" role="toolbar" aria-label="Game tools">
      {buttons.map((b) => (
        <button
          type="button"
          key={b.id}
          className={b.mobileOnly ? 'mobile-only' : undefined}
          onClick={() => onOpen(b.id)}
          disabled={disabled}
          aria-label={b.label}
        >
          <b.icon />
          <span>{b.label}</span>
          {b.count && <em>{b.count}</em>}
        </button>
      ))}
    </div>
  )
}

const VERDICT_ICON = { good: Check, risky: AlertTriangle, bad: X }

function Quote({ p }: { p: TycoonPrinciple }) {
  return (
    <figure className="gd-quote">
      <blockquote>“{p.quote}”</blockquote>
      <figcaption>
        {p.author}, <cite>{p.work}</cite> ({p.year})
      </figcaption>
      <p>{p.lesson}</p>
    </figure>
  )
}

/** Shown right after a buy, a skip or a week: was that a good call, and which book says why. */
export function DecisionCard({
  decision,
  inline,
  onClose,
  onBook,
}: {
  decision: TycoonDecision
  inline?: boolean
  onClose?: () => void
  onBook?: () => void
}) {
  const Icon = VERDICT_ICON[decision.verdict]
  const card = (
    <section
      className={`gd-verdict ${decision.verdict}${inline ? ' inline' : ''}`}
      role={inline ? undefined : 'dialog'}
      aria-label={decision.title}
    >
      <header>
        <span className="gd-verdict-icon">
          <Icon />
        </span>
        <div>
          <strong>{decision.title}</strong>
          <span>{decision.action}</span>
        </div>
      </header>
      <p className="gd-why">{decision.why}</p>
      <Quote p={decision.principle} />
      {!inline && (
        <footer>
          {onBook && (
            <button type="button" className="button ghost" onClick={onBook}>
              <BookMarked /> Strategy book
            </button>
          )}
          <button type="button" className="button primary" onClick={onClose} autoFocus>
            Got it
          </button>
        </footer>
      )}
    </section>
  )
  if (inline) return card
  return (
    <div className="gm-window-layer gd-verdict-layer" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>{card}</div>
    </div>
  )
}

/** Every principle the game quotes, grouped by book. All works are in the public domain. */
export function StrategyBook() {
  const [items, setItems] = useState<TycoonPrinciple[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    api<{ items: TycoonPrinciple[] }>('/tycoon/strategies')
      .then((r) => live && setItems(r.items))
      .catch((e) => live && setError(e instanceof Error ? e.message : 'Could not load the book.'))
    return () => {
      live = false
    }
  }, [])
  if (error) return <p className="ty-flash">{error}</p>
  if (!items) return <p className="gd-muted">Loading…</p>
  const books = new Map<string, TycoonPrinciple[]>()
  for (const p of items) {
    const key = `${p.author}|${p.work}|${p.year}`
    books.set(key, [...(books.get(key) ?? []), p])
  }
  return (
    <div className="gd-book">
      <p className="gd-muted">
        Every verdict in the game quotes one of these. All of the books are old enough to be in the public domain, so
        you can read them free online.
      </p>
      {[...books.entries()].map(([key, list]) => {
        const [author, work, year] = key.split('|')
        return (
          <section key={key}>
            <h4>
              {work} <span>
                {author}, {year}
              </span>
            </h4>
            <ul>
              {list.map((p) => (
                <li key={p.id}>
                  <q>{p.quote}</q>
                  <p>{p.lesson}</p>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
