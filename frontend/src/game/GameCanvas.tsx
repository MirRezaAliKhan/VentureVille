import { useEffect, useRef } from 'react'
import { useLatest } from './useLatest'
import {
  BUILDINGS,
  LOOKS,
  PLAYER_LOOK,
  STALL,
  TILE,
  WORLD_H,
  WORLD_W,
  drawMarker,
  drawPerson,
  drawStall,
  drawStatic,
  drawWayline,
  tileAt,
  tileCenter,
} from './world'
import {
  FLOAT_LIFE,
  createTownSim,
  placeAtTile,
  type GameViewProps,
  type Walker,
} from './sim'

export type { CanvasApi, GameTarget, GameViewProps, WeekCallbacks } from './sim'

/** Below this fit-to-screen zoom (phones) the camera zooms in to FOLLOW_SCALE and follows the player. */
const MIN_FIT = 0.5
const FOLLOW_SCALE = 0.72

const easeOut = (t: number) => 1 - (1 - t) ** 3

export function GameCanvas(props: GameViewProps) {
  const { apiRef } = props
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const latest = useLatest(props)

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const ctx = canvas.getContext('2d')

    const sim = createTownSim({
      paused: () => latest.current.paused,
      locked: () => latest.current.locked,
      interact: (t) => latest.current.onInteract(t),
      onLocked: (id) => latest.current.onLocked(id),
      onNear: (t) => latest.current.onNear(t),
    })
    const player = sim.player

    let scale = 1
    let dpr = 1
    let viewW = WORLD_W
    let viewH = WORLD_H
    let camX = 0
    let camY = 0
    let staticLayer: HTMLCanvasElement | null = null
    let staticKey = ''

    const renderStatic = () => {
      staticKey = [...latest.current.locked].sort().join(',')
      staticLayer = document.createElement('canvas')
      staticLayer.width = Math.ceil(WORLD_W * scale * dpr)
      staticLayer.height = Math.ceil(WORLD_H * scale * dpr)
      const sctx = staticLayer.getContext('2d')
      if (sctx) {
        sctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0)
        sctx.imageSmoothingEnabled = false
        drawStatic(sctx, latest.current.locked)
      }
    }

    const clampCam = () => {
      camX = Math.max(0, Math.min(WORLD_W - viewW, camX))
      camY = Math.max(0, Math.min(WORLD_H - viewH, camY))
    }

    const resize = () => {
      const w = wrap.clientWidth || WORLD_W
      const h = wrap.clientHeight || WORLD_H
      const fit = Math.min(w / WORLD_W, h / WORLD_H)
      scale = fit >= MIN_FIT ? fit : Math.min(FOLLOW_SCALE, Math.max(w / WORLD_W, h / WORLD_H))
      dpr = Math.min(3, window.devicePixelRatio || 1)
      const cssW = Math.floor(Math.min(WORLD_W * scale, w))
      const cssH = Math.floor(Math.min(WORLD_H * scale, h))
      viewW = cssW / scale
      viewH = cssH / scale
      canvas.style.width = `${cssW}px`
      canvas.style.height = `${cssH}px`
      canvas.width = Math.floor(cssW * dpr)
      canvas.height = Math.floor(cssH * dpr)
      camX = player.x - viewW / 2
      camY = player.y - viewH / 2
      clampCam()
      renderStatic()
    }
    resize()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    ro?.observe(wrap)
    window.addEventListener('resize', resize)

    apiRef.current = sim.api

    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return
      if (sim.keyDown(e.key)) e.preventDefault()
    }
    const onKeyUp = (e: KeyboardEvent) => sim.keyUp(e.key)
    const onBlur = () => sim.clearKeys()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)

    const onClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      const wx = camX + ((e.clientX - rect.left) / rect.width) * viewW
      const wy = camY + ((e.clientY - rect.top) / rect.height) * viewH
      const t = tileAt(wx, wy)
      sim.tap(placeAtTile(t), t)
    }
    canvas.addEventListener('click', onClick)

    let last = performance.now()
    let raf = 0

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      sim.tick(dt, now)
      const week = sim.week
      const near = sim.near
      const { paused, locked, objective, game: g } = latest.current

      const focus = week ? tileCenter({ x: 16, y: 9 }) : player
      const k = 1 - Math.exp(-dt * 7)
      camX += (focus.x - viewW / 2 - camX) * k
      camY += (focus.y - viewH / 2 - camY) * k
      clampCam()

      const curKey = [...locked].sort().join(',')
      if (curKey !== staticKey) renderStatic()

      if (ctx && staticLayer) {
        const px = scale * dpr
        const sx = Math.round(camX * px)
        const sy = Math.round(camY * px)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(staticLayer, sx, sy, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height)
        ctx.setTransform(px, 0, 0, px, -sx, -sy)
        drawStall(
          ctx,
          {
            hasSpot: !!g?.state.spot,
            equipment: g?.state.equipment ?? null,
            stock: g?.state.stock ?? 0,
            archetype: g?.archetype.id ?? 'chai_cart',
            name: g?.state.startup_name ?? '',
            helpers: g?.state.helpers ?? 0,
            open: !!week,
          },
          now,
        )

        const showGuide = !!g && !week && !paused && objective !== null && near !== objective
        if (showGuide && objective) {
          drawWayline(ctx, [{ x: player.x, y: player.y }, ...sim.wayline(objective)], now)
        }

        if (near && !paused) {
          const isLocked = near !== 'stall' && locked.has(near)
          ctx.strokeStyle = isLocked ? '#e0705f' : '#f2c94c'
          ctx.lineWidth = 2
          if (near === 'stall') {
            ctx.strokeRect(STALL.x * TILE - 2, STALL.y * TILE - 2, STALL.w * TILE + 4, STALL.h * TILE + 4)
          } else {
            const b = BUILDINGS.find((x) => x.id === near)!
            ctx.strokeRect(b.door.x * TILE + 5, (b.y + b.h) * TILE - 32, 22, 30)
          }
        }

        const people: Array<{ w: Walker; carrying?: boolean }> = [
          ...sim.ambient.map((w) => ({ w })),
          ...sim.customers.map((w) => ({ w, carrying: w.served && w.outcome === 'sold' })),
        ]
        if (week) {
          const v = tileCenter({ x: 16, y: 8 })
          drawPerson(ctx, v.x, v.y + 6, 'down', 0, PLAYER_LOOK, false, px)
          for (let i = 0; i < Math.min(2, g?.state.helpers ?? 0); i++) {
            drawPerson(ctx, v.x + (i ? 26 : -26), v.y + 6, 'down', 0, LOOKS[(i + 3) % LOOKS.length], false, px)
          }
        } else {
          people.push({ w: player })
        }
        people.sort((a, b) => a.w.y - b.w.y)
        for (const p of people) {
          const step = p.w.stepT > 0 ? Math.floor(p.w.stepT * 8) + 1 : 0
          drawPerson(ctx, p.w.x, p.w.y, p.w.facing, step, p.w.look, p.carrying, px)
        }

        if (showGuide && objective) {
          if (objective === 'stall') drawMarker(ctx, (STALL.x + STALL.w / 2) * TILE, STALL.y * TILE - 4, now)
          else {
            const b = BUILDINGS.find((x) => x.id === objective)
            if (b) drawMarker(ctx, b.door.x * TILE + TILE / 2, (b.y + b.h) * TILE - 34, now)
          }
        }

        ctx.font = 'bold 11px ui-monospace, Menlo, Consolas, monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        for (const f of sim.floats) {
          const p = f.t / FLOAT_LIFE
          const y = f.y - easeOut(p) * 26
          ctx.globalAlpha = p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35
          const tw = ctx.measureText(f.text).width + (f.coin ? 20 : 10)
          ctx.fillStyle = 'rgba(255,255,255,0.94)'
          ctx.fillRect(f.x - tw / 2, y - 8, tw, 16)
          if (f.coin) {
            ctx.fillStyle = '#e2b33c'
            ctx.beginPath()
            ctx.arc(f.x - tw / 2 + 8, y, 4.5, 0, Math.PI * 2)
            ctx.fill()
            ctx.fillStyle = '#b8862a'
            ctx.fillRect(f.x - tw / 2 + 7, y - 2, 2, 4)
          }
          ctx.fillStyle = f.color
          ctx.fillText(f.text, f.x + (f.coin ? 5 : 0), y + 0.5)
          ctx.globalAlpha = 1
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      ro?.disconnect()
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      canvas.removeEventListener('click', onClick)
      apiRef.current = null
    }
  }, [apiRef, latest])

  return (
    <div className="gm-stage" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="gm-canvas"
        aria-label="Campus map. Tap or click to walk. Arrow keys or WASD also work, E to go in."
      />
    </div>
  )
}
