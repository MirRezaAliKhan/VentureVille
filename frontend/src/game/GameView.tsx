import { Suspense, lazy, useState } from 'react'
import { GameCanvas } from './GameCanvas'
import type { GameViewProps } from './sim'

const GameScene3D = lazy(() => import('./GameScene3D'))

export type MapMode = '3d' | '2d'

const canUseWebGL = (() => {
  let result: boolean | null = null
  return () => {
    if (result !== null) return result
    try {
      if (typeof navigator === 'undefined' || navigator.userAgent.includes('jsdom')) return (result = false)
      const c = document.createElement('canvas')
      result = !!(c.getContext('webgl2') || c.getContext('webgl'))
    } catch {
      result = false
    }
    return result
  }
})()

export function GameView({ mode, ...props }: GameViewProps & { mode: MapMode }) {
  const [failed, setFailed] = useState(false)
  if (mode === '2d' || failed || !canUseWebGL()) return <GameCanvas {...props} />
  return (
    <Suspense
      fallback={
        <div className="gm-stage">
          <div className="g3-loading">Loading the town…</div>
        </div>
      }
    >
      <GameScene3D {...props} onFail={() => setFailed(true)} />
    </Suspense>
  )
}
