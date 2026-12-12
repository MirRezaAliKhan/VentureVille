import type { TycoonPlaceId } from '../types'

export const TILE = 32
export const COLS = 28
export const ROWS = 18
export const WORLD_W = COLS * TILE
export const WORLD_H = ROWS * TILE

export type TileKind = 'grass' | 'path' | 'tree' | 'building' | 'flowers' | 'bench' | 'water' | 'fountain' | 'stall'

export interface Pt {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Building extends Rect {
  id: TycoonPlaceId
  sign: string
  door: Pt
  facing: 'down' | 'up'
  wall: string
  roof: string
  trim: string
}

const STREET_ROWS = [6, 7, 16]

export const BUILDINGS: Building[] = [
  { id: 'wholesale', sign: 'SUPPLIER', x: 2, y: 1, w: 5, h: 5, door: { x: 4, y: 6 }, facing: 'down', wall: '#c9925f', roof: '#8a4e2f', trim: '#5e3320' },
  { id: 'estates', sign: 'RENT A SPOT', x: 8, y: 1, w: 4, h: 5, door: { x: 10, y: 6 }, facing: 'down', wall: '#ddd3bc', roof: '#56698a', trim: '#38465e' },
  { id: 'equipment', sign: 'EQUIPMENT', x: 16, y: 1, w: 4, h: 5, door: { x: 17, y: 6 }, facing: 'down', wall: '#a3adb4', roof: '#4c565e', trim: '#30373d' },
  { id: 'media', sign: 'ADVERTISING', x: 21, y: 1, w: 5, h: 5, door: { x: 23, y: 6 }, facing: 'down', wall: '#e8bb52', roof: '#b0503a', trim: '#7a3426' },
  { id: 'jobs', sign: 'HIRE STAFF', x: 2, y: 11, w: 5, h: 5, door: { x: 4, y: 16 }, facing: 'down', wall: '#bcd1a2', roof: '#5b7d44', trim: '#3d5630' },
  { id: 'office', sign: 'LICENCES', x: 8, y: 11, w: 4, h: 5, door: { x: 10, y: 16 }, facing: 'down', wall: '#e7e2d4', roof: '#7c3a3a', trim: '#552626' },
  { id: 'bank', sign: 'BANK', x: 16, y: 11, w: 4, h: 5, door: { x: 17, y: 16 }, facing: 'down', wall: '#cfd9dd', roof: '#2f4e6e', trim: '#1f344a' },
  { id: 'cafe', sign: 'RESEARCH', x: 21, y: 11, w: 5, h: 5, door: { x: 23, y: 16 }, facing: 'down', wall: '#ebcba8', roof: '#6b4838', trim: '#4a3127' },
]

export const STALL: Rect = { x: 15, y: 8, w: 3, h: 2 }
export const STALL_FRONT: Pt = { x: 16, y: 10 }
export const PLAYER_START: Pt = { x: 13.5 * TILE, y: 9.6 * TILE }

function buildGrid(): TileKind[][] {
  const g: TileKind[][] = Array.from({ length: ROWS }, () => Array<TileKind>(COLS).fill('grass'))
  const set = (x: number, y: number, k: TileKind) => {
    if (x >= 0 && y >= 0 && x < COLS && y < ROWS) g[y][x] = k
  }
  for (let x = 0; x < COLS; x++) {
    set(x, 0, 'tree')
    set(x, ROWS - 1, 'tree')
  }
  for (let y = 0; y < ROWS; y++) {
    if (!STREET_ROWS.includes(y)) {
      set(0, y, 'tree')
      set(COLS - 1, y, 'tree')
    }
  }
  for (const y of STREET_ROWS) for (let x = 0; x < COLS; x++) set(x, y, 'path')
  for (let y = 8; y <= 15; y++) {
    set(1, y, 'path')
    set(13, y, 'path')
    set(14, y, 'path')
    set(26, y, 'path')
  }
  for (const b of BUILDINGS) {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) set(x, y, 'building')
  }
  for (let y = STALL.y; y < STALL.y + STALL.h; y++)
    for (let x = STALL.x; x < STALL.x + STALL.w; x++) set(x, y, 'stall')

  // fountain courtyard between the top buildings
  set(13, 2, 'fountain')
  set(14, 2, 'fountain')
  set(13, 3, 'fountain')
  set(14, 3, 'fountain')
  for (const [x, y] of [[12, 4], [15, 4], [12, 1], [15, 1], [1, 2], [1, 4], [26, 2], [26, 4], [7, 12], [7, 14], [20, 12], [20, 14], [12, 13], [15, 12], [15, 14]])
    set(x, y, 'tree')
  for (const [x, y] of [[12, 11], [12, 15], [15, 11], [7, 11], [20, 11]]) set(x, y, 'flowers')
  for (const [x, y] of [[13, 4], [14, 4], [13, 5], [14, 5], [7, 2], [7, 4], [20, 2], [20, 4]]) set(x, y, 'flowers')

  // left lawn
  for (const [x, y] of [[2, 9], [11, 9]]) set(x, y, 'tree')
  for (const [x, y] of [[5, 9], [8, 9]]) set(x, y, 'bench')
  for (const [x, y] of [[3, 8], [4, 10], [6, 8], [7, 10], [9, 8], [10, 10]]) set(x, y, 'flowers')
  // pond on the right lawn
  for (let y = 8; y <= 10; y++) for (let x = 21; x <= 24; x++) set(x, y, 'water')
  set(20, 9, 'bench')
  set(19, 10, 'flowers')
  set(25, 8, 'flowers')
  return g
}

export const GRID = buildGrid()

const BLOCKING = new Set<TileKind>(['tree', 'building', 'bench', 'water', 'fountain', 'stall'])

export function blocked(tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true
  return BLOCKING.has(GRID[ty][tx])
}

export function tileAt(px: number, py: number): Pt {
  return { x: Math.floor(px / TILE), y: Math.floor(py / TILE) }
}

export function tileCenter(t: Pt): Pt {
  return { x: t.x * TILE + TILE / 2, y: t.y * TILE + TILE / 2 + 6 }
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

/** Breadth-first distance field from the given goal tiles. -1 = unreachable. */
export function distanceField(goals: Pt[]): Int16Array {
  const dist = new Int16Array(COLS * ROWS).fill(-1)
  const queue: number[] = []
  for (const g of goals) {
    if (blocked(g.x, g.y)) continue
    const i = g.y * COLS + g.x
    dist[i] = 0
    queue.push(i)
  }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]
    const x = i % COLS
    const y = (i - x) / COLS
    for (const [dx, dy] of DIRS) {
      const nx = x + dx
      const ny = y + dy
      if (blocked(nx, ny)) continue
      const ni = ny * COLS + nx
      if (dist[ni] !== -1) continue
      dist[ni] = dist[i] + 1
      queue.push(ni)
    }
  }
  return dist
}

export function followField(field: Int16Array, from: Pt): Pt[] {
  const path: Pt[] = []
  let cur = from
  let d = field[cur.y * COLS + cur.x]
  if (d < 0) return path
  while (d > 0) {
    let next: Pt | null = null
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx
      const ny = cur.y + dy
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue
      if (field[ny * COLS + nx] === d - 1) {
        next = { x: nx, y: ny }
        break
      }
    }
    if (!next) break
    path.push(next)
    cur = next
    d -= 1
  }
  return path
}

export function findPath(from: Pt, to: Pt): Pt[] {
  return followField(distanceField([to]), from)
}

export function nearestWalkable(t: Pt): Pt {
  if (!blocked(t.x, t.y)) return t
  for (let r = 1; r < 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (!blocked(t.x + dx, t.y + dy)) return { x: t.x + dx, y: t.y + dy }
      }
    }
  }
  return t
}

/** True when a walker with the given half-width can go straight from a to b (world px). */
export function clearLine(a: Pt, b: Pt, half = 6): boolean {
  const dist = Math.hypot(b.x - a.x, b.y - a.y)
  const n = Math.max(1, Math.ceil(dist / 6))
  for (let i = 0; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n
    const y = a.y + ((b.y - a.y) * i) / n
    for (const [ox, oy] of [[-half, -4], [half, -4], [-half, 2], [half, 2]]) {
      if (blocked(Math.floor((x + ox) / TILE), Math.floor((y + oy) / TILE))) return false
    }
  }
  return true
}

/** Tile path to world waypoints, dropping corners the walker can cut straight across. */
export function smoothPath(from: Pt, tiles: Pt[]): Pt[] {
  const pts = tiles.map(tileCenter)
  if (pts.length < 2) return pts
  const out: Pt[] = []
  let anchor = from
  let i = 0
  while (i < pts.length) {
    let j = pts.length - 1
    while (j > i && !clearLine(anchor, pts[j])) j--
    out.push(pts[j])
    anchor = pts[j]
    i = j + 1
  }
  return out
}

export function inRect(t: Pt, r: Rect): boolean {
  return t.x >= r.x && t.x < r.x + r.w && t.y >= r.y && t.y < r.y + r.h
}

export const PATH_TILES: Pt[] = (() => {
  const out: Pt[] = []
  for (let y = 0; y < ROWS; y++) for (let x = 1; x < COLS - 1; x++) if (GRID[y][x] === 'path') out.push({ x, y })
  return out
})()

/* ------------------------------------------------------------------------ */
/* Drawing                                                                   */
/* ------------------------------------------------------------------------ */

function hash(x: number, y: number): number {
  let h = x * 374761393 + y * 668265263
  h = (h ^ (h >>> 13)) * 1274126177
  return ((h ^ (h >>> 16)) >>> 0) % 1000
}

function drawGrass(ctx: CanvasRenderingContext2D, x: number, y: number, tx: number, ty: number) {
  const h = hash(tx, ty)
  ctx.fillStyle = h % 2 ? '#7cb35b' : '#78af57'
  ctx.fillRect(x, y, TILE, TILE)
  ctx.fillStyle = '#6a9f4b'
  for (let i = 0; i < 3; i++) {
    const bx = x + ((h * (i + 3)) % 28) + 2
    const by = y + ((h * (i + 7)) % 26) + 3
    ctx.fillRect(bx, by, 2, 3)
    ctx.fillRect(bx + 2, by + 1, 1, 2)
  }
}

function drawPath(ctx: CanvasRenderingContext2D, x: number, y: number, tx: number, ty: number) {
  ctx.fillStyle = '#e2d2a6'
  ctx.fillRect(x, y, TILE, TILE)
  ctx.fillStyle = '#d4c292'
  const h = hash(tx, ty)
  ctx.fillRect(x + (h % 20) + 4, y + ((h >> 3) % 20) + 4, 3, 2)
  ctx.fillRect(x + ((h >> 2) % 22) + 3, y + ((h >> 5) % 22) + 6, 2, 2)
  const edge = '#b9a678'
  const isPath = (ax: number, ay: number) => ay >= 0 && ay < ROWS && ax >= 0 && ax < COLS && GRID[ay][ax] === 'path'
  ctx.fillStyle = edge
  if (!isPath(tx, ty - 1)) ctx.fillRect(x, y, TILE, 2)
  if (!isPath(tx, ty + 1)) ctx.fillRect(x, y + TILE - 2, TILE, 2)
  if (!isPath(tx - 1, ty) && tx > 0) ctx.fillRect(x, y, 2, TILE)
  if (!isPath(tx + 1, ty) && tx < COLS - 1) ctx.fillRect(x + TILE - 2, y, 2, TILE)
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, tx: number, ty: number) {
  const h = hash(tx, ty)
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.beginPath()
  ctx.ellipse(x + 16, y + 27, 12, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#6e4a2c'
  ctx.fillRect(x + 13, y + 17, 6, 10)
  ctx.fillStyle = h % 3 === 0 ? '#3b7436' : '#3f7d3a'
  ctx.beginPath()
  ctx.arc(x + 16, y + 12, 12, 0, Math.PI * 2)
  ctx.arc(x + 9, y + 16, 7, 0, Math.PI * 2)
  ctx.arc(x + 23, y + 16, 7, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#57994a'
  ctx.beginPath()
  ctx.arc(x + 12, y + 8, 5, 0, Math.PI * 2)
  ctx.fill()
}

function drawFlowers(ctx: CanvasRenderingContext2D, x: number, y: number, tx: number, ty: number) {
  const h = hash(tx, ty)
  const colors = ['#f2d74e', '#ef8a8a', '#ffffff', '#c99be6']
  for (let i = 0; i < 6; i++) {
    const fx = x + ((h * (i + 1) * 7) % 26) + 3
    const fy = y + ((h * (i + 2) * 5) % 24) + 4
    ctx.fillStyle = '#4f8a3f'
    ctx.fillRect(fx + 1, fy + 2, 1, 3)
    ctx.fillStyle = colors[(h + i) % colors.length]
    ctx.fillRect(fx, fy, 3, 3)
  }
}

function drawBench(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.15)'
  ctx.fillRect(x + 4, y + 22, 24, 4)
  ctx.fillStyle = '#5b4030'
  ctx.fillRect(x + 6, y + 18, 2, 6)
  ctx.fillRect(x + 24, y + 18, 2, 6)
  ctx.fillStyle = '#9b6b45'
  ctx.fillRect(x + 4, y + 10, 24, 4)
  ctx.fillRect(x + 4, y + 16, 24, 4)
}

function drawWater(ctx: CanvasRenderingContext2D, x: number, y: number, tx: number, ty: number) {
  ctx.fillStyle = '#5aa5d4'
  ctx.fillRect(x, y, TILE, TILE)
  ctx.fillStyle = '#7fbde2'
  const h = hash(tx, ty)
  ctx.fillRect(x + (h % 16) + 4, y + 8, 8, 2)
  ctx.fillRect(x + ((h >> 3) % 14) + 6, y + 20, 6, 2)
  const isWater = (ax: number, ay: number) => GRID[ay]?.[ax] === 'water'
  ctx.fillStyle = '#3d84b5'
  if (!isWater(tx, ty - 1)) ctx.fillRect(x, y, TILE, 3)
  if (!isWater(tx, ty + 1)) ctx.fillRect(x, y + TILE - 3, TILE, 3)
  if (!isWater(tx - 1, ty)) ctx.fillRect(x, y, 3, TILE)
  if (!isWater(tx + 1, ty)) ctx.fillRect(x + TILE - 3, y, 3, TILE)
}

function drawFountain(ctx: CanvasRenderingContext2D) {
  const x = 13 * TILE
  const y = 2 * TILE
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.beginPath()
  ctx.ellipse(x + 32, y + 58, 30, 7, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#a9a9a3'
  ctx.beginPath()
  ctx.ellipse(x + 32, y + 36, 30, 22, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#5aa5d4'
  ctx.beginPath()
  ctx.ellipse(x + 32, y + 34, 24, 16, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#8b8b85'
  ctx.fillRect(x + 28, y + 16, 8, 20)
  ctx.fillStyle = '#bfe0f2'
  ctx.fillRect(x + 30, y + 10, 4, 8)
  ctx.fillRect(x + 24, y + 14, 3, 3)
  ctx.fillRect(x + 37, y + 14, 3, 3)
}

function drawBuilding(ctx: CanvasRenderingContext2D, b: Building) {
  const x = b.x * TILE
  const y = b.y * TILE
  const w = b.w * TILE
  const h = b.h * TILE
  const roofH = Math.round(h * 0.42)
  const wallTop = y + roofH
  const wallH = h - roofH

  ctx.fillStyle = 'rgba(0,0,0,0.2)'
  ctx.fillRect(x + 6, y + h - 4, w - 2, 8)

  // walls
  ctx.fillStyle = b.wall
  ctx.fillRect(x + 2, wallTop, w - 4, wallH - 2)
  ctx.fillStyle = 'rgba(0,0,0,0.08)'
  for (let ly = wallTop + 8; ly < y + h - 4; ly += 8) ctx.fillRect(x + 2, ly, w - 4, 1)
  ctx.fillStyle = b.trim
  ctx.fillRect(x + 2, y + h - 4, w - 4, 2)

  // roof
  ctx.fillStyle = b.roof
  ctx.fillRect(x, y + 4, w, roofH)
  ctx.fillStyle = 'rgba(0,0,0,0.15)'
  for (let ry = y + 10; ry < y + 4 + roofH; ry += 7) ctx.fillRect(x, ry, w, 2)
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.fillRect(x, y + 4, w, 3)
  ctx.fillStyle = b.trim
  ctx.fillRect(x - 2, y + 2 + roofH, w + 4, 4)

  // windows
  const doorX = b.door.x * TILE
  const winY = wallTop + 12
  for (let wx = x + 10; wx + 16 < x + w - 6; wx += 26) {
    if (wx + 16 > doorX - 2 && wx < doorX + TILE + 2) continue
    ctx.fillStyle = b.trim
    ctx.fillRect(wx - 1, winY - 1, 18, 16)
    ctx.fillStyle = '#bfe1f0'
    ctx.fillRect(wx + 1, winY + 1, 14, 12)
    ctx.fillStyle = '#e8f6fc'
    ctx.fillRect(wx + 2, winY + 2, 4, 4)
    ctx.fillStyle = b.trim
    ctx.fillRect(wx + 7, winY + 1, 2, 12)
  }

  // door
  const dW = 18
  const dH = 24
  const dX = doorX + (TILE - dW) / 2
  const dY = y + h - 4 - dH
  ctx.fillStyle = b.trim
  ctx.fillRect(dX - 2, dY - 2, dW + 4, dH + 2)
  ctx.fillStyle = '#7a5234'
  ctx.fillRect(dX, dY, dW, dH)
  ctx.fillStyle = '#5e3e27'
  ctx.fillRect(dX + dW / 2 - 1, dY, 2, dH)
  ctx.fillStyle = '#e7c35a'
  ctx.fillRect(dX + dW - 5, dY + dH / 2, 2, 2)

  // awnings on shops
  if (b.id === 'cafe' || b.id === 'media' || b.id === 'wholesale') {
    const aw = b.id === 'cafe' ? ['#c0533f', '#f4ead8'] : b.id === 'media' ? ['#2f6f9e', '#f4ead8'] : ['#4f7d3f', '#f4ead8']
    const ay = dY - 10
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = aw[i % 2]
      ctx.fillRect(dX - 9 + i * 6, ay, 6, 7)
    }
  }

  drawSign(ctx, b)
}

function drawSign(ctx: CanvasRenderingContext2D, b: Building, ink = '#2a2a2a', paper = '#f6efdc') {
  const x = b.x * TILE
  const w = b.w * TILE
  const roofH = Math.round(b.h * TILE * 0.42)
  ctx.font = 'bold 9px ui-monospace, Menlo, Consolas, monospace'
  const sw = Math.ceil(ctx.measureText(b.sign).width) + 12
  const sx = Math.round(x + w / 2 - sw / 2)
  const sy = b.y * TILE + roofH - 8
  ctx.fillStyle = b.trim
  ctx.fillRect(sx - 1, sy - 1, sw + 2, 15)
  ctx.fillStyle = paper
  ctx.fillRect(sx, sy, sw, 13)
  ctx.fillStyle = ink
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillText(b.sign, sx + sw / 2, sy + 7)
}

function drawLocked(ctx: CanvasRenderingContext2D, b: Building) {
  const x = b.x * TILE
  const y = b.y * TILE
  const w = b.w * TILE
  const h = b.h * TILE
  ctx.fillStyle = 'rgba(38, 44, 48, 0.62)'
  ctx.fillRect(x - 2, y + 2, w + 4, h + 2)
  drawSign(ctx, b, '#6d6d6d', '#cfcac0')

  // construction barrier across the door
  const bx = b.door.x * TILE - 10
  const by = y + h - 14
  const bw = TILE + 20
  ctx.fillStyle = '#3a3a3a'
  ctx.fillRect(bx + 2, by + 6, 3, 10)
  ctx.fillRect(bx + bw - 5, by + 6, 3, 10)
  ctx.save()
  ctx.beginPath()
  ctx.rect(bx, by, bw, 7)
  ctx.clip()
  for (let i = -8; i < bw + 8; i += 8) {
    ctx.fillStyle = (i / 8) % 2 === 0 ? '#e5b628' : '#2a2a2a'
    ctx.beginPath()
    ctx.moveTo(bx + i, by + 7)
    ctx.lineTo(bx + i + 4, by)
    ctx.lineTo(bx + i + 8, by)
    ctx.lineTo(bx + i + 4, by + 7)
    ctx.fill()
  }
  ctx.restore()

  // padlock
  const lx = x + w / 2
  const ly = y + h * 0.66
  ctx.fillStyle = '#1d2124'
  ctx.fillRect(lx - 10, ly - 4, 20, 17)
  ctx.strokeStyle = '#1d2124'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(lx, ly - 4, 6, Math.PI, 0)
  ctx.stroke()
  ctx.fillStyle = '#d9d3c4'
  ctx.fillRect(lx - 8, ly - 2, 16, 13)
  ctx.strokeStyle = '#d9d3c4'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(lx, ly - 4, 5, Math.PI, 0)
  ctx.stroke()
  ctx.fillStyle = '#1d2124'
  ctx.fillRect(lx - 1, ly + 2, 2, 5)
}

export function drawStatic(ctx: CanvasRenderingContext2D, locked: ReadonlySet<string> = new Set()) {
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const x = tx * TILE
      const y = ty * TILE
      const k = GRID[ty][tx]
      if (k === 'path') drawPath(ctx, x, y, tx, ty)
      else if (k === 'water') drawWater(ctx, x, y, tx, ty)
      else drawGrass(ctx, x, y, tx, ty)
    }
  }
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const x = tx * TILE
      const y = ty * TILE
      const k = GRID[ty][tx]
      if (k === 'flowers') drawFlowers(ctx, x, y, tx, ty)
      else if (k === 'bench') drawBench(ctx, x, y)
    }
  }
  drawFountain(ctx)
  for (const b of BUILDINGS) {
    drawBuilding(ctx, b)
    if (locked.has(b.id)) drawLocked(ctx, b)
  }
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      if (GRID[ty][tx] === 'tree') drawTree(ctx, tx * TILE, ty * TILE, tx, ty)
    }
  }
}

/* Characters ------------------------------------------------------------- */

export type Facing = 'down' | 'up' | 'left' | 'right'

export interface Look {
  skin: string
  hair: string
  shirt: string
  pants: string
}

export const LOOKS: Look[] = [
  { skin: '#c68a5c', hair: '#2a1d17', shirt: '#d9534f', pants: '#34495e' },
  { skin: '#e0ac7e', hair: '#3b2a20', shirt: '#4a90c2', pants: '#2c3e50' },
  { skin: '#8d5a3b', hair: '#151010', shirt: '#f0c24b', pants: '#3e4a3d' },
  { skin: '#d79b6d', hair: '#5a3a24', shirt: '#9b6bc9', pants: '#2f3640' },
  { skin: '#b97a50', hair: '#1d1612', shirt: '#ffffff', pants: '#40739e' },
  { skin: '#e6b48c', hair: '#6b4226', shirt: '#e67e22', pants: '#273c75' },
]

export const PLAYER_LOOK: Look = { skin: '#c98b5e', hair: '#1e1612', shirt: '#1c8a68', pants: '#2b3a4a' }

export function drawPerson(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: Facing,
  step: number,
  look: Look,
  carrying = false,
  snap = 1,
) {
  const px = Math.round(x * snap) / snap
  const ground = Math.round(y * snap) / snap
  const swing = step === 0 ? 0 : step % 2 ? 1 : -1
  ctx.fillStyle = 'rgba(0,0,0,0.2)'
  ctx.beginPath()
  ctx.ellipse(px, ground, 7, 3, 0, 0, Math.PI * 2)
  ctx.fill()
  const py = ground - (step !== 0 && step % 2 === 0 ? 1 : 0)

  // legs
  ctx.fillStyle = look.pants
  ctx.fillRect(px - 4, py - 7 - (swing > 0 ? 1 : 0), 3, 7)
  ctx.fillRect(px + 1, py - 7 - (swing < 0 ? 1 : 0), 3, 7)
  ctx.fillStyle = '#2b2b2b'
  ctx.fillRect(px - 4, py - 1 - (swing > 0 ? 1 : 0), 3, 1)
  ctx.fillRect(px + 1, py - 1 - (swing < 0 ? 1 : 0), 3, 1)

  // body
  ctx.fillStyle = look.shirt
  ctx.fillRect(px - 5, py - 15, 10, 9)
  ctx.fillStyle = 'rgba(0,0,0,0.12)'
  ctx.fillRect(px - 5, py - 7, 10, 1)

  // arms
  ctx.fillStyle = look.shirt
  if (facing === 'left' || facing === 'right') {
    ctx.fillRect(px - 1 + swing, py - 14, 3, 6)
    ctx.fillStyle = look.skin
    ctx.fillRect(px - 1 + swing, py - 9, 3, 2)
  } else {
    ctx.fillRect(px - 7, py - 14 + swing, 2, 6)
    ctx.fillRect(px + 5, py - 14 - swing, 2, 6)
    ctx.fillStyle = look.skin
    ctx.fillRect(px - 7, py - 9 + swing, 2, 2)
    ctx.fillRect(px + 5, py - 9 - swing, 2, 2)
  }

  if (carrying) {
    ctx.fillStyle = '#c99a5b'
    ctx.fillRect(px - 4, py - 13, 8, 6)
  }

  // head
  ctx.fillStyle = look.skin
  ctx.fillRect(px - 5, py - 24, 10, 9)
  ctx.fillStyle = look.hair
  if (facing === 'up') {
    ctx.fillRect(px - 5, py - 25, 10, 8)
  } else {
    ctx.fillRect(px - 5, py - 25, 10, 3)
    if (facing === 'left') ctx.fillRect(px + 2, py - 23, 3, 4)
    else if (facing === 'right') ctx.fillRect(px - 5, py - 23, 3, 4)
    else {
      ctx.fillRect(px - 5, py - 23, 1, 3)
      ctx.fillRect(px + 4, py - 23, 1, 3)
    }
    ctx.fillStyle = '#1a1a1a'
    if (facing === 'down') {
      ctx.fillRect(px - 3, py - 20, 1, 2)
      ctx.fillRect(px + 2, py - 20, 1, 2)
    } else if (facing === 'left') {
      ctx.fillRect(px - 3, py - 20, 1, 2)
    } else {
      ctx.fillRect(px + 2, py - 20, 1, 2)
    }
  }
}

/* Stall ------------------------------------------------------------------ */

export interface StallLook {
  hasSpot: boolean
  equipment: string | null
  stock: number
  archetype: string
  name: string
  helpers: number
  open: boolean
}

export const AWNING: Record<string, [string, string]> = {
  chai_cart: ['#c0533f', '#f6ecd6'],
  merch_studio: ['#2f6f9e', '#f6ecd6'],
  phone_kiosk: ['#3d3d3d', '#f2c94c'],
}

export function drawStall(ctx: CanvasRenderingContext2D, s: StallLook, t: number) {
  const x = STALL.x * TILE
  const y = STALL.y * TILE
  const w = STALL.w * TILE
  const h = STALL.h * TILE

  if (!s.hasSpot) {
    ctx.fillStyle = '#a88a5a'
    for (const [sx, sy] of [[4, 6], [w - 8, 6], [4, h - 8], [w - 8, h - 8]]) ctx.fillRect(x + sx, y + sy, 4, 8)
    ctx.strokeStyle = '#efe6cf'
    ctx.setLineDash([3, 3])
    ctx.strokeRect(x + 6, y + 10, w - 12, h - 14)
    ctx.setLineDash([])
    ctx.fillStyle = '#6b4a2f'
    ctx.fillRect(x + w / 2 - 1, y + 18, 3, 22)
    ctx.fillStyle = '#f6efdc'
    ctx.fillRect(x + w / 2 - 30, y + 8, 60, 16)
    ctx.fillStyle = '#2a2a2a'
    ctx.font = 'bold 8px ui-monospace, Menlo, Consolas, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('FOR LEASE', x + w / 2, y + 16)
    return
  }

  if (!s.equipment) {
    ctx.fillStyle = '#8fa7b5'
    ctx.fillRect(x + 10, y + 14, w - 20, h - 22)
    ctx.fillStyle = '#7690a0'
    ctx.fillRect(x + 10, y + h - 12, w - 20, 4)
    ctx.fillStyle = '#f6efdc'
    ctx.fillRect(x + w / 2 - 28, y + 22, 56, 14)
    ctx.fillStyle = '#2a2a2a'
    ctx.font = 'bold 8px ui-monospace, Menlo, Consolas, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('YOUR SPOT', x + w / 2, y + 29)
    return
  }

  const [a1, a2] = AWNING[s.archetype] ?? AWNING.chai_cart
  const body = s.equipment === 'pro' ? '#9aa4ab' : s.equipment === 'basic' ? '#b98552' : '#8f6d4d'

  ctx.fillStyle = 'rgba(0,0,0,0.2)'
  ctx.fillRect(x + 6, y + h - 4, w - 8, 6)

  // poles
  ctx.fillStyle = '#5a4535'
  ctx.fillRect(x + 6, y + 8, 3, h - 10)
  ctx.fillRect(x + w - 9, y + 8, 3, h - 10)

  // counter
  ctx.fillStyle = body
  ctx.fillRect(x + 4, y + 30, w - 8, h - 32)
  ctx.fillStyle = 'rgba(0,0,0,0.15)'
  ctx.fillRect(x + 4, y + 30, w - 8, 3)
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  for (let i = x + 12; i < x + w - 8; i += 14) ctx.fillRect(i, y + 36, 1, h - 40)
  if (s.equipment === 'secondhand') {
    ctx.fillStyle = '#6d5139'
    ctx.fillRect(x + 20, y + 40, 8, 2)
    ctx.fillRect(x + 60, y + 46, 10, 2)
  }

  // goods on the counter
  const shown = Math.min(7, Math.ceil(s.stock / 10))
  for (let i = 0; i < shown; i++) {
    const gx = x + 12 + i * 11
    if (s.archetype === 'chai_cart') {
      ctx.fillStyle = '#f4f1ea'
      ctx.fillRect(gx, y + 23, 6, 7)
      ctx.fillStyle = '#b5703b'
      ctx.fillRect(gx + 1, y + 24, 4, 2)
    } else if (s.archetype === 'merch_studio') {
      ctx.fillStyle = ['#d9534f', '#4a90c2', '#f0c24b', '#222'][i % 4]
      ctx.fillRect(gx, y + 22, 8, 8)
      ctx.fillRect(gx - 2, y + 22, 12, 3)
    } else {
      ctx.fillStyle = ['#222', '#e8e8e8', '#4a90c2'][i % 3]
      ctx.fillRect(gx + 1, y + 21, 5, 9)
      ctx.fillStyle = '#7fc8e8'
      ctx.fillRect(gx + 2, y + 22, 3, 5)
    }
  }
  if (s.archetype === 'chai_cart') {
    ctx.fillStyle = '#4a4a4a'
    ctx.fillRect(x + w - 26, y + 18, 14, 12)
    ctx.fillStyle = '#7a7a7a'
    ctx.fillRect(x + w - 24, y + 14, 10, 5)
    if (s.open) {
      const puff = Math.sin(t / 300) * 2
      ctx.fillStyle = 'rgba(255,255,255,0.7)'
      ctx.fillRect(x + w - 20, y + 6 + puff, 3, 3)
      ctx.fillRect(x + w - 17, y + 1 - puff, 3, 3)
    }
  }

  // awning
  const stripes = 8
  const sw = (w + 8) / stripes
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? a2 : a1
    ctx.fillRect(x - 4 + i * sw, y + 2, sw + 0.5, 12)
    ctx.beginPath()
    ctx.arc(x - 4 + i * sw + sw / 2, y + 14, sw / 2, 0, Math.PI)
    ctx.fill()
  }

  // name board
  ctx.font = 'bold 8px ui-monospace, Menlo, Consolas, monospace'
  const label = s.name.length > 16 ? `${s.name.slice(0, 15)}…` : s.name
  const tw = Math.ceil(ctx.measureText(label.toUpperCase()).width) + 10
  ctx.fillStyle = '#2f2a24'
  ctx.fillRect(x + w / 2 - tw / 2 - 1, y + h - 15, tw + 2, 13)
  ctx.fillStyle = '#f6efdc'
  ctx.fillRect(x + w / 2 - tw / 2, y + h - 14, tw, 11)
  ctx.fillStyle = '#2a2a2a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label.toUpperCase(), x + w / 2, y + h - 8)
}

/** Bobbing arrow pointing down at (x, y). */
export function drawMarker(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const by = y - 6 + Math.sin(t / 260) * 3
  ctx.fillStyle = '#2a2a2a'
  ctx.beginPath()
  ctx.moveTo(x - 10, by - 12)
  ctx.lineTo(x + 10, by - 12)
  ctx.lineTo(x + 10, by - 3)
  ctx.lineTo(x + 3, by - 3)
  ctx.lineTo(x, by + 2)
  ctx.lineTo(x - 3, by - 3)
  ctx.lineTo(x - 10, by - 3)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#f2c94c'
  ctx.beginPath()
  ctx.moveTo(x - 8, by - 10)
  ctx.lineTo(x + 8, by - 10)
  ctx.lineTo(x + 8, by - 5)
  ctx.lineTo(x + 2, by - 5)
  ctx.lineTo(x, by - 1)
  ctx.lineTo(x - 2, by - 5)
  ctx.lineTo(x - 8, by - 5)
  ctx.closePath()
  ctx.fill()
}

/** Dotted guide line through the given world points, marching toward the end. */
export function drawWayline(ctx: CanvasRenderingContext2D, pts: Pt[], t: number) {
  if (pts.length < 2) return
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y - 2)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y - 2)
  ctx.strokeStyle = 'rgba(30, 26, 12, 0.35)'
  ctx.lineWidth = 6
  ctx.setLineDash([2, 10])
  ctx.lineDashOffset = -t / 40
  ctx.stroke()
  ctx.strokeStyle = '#f2c94c'
  ctx.lineWidth = 3.5
  ctx.stroke()
  ctx.restore()

  const end = pts[pts.length - 1]
  const pulse = (t / 900) % 1
  ctx.strokeStyle = `rgba(242, 201, 76, ${0.9 * (1 - pulse)})`
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.ellipse(end.x, end.y, 6 + pulse * 10, 3 + pulse * 5, 0, 0, Math.PI * 2)
  ctx.stroke()
}
