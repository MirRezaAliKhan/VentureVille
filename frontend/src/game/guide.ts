import type { TycoonGame, TycoonPlaceId } from '../types'
import type { GameTarget } from './GameCanvas'

export const BRAND = 'VentureVille'
export const BRAND_LINE = 'Learn business by running one'

/** Unlock stages, in order. A place opens once its stage is reached. */
type Stage = 'start' | 'spot' | 'equipment' | 'first_week'

const STAGE_HINT: Record<Stage, string> = {
  start: '',
  spot: 'Opens after you rent a spot',
  equipment: 'Opens after you buy equipment',
  first_week: 'Opens after your first week of trading',
}

export const PLACE_INFO: Record<TycoonPlaceId, { stage: Stage }> = {
  estates: { stage: 'start' },
  cafe: { stage: 'start' },
  equipment: { stage: 'spot' },
  wholesale: { stage: 'equipment' },
  office: { stage: 'equipment' },
  media: { stage: 'first_week' },
  jobs: { stage: 'first_week' },
  bank: { stage: 'first_week' },
}

function stageReached(game: TycoonGame, stage: Stage): boolean {
  const st = game.state
  if (stage === 'start') return true
  if (stage === 'spot') return !!st.spot
  if (stage === 'equipment') return !!st.spot && !!st.equipment
  return game.reports.length > 0
}

export function lockedPlaces(game: TycoonGame | null): Set<TycoonPlaceId> {
  const out = new Set<TycoonPlaceId>()
  if (!game) return out
  // Never lock a place the player already depends on (e.g. a running loan at the bank).
  if (game.state.status !== 'active') return out
  for (const [id, info] of Object.entries(PLACE_INFO) as Array<[TycoonPlaceId, (typeof PLACE_INFO)[TycoonPlaceId]]>) {
    if (!stageReached(game, info.stage)) out.add(id)
  }
  return out
}

export function lockHint(id: TycoonPlaceId): string {
  return STAGE_HINT[PLACE_INFO[id].stage]
}

export interface Objective {
  key: string
  title: string
  why: string
  target: GameTarget | null
  step: number
  steps: number
}

export function currentObjective(game: TycoonGame): Objective {
  const st = game.state
  const setup = game.checklist.filter((c) => c.id !== 'first_week')
  const steps = setup.length + 1
  const doneCount = setup.filter((c) => c.done).length
  const next = setup.find((c) => !c.done)
  const units = game.archetype.units

  if (st.status !== 'active') {
    return {
      key: 'over',
      title: st.status === 'bankrupt' ? 'Your business ran out of money' : 'The semester is over',
      why: 'Open the report card to see what earned money, what lost it, and what you could have avoided.',
      target: null,
      step: steps,
      steps,
    }
  }

  if (next) {
    const step = doneCount + 1
    switch (next.id) {
      case 'spot':
        return {
          key: 'spot',
          title: 'Rent a spot to sell from',
          why: 'Customers can only buy from you if you have somewhere to sell. Busy spots bring more people but cost more rent every week. Not sure? Market Research can count footfall at every spot for ₹200.',
          target: 'estates',
          step,
          steps,
        }
      case 'equipment':
        return {
          key: 'equipment',
          title: 'Buy equipment',
          why: 'Your equipment decides how many customers you can serve in a day. Second-hand is cheaper but breaks down more often.',
          target: 'equipment',
          step,
          steps,
        }
      case 'stock':
        return {
          key: 'stock',
          title: `Buy ${units} to sell`,
          why: game.archetype.perishable
            ? `No stock, no sales. Buy close to what you can sell in a few days, because unsold ${units} go stale and become a loss.`
            : `No stock, no sales. Don't overbuy: ${units} sitting on a shelf is cash you can't use for anything else.`,
          target: 'wholesale',
          step,
          steps,
        }
      case 'license':
        return {
          key: 'license',
          title: 'Get a food licence',
          why: 'Inspectors fine unlicensed food stalls ₹2,500 each time they visit. The licence costs less than one fine.',
          target: 'office',
          step,
          steps,
        }
      default:
        return { key: next.id, title: next.label, why: '', target: next.place, step, steps }
    }
  }

  if (game.reports.length === 0) {
    return {
      key: 'first_week',
      title: 'Open your stall for the first week',
      why: 'Go to your stall, check your price, then open. You will watch every customer and see exactly where each rupee went.',
      target: 'stall',
      step: steps,
      steps,
    }
  }

  const last = game.reports[game.reports.length - 1]
  const tip = game.notebook[0]
  return {
    key: `week-${st.week}`,
    title: `Week ${st.week}: adjust, then open again`,
    why:
      tip ??
      (last.operating_profit >= 0
        ? `Last week made ${Math.round(last.operating_profit).toLocaleString('en-IN')} rupees. Keep your stock close to what you sell and watch the weeks marked Busy or Slow.`
        : 'Last week lost money. Check the results: was it rent, stale stock, or too few customers? Change one thing and try again.'),
    target: 'stall',
    step: steps,
    steps,
  }
}

export const STAT_HELP: Record<string, string> = {
  wallet: 'Cash you can spend right now. If it reaches zero, the business closes.',
  worth: 'Cash plus what your equipment and stock are worth, minus any loan. This is your score at the end.',
  stock: 'How many you have ready to sell. No stock means no sales, but unsold stock is a loss.',
  rep: 'How much customers like you, out of 100. Higher reputation brings more repeat buyers.',
  bills: 'What leaves your wallet every week even if nobody buys anything: rent, wages and loan payments.',
}

export interface TourStep {
  title: string
  body: string
  /** Value of a data-tour attribute to highlight. */
  spot?: string
}

export function tourSteps(touch: boolean, startingCash: string, weeks: number): TourStep[] {
  return [
    {
      title: 'Your job this semester',
      body: `You run a small business on campus for ${weeks} weeks with ${startingCash} of pretend money. The goal is to finish with more than you started. Every rupee you spend is tracked.`,
    },
    {
      title: 'Moving around',
      body: touch
        ? 'Tap anywhere on the map to walk there. Tap a building to walk in.'
        : 'Click anywhere on the map to walk there, or use WASD or the arrow keys. Press E at a door to go in.',
      spot: 'map',
    },
    {
      title: 'Follow the gold line',
      body: 'The dotted gold line always leads to your next step. This card tells you what to do there and why it matters.',
      spot: 'goal',
    },
    {
      title: 'Watch your money',
      body: 'Wallet is cash you can spend now. Bills per week leave your wallet every week, even if nobody buys. Tap any number up here to see what it means.',
      spot: 'stats',
    },
    {
      title: 'Think before you pay',
      body: 'Every purchase shows a spend check first: the cost, what it adds to your weekly bills, and whether it is likely to pay off. Walking away is always allowed.',
    },
    {
      title: 'Good, risky or bad',
      body: 'After every buy, skip and week, the game tells you whether it was a good, risky or bad decision, with a line from a classic business book by Franklin, Barnum, Adam Smith or Kautilya explaining why.',
    },
    {
      title: 'Places at the bottom',
      body: `Each card at the bottom is a place in town, with its cheapest price on the gold strip. ${touch ? 'Tap' : 'Click'} a card to walk there. The card marked Next is your next step.`,
      spot: 'dock',
    },
    {
      title: 'The campus opens up as you grow',
      body: 'Buildings with a padlock are closed for now. Equipment opens once you rent a spot, the supplier once you have equipment, and ads, staff and the bank after your first week.',
      spot: 'map',
    },
  ]
}
