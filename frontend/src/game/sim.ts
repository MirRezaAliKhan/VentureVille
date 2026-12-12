import type { MutableRefObject } from 'react'
import type { TycoonGame, TycoonPlaceId, TycoonWeekReport } from '../types'
import {
  BUILDINGS,
  COLS,
  LOOKS,
  PATH_TILES,
  PLAYER_LOOK,
  PLAYER_START,
  STALL,
  STALL_FRONT,
  TILE,
  blocked,
  distanceField,
  findPath,
  followField,
  inRect,
  nearestWalkable,
  smoothPath,
  tileAt,
  tileCenter,
  type Facing,
  type Look,
  type Pt,
} from './world'

export type GameTarget = TycoonPlaceId | 'stall'

export interface WeekCallbacks {
  onDay: (index: number) => void
  onDone: () => void
}

export interface CanvasApi {
  walkTo: (target: GameTarget) => void
  runWeek: (report: TycoonWeekReport, cb: WeekCallbacks) => void
  skipWeek: () => void
}

export interface Walker {
  x: number
  y: number
  /** World-space waypoints. */
  path: Pt[]
  facing: Facing
  stepT: number
  look: Look
  speed: number
  v: number
  wait: number
  outcome?: 'sold' | 'missed'
  served?: boolean
  gone?: boolean
}

export interface FloatText {
  x: number
  y: number
  text: string
  color: string
  coin: boolean
  t: number
}

export interface WeekRun {
  report: TycoonWeekReport
  cb: WeekCallbacks
  start: number
  schedule: Array<{ at: number; outcome: 'sold' | 'missed' }>
  dayShown: number
  missLabel: string
}

export interface GameViewProps {
  game: TycoonGame | null
  paused: boolean
  apiRef: MutableRefObject<CanvasApi | null>
  locked: ReadonlySet<TycoonPlaceId>
  objective: GameTarget | null
  onInteract: (target: GameTarget) => void
  onLocked: (id: TycoonPlaceId) => void
  onNear: (target: GameTarget | null) => void
}

export interface SimHooks {
  paused: () => boolean
  locked: () => ReadonlySet<TycoonPlaceId>
  interact: (target: GameTarget) => void
  onLocked: (id: TycoonPlaceId) => void
  onNear: (target: GameTarget | null) => void
}

export const DAY_MS = 1250
export const FLOAT_LIFE = 1.3
const PLAYER_SPEED = 130
const MOVE_KEYS = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd']

const STALL_ZONE = { x: STALL.x - 1, y: STALL.y - 1, w: STALL.w + 2, h: STALL.h + 2 }

function zoneFor(id: TycoonPlaceId) {
  const b = BUILDINGS.find((x) => x.id === id)!
  return { x: b.door.x - 1, y: b.door.y, w: 3, h: 1 }
}

export function targetTile(target: GameTarget): Pt {
  if (target === 'stall') return STALL_FRONT
  return BUILDINGS.find((b) => b.id === target)!.door
}

const toStall = distanceField([STALL_FRONT])
const doorTiles = BUILDINGS.map((b) => b.door)
const spawnTiles = PATH_TILES.filter((t) => {
  const d = toStall[t.y * COLS + t.x]
  return d >= 4 && d <= 10
}).concat(doorTiles)
const QUEUE_SLOTS = [0, -14, 14, -26, 26, -7, 7, -20, 20]

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function facingFrom(dx: number, dy: number, prev: Facing): Facing {
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return prev
  if (Math.abs(dx) > Math.abs(dy) * 1.15) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'down' : 'up'
}

function stepAlong(w: Walker, dt: number): boolean {
  if (w.path.length === 0) {
    w.v = 0
    return false
  }
  const goal = w.path[0]
  const dx = goal.x - w.x
  const dy = goal.y - w.y
  const dist = Math.hypot(dx, dy)
  w.v += (w.speed - w.v) * Math.min(1, dt * 8)
  const last = w.path.length === 1
  const v = last ? Math.min(w.v, Math.max(40, dist * 6)) : w.v
  const move = v * dt
  w.facing = facingFrom(dx, dy, w.facing)
  if (dist <= move || dist < 0.5) {
    w.x = goal.x
    w.y = goal.y
    w.path.shift()
  } else {
    w.x += (dx / dist) * move
    w.y += (dy / dist) * move
  }
  w.stepT += dt * (v / 110)
  return true
}

function routeTo(w: Walker, tile: Pt): Pt[] {
  const from = nearestWalkable(tileAt(w.x, w.y))
  const tiles = findPath(from, tile)
  return smoothPath({ x: w.x, y: w.y }, tiles)
}

/** Renderer-agnostic town: walkers, the week's customer schedule and input handling. */
export function createTownSim(hooks: SimHooks) {
  const player: Walker = {
    x: PLAYER_START.x,
    y: PLAYER_START.y,
    path: [],
    facing: 'down',
    stepT: 0,
    look: PLAYER_LOOK,
    speed: PLAYER_SPEED,
    v: 0,
    wait: 0,
  }
  const ambient: Walker[] = LOOKS.slice(0, 5).map((look) => {
    const c = tileCenter(pick(PATH_TILES))
    return {
      x: c.x,
      y: c.y,
      path: [],
      facing: 'down',
      stepT: 0,
      look,
      speed: 42 + Math.random() * 18,
      v: 0,
      wait: Math.random() * 2,
    }
  })
  const keys = new Set<string>()
  let customers: Walker[] = []
  let floats: FloatText[] = []
  let slot = 0
  let pendingTarget: GameTarget | null = null
  let near: GameTarget | null = null
  let week: WeekRun | null = null

  const isLocked = (t: GameTarget): t is TycoonPlaceId => t !== 'stall' && hooks.locked().has(t)

  const interact = (target: GameTarget) => {
    if (isLocked(target)) hooks.onLocked(target)
    else hooks.interact(target)
  }

  const finishWeek = () => {
    if (!week) return
    const cb = week.cb
    week = null
    customers = []
    floats = []
    cb.onDone()
  }

  const walkTo = (target: GameTarget) => {
    if (isLocked(target)) {
      hooks.onLocked(target)
      return
    }
    player.path = routeTo(player, targetTile(target))
    pendingTarget = target
    if (player.path.length === 0) {
      pendingTarget = null
      interact(target)
    }
  }

  const api: CanvasApi = {
    walkTo,
    runWeek: (report, cb) => {
      const maxCustomers = Math.max(1, ...report.days.map((d) => d.customers))
      const factor = Math.max(1, maxCustomers / 7)
      const schedule: WeekRun['schedule'] = []
      report.days.forEach((d, i) => {
        if (d.closed || d.customers <= 0) return
        const n = Math.max(1, Math.round(d.customers / factor))
        const sold = Math.round((n * d.sold) / d.customers)
        for (let k = 0; k < n; k++) {
          schedule.push({
            at: i * DAY_MS + ((k + Math.random() * 0.6) / n) * DAY_MS * 0.8,
            outcome: k < sold ? 'sold' : 'missed',
          })
        }
      })
      schedule.sort((a, b) => a.at - b.at)
      week = {
        report,
        cb,
        start: performance.now(),
        schedule,
        dayShown: -1,
        missLabel: report.missed_stock >= report.missed_capacity ? 'Sold out' : 'Queue too long',
      }
      const c = tileCenter({ x: 14, y: 9 })
      player.x = c.x
      player.y = c.y
      player.path = []
      player.facing = 'right'
      pendingTarget = null
    },
    skipWeek: finishWeek,
  }

  const moveFree = (dx: number, dy: number) => {
    const half = 6
    const can = (nx: number, ny: number) =>
      !blocked(Math.floor((nx - half) / TILE), Math.floor((ny - 4) / TILE)) &&
      !blocked(Math.floor((nx + half) / TILE), Math.floor((ny - 4) / TILE)) &&
      !blocked(Math.floor((nx - half) / TILE), Math.floor((ny + 2) / TILE)) &&
      !blocked(Math.floor((nx + half) / TILE), Math.floor((ny + 2) / TILE))
    if (dx && can(player.x + dx, player.y)) player.x += dx
    if (dy && can(player.x, player.y + dy)) player.y += dy
  }

  const nearTarget = (): GameTarget | null => {
    const t = tileAt(player.x, player.y)
    if (inRect(t, STALL_ZONE)) return 'stall'
    for (const b of BUILDINGS) if (inRect(t, zoneFor(b.id))) return b.id
    return null
  }

  // wayline cache: recomputed only when the player's tile or the goal changes
  let wayKey = ''
  let wayPts: Pt[] = []
  const wayline = (target: GameTarget): Pt[] => {
    const t = tileAt(player.x, player.y)
    const key = `${t.x},${t.y}>${target}`
    if (key !== wayKey) {
      wayKey = key
      const tiles = findPath(nearestWalkable(t), targetTile(target))
      wayPts = smoothPath({ x: player.x, y: player.y }, tiles)
    }
    return wayPts
  }

  /** A tap on a place (building or stall) or on an empty walkable tile. */
  const tap = (target: GameTarget | null, tile: Pt | null) => {
    if (hooks.paused() || week) return
    if (target) {
      if (isLocked(target)) {
        hooks.onLocked(target)
        return
      }
      if (near === target) {
        interact(target)
        return
      }
      player.path = routeTo(player, targetTile(target))
      pendingTarget = target
    } else if (tile && !blocked(tile.x, tile.y)) {
      player.path = routeTo(player, tile)
      pendingTarget = null
    }
  }

  const keyDown = (key: string): boolean => {
    if (hooks.paused() || week) return false
    const k = key.toLowerCase()
    if (MOVE_KEYS.includes(k)) {
      keys.add(k)
      player.path = []
      pendingTarget = null
      return true
    }
    if ((k === 'e' || k === 'enter' || k === ' ') && near) {
      interact(near)
      return true
    }
    return false
  }

  const tick = (dt: number, now: number) => {
    if (!hooks.paused() && !week) {
      let dx = 0
      let dy = 0
      if (keys.has('arrowleft') || keys.has('a')) dx -= 1
      if (keys.has('arrowright') || keys.has('d')) dx += 1
      if (keys.has('arrowup') || keys.has('w')) dy -= 1
      if (keys.has('arrowdown') || keys.has('s')) dy += 1
      if (dx || dy) {
        const len = Math.hypot(dx, dy)
        player.v += (PLAYER_SPEED - player.v) * Math.min(1, dt * 12)
        moveFree((dx / len) * player.v * dt, (dy / len) * player.v * dt)
        player.facing = facingFrom(dx, dy, player.facing)
        player.stepT += dt
      } else if (player.path.length) {
        stepAlong(player, dt)
        if (player.path.length === 0 && pendingTarget) {
          const tgt = pendingTarget
          pendingTarget = null
          player.facing = 'up'
          interact(tgt)
        }
      } else {
        player.stepT = 0
        player.v = 0
      }
      const n = nearTarget()
      if (n !== near) {
        near = n
        hooks.onNear(n)
      }
    } else if (near !== null) {
      near = null
      hooks.onNear(null)
    }

    for (const w of ambient) {
      if (w.path.length) stepAlong(w, dt)
      else {
        w.stepT = 0
        w.wait -= dt
        if (w.wait <= 0) {
          w.path = routeTo(w, pick(PATH_TILES)).slice(0, 6)
          w.wait = 1.5 + Math.random() * 3
        }
      }
    }

    if (week) {
      const el = now - week.start
      const day = Math.min(6, Math.floor(el / DAY_MS))
      if (day !== week.dayShown) {
        week.dayShown = day
        week.cb.onDay(day)
      }
      while (week.schedule.length && week.schedule[0].at <= el) {
        const s = week.schedule.shift()!
        const from = pick(spawnTiles)
        const c = tileCenter(from)
        const path = smoothPath(c, followField(toStall, from))
        const end = path.pop() ?? c
        path.push({
          x: end.x + QUEUE_SLOTS[slot++ % QUEUE_SLOTS.length],
          y: end.y + (slot % 2) * 3,
        })
        customers.push({
          x: c.x,
          y: c.y,
          path,
          facing: 'down',
          stepT: 0,
          look: pick(LOOKS),
          speed: 95 + Math.random() * 30,
          v: 60,
          wait: 0,
          outcome: s.outcome,
        })
      }
      for (const c of customers) {
        if (c.path.length) {
          stepAlong(c, dt)
          continue
        }
        if (!c.served) {
          c.served = true
          c.facing = 'up'
          c.wait = 0.35
          const price = week.report.price
          floats.push(
            c.outcome === 'sold'
              ? { x: c.x, y: c.y - 30, text: `+₹${Math.round(price)}`, color: '#1f7a35', coin: true, t: 0 }
              : { x: c.x, y: c.y - 30, text: week.missLabel, color: '#b03a2e', coin: false, t: 0 },
          )
          continue
        }
        if (c.wait > 0) {
          c.wait -= dt
          c.stepT = 0
          if (c.wait <= 0) {
            c.path = routeTo(c, pick(doorTiles))
            if (!c.path.length) c.gone = true
          }
          continue
        }
        c.gone = true
      }
      customers = customers.filter((c) => !c.gone)
      if (el > 7 * DAY_MS && week.schedule.length === 0 && customers.length === 0) finishWeek()
      else if (el > 7 * DAY_MS + 6000) finishWeek()
    }
    for (const f of floats) f.t += dt
    floats = floats.filter((f) => f.t < FLOAT_LIFE)
  }

  return {
    player,
    ambient,
    api,
    tick,
    tap,
    keyDown,
    keyUp: (key: string) => keys.delete(key.toLowerCase()),
    clearKeys: () => keys.clear(),
    wayline,
    get customers() {
      return customers
    },
    get floats() {
      return floats
    },
    get week() {
      return week
    },
    get near() {
      return near
    },
  }
}

export type TownSim = ReturnType<typeof createTownSim>

/** Which place a tile belongs to (building body, its door, or the stall). */
export function placeAtTile(t: Pt): GameTarget | null {
  const building = BUILDINGS.find((b) => inRect(t, b) || (t.x === b.door.x && t.y === b.door.y))
  if (building) return building.id
  return inRect(t, STALL) ? 'stall' : null
}
