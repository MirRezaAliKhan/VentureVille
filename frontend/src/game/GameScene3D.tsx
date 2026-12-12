import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { Lock } from 'lucide-react'
import {
  AWNING,
  BUILDINGS,
  COLS,
  GRID,
  LOOKS,
  PLAYER_LOOK,
  ROWS,
  STALL,
  STALL_FRONT,
  TILE,
  type Building,
  type Facing,
  type Look,
  type TileKind,
} from './world'
import {
  FLOAT_LIFE,
  createTownSim,
  placeAtTile,
  targetTile,
  type FloatText,
  type GameTarget,
  type GameViewProps,
  type Walker,
} from './sim'
import { useLatest } from './useLatest'

const MODELS = {
  garage: 'city/building-garage.glb',
  smallA: 'city/building-small-a.glb',
  smallB: 'city/building-small-b.glb',
  smallC: 'city/building-small-c.glb',
  smallD: 'city/building-small-d.glb',
  trees: 'city/grass-trees.glb',
  treesTall: 'city/grass-trees-tall.glb',
  fountain: 'city/pavement-fountain.glb',
  character: 'char/character.glb',
} as const
type ModelKey = keyof typeof MODELS
type Models = Record<ModelKey, GLTF>

const BUILDING_MODEL: Record<string, ModelKey> = {
  wholesale: 'garage',
  estates: 'smallA',
  equipment: 'smallC',
  media: 'smallD',
  jobs: 'smallB',
  office: 'smallA',
  bank: 'smallC',
  cafe: 'smallD',
}
/** Kenney buildings face -z; ours open onto the street below them (+z). */
const BUILDING_YAW = Math.PI
const MAX_BUILDING_H = 2.7
const CHAR_SCALE = 1.3
/** Kenney tiles sit on a thin base slab; sinking it keeps our painted ground visible. */
const SLAB = 0.065
const PITCH = THREE.MathUtils.degToRad(46)
const FOV = 30
/** Tighter FOV on phones so the town fills the stage without looking tiny. */
const MOBILE_FOV = 38
const FACING_YAW: Record<Facing, number> = { down: 0, up: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 }
const STALL_C = { x: STALL.x + STALL.w / 2, z: STALL.y + STALL.h / 2 }

let modelsPromise: Promise<Models> | null = null

function loadModels(): Promise<Models> {
  if (!modelsPromise) {
    const loader = new GLTFLoader()
    const root = `${import.meta.env.BASE_URL}models/`
    const keys = Object.keys(MODELS) as ModelKey[]
    modelsPromise = Promise.all(keys.map((k) => loader.loadAsync(root + MODELS[k]))).then(
      (list) => Object.fromEntries(keys.map((k, i) => [k, list[i]])) as Models,
    )
    modelsPromise.catch(() => {
      modelsPromise = null
    })
  }
  return modelsPromise
}

function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

const kindAt = (x: number, y: number): TileKind | null =>
  x < 0 || y < 0 || x >= COLS || y >= ROWS ? null : GRID[y][x]

const PAVED = new Set<TileKind>(['path', 'fountain', 'stall'])

function groundTexture(): THREE.CanvasTexture {
  const S = 32
  const c = document.createElement('canvas')
  c.width = COLS * S
  c.height = ROWS * S
  const g = c.getContext('2d')!
  const grass = ['#7fbf5c', '#7aba57', '#84c461']
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const k = GRID[y][x]
      const px = x * S
      const py = y * S
      if (PAVED.has(k)) {
        g.fillStyle = k === 'stall' ? '#d9c49d' : (x + y) % 2 ? '#dcd3be' : '#d6ccb5'
        g.fillRect(px, py, S, S)
        g.strokeStyle = 'rgba(120,104,80,0.18)'
        g.lineWidth = 1
        g.strokeRect(px + 0.5, py + 0.5, S - 1, S - 1)
        g.beginPath()
        g.moveTo(px, py + S / 2)
        g.lineTo(px + S, py + S / 2)
        g.moveTo(px + (y % 2 ? S / 2 : 0), py)
        g.lineTo(px + (y % 2 ? S / 2 : 0), py + S / 2)
        g.moveTo(px + (y % 2 ? 0 : S / 2), py + S / 2)
        g.lineTo(px + (y % 2 ? 0 : S / 2), py + S)
        g.stroke()
        continue
      }
      g.fillStyle = k === 'building' ? '#a7a290' : grass[Math.floor(hash(x, y) * grass.length)]
      g.fillRect(px, py, S, S)
      if (k === 'water') {
        g.fillStyle = '#3c86b8'
        g.fillRect(px, py, S, S)
      }
      if (k === 'flowers') {
        const petals = ['#f3d34a', '#ef7b6a', '#f5f1e6', '#c58be0']
        for (let i = 0; i < 6; i++) {
          g.fillStyle = petals[Math.floor(hash(x + i, y * 3 + i) * petals.length)]
          g.beginPath()
          g.arc(px + 5 + hash(x * 7 + i, y) * (S - 10), py + 5 + hash(x, y * 7 + i) * (S - 10), 2.6, 0, Math.PI * 2)
          g.fill()
        }
      }
      // curbs where grass meets paving
      g.fillStyle = '#b7aa8a'
      if (PAVED.has(kindAt(x, y - 1) ?? 'grass')) g.fillRect(px, py, S, 3)
      if (PAVED.has(kindAt(x, y + 1) ?? 'grass')) g.fillRect(px, py + S - 3, S, 3)
      if (PAVED.has(kindAt(x - 1, y) ?? 'grass')) g.fillRect(px, py, 3, S)
      if (PAVED.has(kindAt(x + 1, y) ?? 'grass')) g.fillRect(px + S - 3, py, 3, S)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function stripeTexture(a: string, b: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 8
  const g = c.getContext('2d')!
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? b : a
    g.fillRect(i * 16, 0, 16, 8)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

const lerpAngle = (a: number, b: number, t: number) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

interface Char {
  root: THREE.Object3D
  meshes: THREE.Mesh[]
  mixer: THREE.AnimationMixer
  idle: THREE.AnimationAction
  walk: THREE.AnimationAction
  bag: THREE.Mesh
  walking: boolean
  still: number
  yaw: number
  lx: number
  lz: number
  look: Look | null
}

interface StallLook {
  hasSpot: boolean
  equipment: string | null
  crates: number
  archetype: string
}

interface Label {
  key: string
  text: string
  place: GameTarget
  x: number
  y: number
  z: number
}

export default function GameScene3D(props: GameViewProps & { onFail: () => void }) {
  const { apiRef } = props
  const latest = useLatest(props)
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const labelRefs = useRef(new Map<string, HTMLDivElement>())
  const [labels, setLabels] = useState<Label[]>([])
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    const overlay = overlayRef.current
    if (!canvas || !wrap || !overlay) return
    let disposed = false

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: (window.devicePixelRatio || 1) < 2,
        powerPreference: 'high-performance',
      })
    } catch {
      latest.current.onFail()
      return
    }
    const small = Math.min(window.innerWidth, window.innerHeight) < 700
    renderer.setPixelRatio(Math.min(small ? 1.75 : 2, window.devicePixelRatio || 1))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.outputColorSpace = THREE.SRGBColorSpace

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#a9d6ec')
    scene.fog = new THREE.Fog('#a9d6ec', 45, 90)
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 200)
    const isPhone = () => Math.min(wrap.clientWidth || 800, wrap.clientHeight || 500) < 520
    const owned: Array<{ dispose: () => void }> = []
    const own = <T extends { dispose: () => void }>(x: T): T => {
      owned.push(x)
      return x
    }

    scene.add(new THREE.HemisphereLight('#dceeff', '#5d7d43', 1.35))
    const sun = new THREE.DirectionalLight('#fff0d4', 2.4)
    sun.position.set(COLS / 2 - 9, 24, ROWS / 2 + 11)
    sun.target.position.set(COLS / 2, 0, ROWS / 2)
    sun.castShadow = true
    sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048)
    Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 15, bottom: -15, near: 1, far: 70 })
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.03
    scene.add(sun, sun.target)

    // ground
    const groundTex = own(groundTexture())
    const ground = new THREE.Mesh(
      own(new THREE.PlaneGeometry(COLS, ROWS)),
      own(new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 })),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.set(COLS / 2, 0, ROWS / 2)
    ground.receiveShadow = true
    const outer = new THREE.Mesh(
      own(new THREE.PlaneGeometry(240, 240)),
      own(new THREE.MeshStandardMaterial({ color: '#6fa94f', roughness: 1 })),
    )
    outer.rotation.x = -Math.PI / 2
    outer.position.set(COLS / 2, -0.02, ROWS / 2)
    outer.receiveShadow = true
    scene.add(ground, outer)

    const box = (w: number, h: number, d: number, color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
      const m = new THREE.Mesh(
        own(new THREE.BoxGeometry(w, h, d)),
        own(new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts })),
      )
      m.castShadow = true
      m.receiveShadow = true
      return m
    }

    // pond and benches
    const pond = new THREE.Mesh(
      own(new THREE.PlaneGeometry(4, 3)),
      own(new THREE.MeshStandardMaterial({ color: '#3b8cc6', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 })),
    )
    pond.rotation.x = -Math.PI / 2
    pond.position.set(23, 0.03, 9.5)
    pond.receiveShadow = true
    scene.add(pond)
    for (const [w, d, x, z] of [[4.3, 0.15, 23, 7.95], [4.3, 0.15, 23, 11.05], [0.15, 3.2, 20.92, 9.5], [0.15, 3.2, 25.08, 9.5]]) {
      const rim = box(w, 0.14, d, '#c9c1ae')
      rim.position.set(x, 0.07, z)
      scene.add(rim)
    }
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (GRID[y][x] !== 'bench') continue
        const bench = new THREE.Group()
        const seat = box(0.8, 0.07, 0.3, '#a8743f')
        seat.position.y = 0.3
        const back = box(0.8, 0.28, 0.06, '#a8743f')
        back.position.set(0, 0.48, -0.13)
        bench.add(seat, back)
        for (const sx of [-0.33, 0.33]) {
          const leg = box(0.06, 0.3, 0.26, '#4a4f55')
          leg.position.set(sx, 0.15, 0)
          bench.add(leg)
        }
        bench.position.set(x + 0.5, 0, y + 0.5)
        scene.add(bench)
      }
    }
    // street lamps along the main streets
    const lampGlow = own(new THREE.MeshStandardMaterial({ color: '#fff4c2', emissive: '#ffd970', emissiveIntensity: 0.6 }))
    for (const [x, z] of [[1.2, 5.9], [7.5, 5.9], [15.2, 5.9], [20.5, 5.9], [26.8, 5.9], [7.5, 8.1], [20.5, 8.1], [12.9, 15.9], [15.1, 15.9]]) {
      const pole = box(0.08, 1.5, 0.08, '#3d4349')
      pole.position.set(x, 0.75, z)
      const bulb = new THREE.Mesh(own(new THREE.SphereGeometry(0.13, 12, 10)), lampGlow)
      bulb.position.set(x, 1.55, z)
      scene.add(pole, bulb)
    }

    // stall
    const stallGroup = new THREE.Group()
    stallGroup.position.set(STALL_C.x, 0, STALL_C.z)
    stallGroup.userData.place = 'stall'
    scene.add(stallGroup)
    const stallOwned: Array<{ dispose: () => void }> = []
    let stallKey = ''
    const buildStall = (s: StallLook) => {
      for (const o of stallOwned.splice(0)) o.dispose()
      stallGroup.clear()
      const sbox = (w: number, h: number, d: number, color: string, x: number, y: number, z: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
        const geo = new THREE.BoxGeometry(w, h, d)
        const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts })
        stallOwned.push(geo, mat)
        const m = new THREE.Mesh(geo, mat)
        m.position.set(x, y, z)
        m.castShadow = true
        m.receiveShadow = true
        stallGroup.add(m)
        return m
      }
      if (!s.hasSpot) {
        for (const [w, d, x, z] of [[3, 0.06, 0, -1], [3, 0.06, 0, 1], [0.06, 2, -1.5, 0], [0.06, 2, 1.5, 0]]) {
          sbox(w, 0.03, d, '#f4eedc', x, 0.02, z)
        }
        sbox(0.08, 0.9, 0.08, '#6b4a2c', 0, 0.45, 0.6)
        sbox(0.9, 0.5, 0.06, '#f1e6c8', 0, 0.95, 0.62)
        return
      }
      const [awnA, awnB] = AWNING[s.archetype] ?? AWNING.chai_cart
      sbox(3, 0.12, 2, '#b88c58', 0, 0.06, 0)
      sbox(2.7, 0.72, 0.5, '#8d5b34', 0, 0.48, 0.66)
      sbox(2.86, 0.07, 0.66, '#e6d8b8', 0, 0.87, 0.66)
      sbox(2.6, 1.05, 0.32, '#764a2a', 0, 0.64, -0.78)
      for (const [px, pz] of [[-1.38, -0.92], [1.38, -0.92], [-1.38, 0.92], [1.38, 0.92]]) {
        sbox(0.09, 1.95, 0.09, '#5a3a22', px, 1.0, pz)
      }
      const stripes = stripeTexture(awnA, awnB)
      stallOwned.push(stripes)
      const awning = sbox(3.25, 0.07, 2.35, '#ffffff', 0, 2.0, 0, { map: stripes })
      awning.rotation.x = 0.16
      sbox(3.25, 0.26, 0.05, '#ffffff', 0, 1.76, 1.2, { map: stripes })
      for (let i = 0; i < s.crates; i++) {
        sbox(0.34, 0.26, 0.28, i % 2 ? '#c99d5f' : '#b98a4e', -1.05 + i * 0.42, 1.3, -0.78)
      }
      if (s.equipment) {
        const big = s.equipment !== 'basic'
        sbox(big ? 0.62 : 0.44, big ? 0.48 : 0.36, 0.42, '#9aa7b0', 0.85, 1.1, 0.62, { metalness: 0.5, roughness: 0.35 })
        sbox(0.12, 0.06, 0.12, '#2c3339', 0.85, big ? 1.37 : 1.31, 0.62)
      }
    }

    // markers
    const gold = own(new THREE.MeshStandardMaterial({ color: '#ffc928', emissive: '#c98a00', emissiveIntensity: 0.35, roughness: 0.4 }))
    const marker = new THREE.Group()
    const arrow = new THREE.Mesh(own(new THREE.ConeGeometry(0.26, 0.5, 4)), gold)
    arrow.rotation.x = Math.PI
    arrow.castShadow = true
    marker.add(arrow)
    const markerRing = new THREE.Mesh(
      own(new THREE.RingGeometry(0.34, 0.46, 32)),
      own(new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, side: THREE.DoubleSide })),
    )
    markerRing.rotation.x = -Math.PI / 2
    scene.add(marker, markerRing)
    const nearRingMat = own(new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.9, side: THREE.DoubleSide }))
    const nearRing = new THREE.Mesh(own(new THREE.RingGeometry(0.5, 0.62, 40)), nearRingMat)
    nearRing.rotation.x = -Math.PI / 2
    scene.add(nearRing)
    const youRing = new THREE.Mesh(
      own(new THREE.RingGeometry(0.22, 0.3, 28)),
      own(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, side: THREE.DoubleSide })),
    )
    youRing.rotation.x = -Math.PI / 2
    scene.add(youRing)
    const DOTS = 160
    const dots = new THREE.InstancedMesh(
      own(new THREE.CircleGeometry(0.085, 10)),
      own(new THREE.MeshBasicMaterial({ color: '#ffd24a' })),
      DOTS,
    )
    dots.count = 0
    dots.frustumCulled = false
    scene.add(dots)

    // camera
    let aspect = 1
    let dist = 30
    let follow = false
    const camTarget = new THREE.Vector3(COLS / 2, 0, ROWS / 2)
    const fovTan = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const resize = () => {
      const w = wrap.clientWidth || 800
      const h = wrap.clientHeight || 500
      aspect = w / Math.max(1, h)
      const phone = isPhone()
      camera.fov = phone ? MOBILE_FOV : FOV
      camera.aspect = aspect
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
      renderer.setPixelRatio(Math.min(phone ? 1.75 : 2, window.devicePixelRatio || 1))
      const fovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
      const dW = (COLS / 2 + 0.6) / (fovTan * aspect)
      const dH = ((ROWS + 1) * Math.sin(PITCH) + 2.6 * Math.cos(PITCH)) / 2 / fovTan
      const fit = Math.max(dW, dH)
      // Phones always follow the player so the map stays readable.
      follow = phone || fit > 40
      dist = follow
        ? THREE.MathUtils.clamp((phone ? 5.2 : 6.5) / (fovTan * aspect), phone ? 12 : 15, phone ? 22 : 30)
        : fit
    }
    resize()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    ro?.observe(wrap)

    const sim = createTownSim({
      paused: () => latest.current.paused,
      locked: () => latest.current.locked,
      interact: (tg) => latest.current.onInteract(tg),
      onLocked: (id) => latest.current.onLocked(id),
      onNear: (tg) => latest.current.onNear(tg),
    })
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

    // buildings, trees and characters arrive once the models load
    interface BuildingView {
      b: Building
      group: THREE.Group
      mats: THREE.MeshStandardMaterial[]
      height: number
      fade: number
      locked: boolean | null
    }
    const buildings: BuildingView[] = []
    const clickables: THREE.Object3D[] = [stallGroup]
    let models: Models | null = null
    let charYOff = 0
    const tinted = new Map<string, THREE.MeshStandardMaterial>()
    const tintFor = (look: Look | null, base: THREE.MeshStandardMaterial) => {
      const key = look ? look.shirt : 'base'
      let m = tinted.get(key)
      if (!m) {
        m = base.clone()
        if (look) m.color.set('#ffffff').lerp(new THREE.Color(look.shirt), 0.45)
        tinted.set(key, m)
      }
      return m
    }
    const bagMat = own(new THREE.MeshStandardMaterial({ color: '#e9dcc0' }))
    const bagGeo = own(new THREE.BoxGeometry(0.16, 0.2, 0.08))
    const makeChar = (look: Look | null): Char => {
      const gltf = models!.character
      const root = cloneSkinned(gltf.scene)
      const meshes: THREE.Mesh[] = []
      root.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        m.castShadow = true
        m.frustumCulled = false
        m.material = tintFor(look, m.material as THREE.MeshStandardMaterial)
        meshes.push(m)
      })
      root.scale.setScalar(CHAR_SCALE)
      const mixer = new THREE.AnimationMixer(root)
      const clip = (n: string) => gltf.animations.find((a) => a.name === n) ?? gltf.animations[0]
      const idle = mixer.clipAction(clip('idle'))
      const walk = mixer.clipAction(clip('walk'))
      idle.play()
      const bag = new THREE.Mesh(bagGeo, bagMat)
      bag.position.set(0.3, 0.18, 0.05)
      bag.visible = false
      root.add(bag)
      scene.add(root)
      return { root, meshes, mixer, idle, walk, bag, walking: false, still: 0, yaw: 0, lx: NaN, lz: NaN, look }
    }
    const setLook = (c: Char, look: Look) => {
      if (c.look === look) return
      c.look = look
      for (const m of c.meshes) m.material = tintFor(look, m.material as THREE.MeshStandardMaterial)
    }
    const setWalking = (c: Char, on: boolean) => {
      if (c.walking === on) return
      c.walking = on
      const from = on ? c.idle : c.walk
      const to = on ? c.walk : c.idle
      to.reset().play()
      from.crossFadeTo(to, 0.18, false)
    }
    const placeChar = (c: Char, x: number, z: number, facing: Facing, speed: number, dt: number) => {
      const dx = Number.isNaN(c.lx) ? 0 : x - c.lx
      const dz = Number.isNaN(c.lz) ? 0 : z - c.lz
      const moved = Math.hypot(dx, dz) > 1e-4
      c.lx = x
      c.lz = z
      c.still = moved ? 0 : c.still + dt
      c.root.position.set(x, charYOff, z)
      const yaw = moved ? Math.atan2(dx, dz) : FACING_YAW[facing]
      c.yaw = lerpAngle(c.yaw, yaw, 1 - Math.exp(-dt * 14))
      c.root.rotation.y = c.yaw
      setWalking(c, c.still < 0.12)
      c.walk.timeScale = THREE.MathUtils.clamp(speed / 70, 0.7, 1.7)
      c.mixer.update(dt)
    }

    let labelsNow: Label[] = []
    let player: Char | null = null
    const ambient: Char[] = []
    const staff: Char[] = []
    const customerChars = new Map<Walker, Char>()
    const freeChars: Char[] = []

    loadModels()
      .then((m) => {
        if (disposed) return
        models = m
        const labelList: Label[] = []
        for (const b of BUILDINGS) {
          const src = m[BUILDING_MODEL[b.id] ?? 'smallA'].scene
          const inner = src.clone(true)
          inner.rotation.y = BUILDING_YAW
          const mats: THREE.MeshStandardMaterial[] = []
          inner.traverse((o) => {
            const mesh = o as THREE.Mesh
            if (!mesh.isMesh) return
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone()
            mat.transparent = true
            own(mat)
            mesh.material = mat
            mesh.castShadow = true
            mesh.receiveShadow = true
            mats.push(mat)
          })
          const raw = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3()).y
          const sy = Math.min(1.9, MAX_BUILDING_H / raw)
          const group = new THREE.Group()
          group.add(inner)
          group.scale.set(b.w * 0.94, sy, b.h * 0.94)
          group.position.set(b.x + b.w / 2, 0, b.y + b.h / 2)
          group.userData.place = b.id
          scene.add(group)
          clickables.push(group)
          const height = raw * sy
          buildings.push({ b, group, mats, height, fade: 1, locked: null })
          labelList.push({
            key: b.id,
            text: b.sign,
            place: b.id,
            x: b.x + b.w / 2,
            y: height + 0.35,
            z: b.y + b.h / 2,
          })
        }
        labelList.push({ key: 'stall', text: '', place: 'stall', x: STALL_C.x, y: 2.6, z: STALL_C.z })
        labelsNow = labelList
        setLabels(labelList)

        for (let y = 0; y < ROWS; y++) {
          for (let x = 0; x < COLS; x++) {
            if (GRID[y][x] !== 'tree') continue
            const tree = (hash(x, y) > 0.5 ? m.treesTall : m.trees).scene.clone(true)
            tree.traverse((o) => {
              const mesh = o as THREE.Mesh
              if (mesh.isMesh) {
                mesh.castShadow = true
                mesh.receiveShadow = true
              }
            })
            tree.rotation.y = Math.floor(hash(y, x) * 4) * (Math.PI / 2)
            tree.position.set(x + 0.5, -SLAB, y + 0.5)
            scene.add(tree)
          }
        }
        const fountain = m.fountain.scene.clone(true)
        fountain.scale.setScalar(2)
        fountain.position.set(14, -SLAB * 2, 3)
        fountain.traverse((o) => {
          const mesh = o as THREE.Mesh
          if (mesh.isMesh) {
            mesh.castShadow = true
            mesh.receiveShadow = true
          }
        })
        scene.add(fountain)

        charYOff = -new THREE.Box3().setFromObject(m.character.scene).min.y * CHAR_SCALE
        player = makeChar(PLAYER_LOOK)
        for (const look of LOOKS.slice(0, sim.ambient.length)) ambient.push(makeChar(look))
        for (let i = 0; i < 3; i++) {
          const c = makeChar(i === 0 ? PLAYER_LOOK : LOOKS[(i + 2) % LOOKS.length])
          c.root.visible = false
          staff.push(c)
        }
        setReady(true)
      })
      .catch(() => {
        if (!disposed) latest.current.onFail()
      })

    // input
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const hitPoint = new THREE.Vector3()
    const pickAt = (clientX: number, clientY: number): { place: GameTarget | null; tile: { x: number; y: number } | null } => {
      const rect = canvas.getBoundingClientRect()
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      for (const h of ray.intersectObjects(clickables, true)) {
        let o: THREE.Object3D | null = h.object
        while (o && !o.userData.place) o = o.parent
        if (o) return { place: o.userData.place as GameTarget, tile: null }
      }
      if (!ray.ray.intersectPlane(groundPlane, hitPoint)) return { place: null, tile: null }
      const tile = { x: Math.floor(hitPoint.x), y: Math.floor(hitPoint.z) }
      if (tile.x < 0 || tile.y < 0 || tile.x >= COLS || tile.y >= ROWS) return { place: null, tile: null }
      return { place: placeAtTile(tile), tile }
    }
    const onClick = (e: MouseEvent) => {
      const hit = pickAt(e.clientX, e.clientY)
      sim.tap(hit.place, hit.tile)
    }
    let hoverPending: { x: number; y: number } | null = null
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') hoverPending = { x: e.clientX, y: e.clientY }
    }
    canvas.addEventListener('click', onClick)
    canvas.addEventListener('pointermove', onMove)

    // floating "+₹" texts
    const floatEls = new Map<FloatText, HTMLDivElement>()
    const v3 = new THREE.Vector3()
    const project = (x: number, y: number, z: number) => {
      v3.set(x, y, z).project(camera)
      return {
        x: (v3.x * 0.5 + 0.5) * wrap.clientWidth,
        y: (-v3.y * 0.5 + 0.5) * wrap.clientHeight,
        visible: v3.z < 1,
      }
    }

    let last = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      sim.tick(dt, now)
      const { game: g, paused, locked, objective } = latest.current
      const week = sim.week
      const near = sim.near
      const p = sim.player

      // stall look
      const sl: StallLook = {
        hasSpot: !!g?.state.spot,
        equipment: g?.state.equipment ?? null,
        crates: g && g.state.stock > 0 ? Math.min(6, 1 + Math.floor(g.state.stock / 25)) : 0,
        archetype: g?.archetype.id ?? 'chai_cart',
      }
      const key = `${sl.hasSpot}|${sl.equipment}|${sl.crates}|${sl.archetype}`
      if (key !== stallKey) {
        stallKey = key
        buildStall(sl)
      }

      // camera
      const focus = week ? { x: STALL_C.x, z: STALL_C.z + 0.5 } : { x: p.x / TILE, z: p.y / TILE }
      const goal = new THREE.Vector3(COLS / 2, 0, ROWS / 2 + 0.3)
      if (follow) {
        const ft = fovTan()
        const halfW = dist * ft * aspect
        const halfD = (dist * ft) / Math.sin(PITCH)
        goal.x = halfW * 2 >= COLS ? COLS / 2 : THREE.MathUtils.clamp(focus.x, halfW - 0.5, COLS - halfW + 0.5)
        goal.z = halfD * 2 >= ROWS ? ROWS / 2 : THREE.MathUtils.clamp(focus.z, halfD - 1.5, ROWS - halfD + 1)
      }
      camTarget.lerp(goal, 1 - Math.exp(-dt * 6))
      camera.position.set(camTarget.x, Math.sin(PITCH) * dist, camTarget.z + Math.cos(PITCH) * dist)
      camera.lookAt(camTarget)

      // buildings: lock tint and fade when they hide the player or stall
      for (const v of buildings) {
        const isLocked = locked.has(v.b.id)
        if (isLocked !== v.locked) {
          v.locked = isLocked
          const tint = new THREE.Color('#ffffff').lerp(new THREE.Color(v.b.wall), 0.32)
          for (const m of v.mats) m.color.copy(isLocked ? new THREE.Color('#c4c4c4') : tint)
        }
        const shadowDepth = (v.height / Math.tan(PITCH)) * 0.9
        const hides = (x: number, z: number) =>
          x > v.b.x - 0.4 && x < v.b.x + v.b.w + 0.4 && z < v.b.y + 0.2 && z > v.b.y - shadowDepth
        const fadeTo = hides(focus.x, focus.z) || (week && hides(STALL_C.x, STALL_C.z)) ? 0.32 : 1
        v.fade += (fadeTo - v.fade) * (1 - Math.exp(-dt * 8))
        for (const m of v.mats) {
          m.opacity = v.fade
          m.depthWrite = v.fade > 0.95
        }
      }

      // characters
      if (player) {
        player.root.visible = !week
        if (!week) placeChar(player, p.x / TILE, p.y / TILE, p.facing, p.v, dt)
        sim.ambient.forEach((w, i) => ambient[i] && placeChar(ambient[i], w.x / TILE, w.y / TILE, w.facing, w.v, dt))
        const helpers = week ? Math.min(2, g?.state.helpers ?? 0) : -1
        staff.forEach((c, i) => {
          c.root.visible = i <= helpers
          if (c.root.visible) placeChar(c, STALL_C.x + (i === 0 ? 0 : i === 1 ? -0.9 : 0.9), STALL_C.z - 0.15, 'down', 0, dt)
        })
        const live = new Set(sim.customers)
        for (const [w, c] of customerChars) {
          if (!live.has(w)) {
            customerChars.delete(w)
            c.root.visible = false
            freeChars.push(c)
          }
        }
        for (const w of sim.customers) {
          let c = customerChars.get(w)
          if (!c) {
            c = freeChars.pop() ?? makeChar(w.look)
            setLook(c, w.look)
            c.lx = NaN
            c.lz = NaN
            c.root.visible = true
            customerChars.set(w, c)
          }
          c.bag.visible = !!w.served && w.outcome === 'sold'
          placeChar(c, w.x / TILE, w.y / TILE, w.facing, w.v, dt)
        }
        youRing.visible = !week
        youRing.position.set(p.x / TILE, 0.025, p.y / TILE)
      }

      // guide
      const showGuide = !!g && !week && !paused && objective !== null && near !== objective
      let n = 0
      if (showGuide && objective) {
        const pts = [{ x: p.x, y: p.y }, ...sim.wayline(objective)].map((q) => ({ x: q.x / TILE, z: q.y / TILE }))
        const gap = 0.42
        let carry = gap - ((now / 1000) * 1.1) % gap
        const mtx = new THREE.Matrix4()
        const rot = new THREE.Matrix4().makeRotationX(-Math.PI / 2)
        for (let i = 1; i < pts.length && n < DOTS; i++) {
          const a = pts[i - 1]
          const b2 = pts[i]
          const len = Math.hypot(b2.x - a.x, b2.z - a.z)
          let d = carry
          while (d < len && n < DOTS) {
            const k = d / len
            mtx.makeTranslation(a.x + (b2.x - a.x) * k, 0.03, a.z + (b2.z - a.z) * k).multiply(rot)
            dots.setMatrixAt(n++, mtx)
            d += gap
          }
          carry = d - len
        }
        dots.instanceMatrix.needsUpdate = true
        const tt = targetTile(objective)
        const bob = Math.sin(now / 260) * 0.12
        if (objective === 'stall') {
          marker.position.set(STALL_C.x, 2.85 + bob, STALL_C.z)
          markerRing.position.set(STALL_FRONT.x + 0.5, 0.03, STALL_FRONT.y + 0.5)
        } else {
          const bv = buildings.find((v) => v.b.id === objective)
          marker.position.set(tt.x + 0.5, (bv ? Math.min(bv.height, 1.6) : 1.4) + 0.6 + bob, tt.y + 0.1)
          markerRing.position.set(tt.x + 0.5, 0.03, tt.y + 0.5)
        }
        arrow.rotation.y = now / 600
        const pulse = (now % 1200) / 1200
        markerRing.scale.setScalar(0.8 + pulse * 0.7)
        ;(markerRing.material as THREE.MeshBasicMaterial).opacity = 1 - pulse
      }
      dots.count = n
      marker.visible = showGuide
      markerRing.visible = showGuide
      nearRing.visible = !!near && !paused
      if (near && !paused) {
        const tt = targetTile(near)
        nearRing.position.set(tt.x + 0.5, 0.035, tt.y + 0.5)
        nearRingMat.color.set(near !== 'stall' && locked.has(near) ? '#e0705f' : '#ffd24a')
      }

      // hover cursor
      if (hoverPending) {
        const hit = pickAt(hoverPending.x, hoverPending.y)
        canvas.style.cursor = hit.place ? 'pointer' : 'default'
        hoverPending = null
      }

      renderer.render(scene, camera)

      // DOM overlay: labels and floating texts
      for (const lb of labelsNow) {
        const el = labelRefs.current.get(lb.key)
        if (!el) continue
        const s = project(lb.x, lb.y, lb.z)
        el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) translate(-50%, -100%)`
        el.style.visibility = s.visible ? 'visible' : 'hidden'
      }
      const live = new Set(sim.floats)
      for (const [f, el] of floatEls) {
        if (!live.has(f)) {
          el.remove()
          floatEls.delete(f)
        }
      }
      for (const f of sim.floats) {
        let el = floatEls.get(f)
        if (!el) {
          el = document.createElement('div')
          el.className = f.coin ? 'g3-float coin' : 'g3-float miss'
          el.textContent = f.text
          overlay.appendChild(el)
          floatEls.set(f, el)
        }
        const k = f.t / FLOAT_LIFE
        const s = project(f.x / TILE, 1.25 + (1 - (1 - k) ** 3) * 0.9, (f.y + 30) / TILE)
        el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) translate(-50%, -50%)`
        el.style.opacity = String(k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      ro?.disconnect()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      canvas.removeEventListener('click', onClick)
      canvas.removeEventListener('pointermove', onMove)
      for (const el of floatEls.values()) el.remove()
      for (const o of stallOwned) o.dispose()
      for (const o of owned) o.dispose()
      for (const m of tinted.values()) m.dispose()
      renderer.dispose()
      apiRef.current = null
    }
  }, [apiRef, latest])

  const { game, locked } = props
  const stallName = game?.state.startup_name ?? ''
  return (
    <div className="gm-stage g3-stage" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="g3-canvas"
        aria-label="Town map in 3D. Tap or click to walk. Arrow keys or WASD also work, E to go in."
      />
      <div className="g3-overlay" ref={overlayRef} aria-hidden="true">
        {labels.map((lb) => {
          const isLocked = lb.place !== 'stall' && locked.has(lb.place)
          const text = lb.place === 'stall' ? (game?.state.spot ? stallName : 'Empty plot') : lb.text
          return (
            <div
              key={lb.key}
              ref={(el) => {
                if (el) labelRefs.current.set(lb.key, el)
                else labelRefs.current.delete(lb.key)
              }}
              className={['g3-label', isLocked ? 'locked' : '', lb.place === 'stall' ? 'stall' : ''].filter(Boolean).join(' ')}
            >
              {isLocked && <Lock />}
              {text}
            </div>
          )
        })}
      </div>
      {!ready && <div className="g3-loading">Loading the town…</div>}
    </div>
  )
}
