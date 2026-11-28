// 3D-сцена укладки: товар падает в короб, короба встают на паллету, паллеты — в кузов.
// Позиции берутся строго из result.*.placements (ядро calculate); здесь только показ и анимация.
// Вращение — пальцем/мышью (влево-вправо), масштаб — щипком.

import { containerToScene, placementToScene, type CalcInput, type CalcResult, type Dims, type Placement } from '../src/core/index'
// Цвета 3D под светлую тему will fit (ui/tokens.ts: акцент #2457F5).
const scene3d = {
  sky: '#F3F5F9',
  floor: '#E1E6EF',
  crate: '#2457F533', // полупрозрачные стенки короба
  itemA: '#F2A541',
  itemB: '#E88A3A', // чередуем цвет по слоям
  box: '#C69C6D',
  boxPartial: '#C93C3C', // неполный последний короб
  pallet: '#8A6A45',
  truck: '#2457F526', // полупрозрачный кузов
  cargo: '#C69C6D',
} as const

export type PackView = 'box' | 'pallet' | 'truck'

const MAX_PER_ITEM = 200 // больше — анимируем слоями, а не по штуке
const MAX_MESHES = 1500 // больше — каждый слой рисуем одним блоком
const DROP_M = 0.35 // с какой высоты падает объект, м
const TOTAL_MS = 6000 // вся укладка — 5–8 с
const FALL_MS = 320

export class PackScene {
  readonly scene: Scene
  private readonly pivot: Node
  private content: Node | null = null
  private input: CalcInput | null = null
  private result: CalcResult | null = null
  private spin: { cancel(): unknown } | null = null
  private yaw = 0
  private zoom = 1
  private framed: Dims | null = null
  view: PackView = 'box'

  constructor() {
    this.scene = new Scene({ skybox: scene3d.sky })
    this.scene.add(Light.sun())
    this.pivot = new Node()
    this.scene.add(this.pivot)
    // медленный поворот, пока пользователь не взялся за сцену сам
    this.spin = this.pivot.animateTo({ eulerAngles: [0, 360, 0], duration: 40000, easing: 'linear', loop: true, loopMode: 'restart' })
    trackGesture(this.scene, {
      onStart: () => {
        if (this.spin) {
          this.yaw = this.pivot.eulerAngles.y
          this.spin.cancel()
          this.spin = null
        }
      },
      onMove: (g) => {
        this.yaw += g.deltaX * 0.4
        this.pivot.eulerAngles = [0, this.yaw, 0]
        if (g.scale !== 1) {
          this.zoom = Math.min(3, Math.max(0.4, this.zoom / g.scale))
          if (this.framed) this.frame(this.framed)
        }
      },
    })
  }

  /** Показать новый расчёт. Возвращает длительность анимации, мс. */
  show(input: CalcInput, result: CalcResult, view: PackView = this.view): number {
    this.input = input
    this.result = result
    this.view = view
    return this.build()
  }

  setView(view: PackView): number {
    this.view = view
    return this.build()
  }

  replay(): number {
    return this.build()
  }

  private build(): number {
    if (this.content) this.content.destroy()
    const content = new Node()
    this.pivot.add(content)
    this.content = content
    if (!this.input || !this.result) return 0
    const ms =
      this.view === 'box'
        ? this.buildBox(content, this.input, this.result)
        : this.view === 'pallet'
          ? this.buildPallet(content, this.input, this.result)
          : this.buildTruck(content, this.input, this.result)
    const items =
      this.view === 'box'
        ? this.result.inBox.placements.length
        : this.view === 'pallet'
          ? this.result.onPallet.placements.length
          : this.result.inTruck.placements.length
    console.log(`scene view=${this.view} items=${items} ms=${Math.round(ms)}`) // для expect.log во flow-тестах
    return ms
  }

  private buildBox(root: Node, input: CalcInput, r: CalcResult): number {
    const inner = input.box.inner
    const outer = input.box.outer
    root.add(floor(outer))
    root.add(boxMesh(containerToScene(outer), Material.unlit({ color: scene3d.crate, transparent: true })))
    this.frame(outer)
    const a = Material.lit({ color: scene3d.itemA })
    const b = Material.lit({ color: scene3d.itemB })
    return drop(root, r.inBox.placements, inner, 0, (p) => (p.layer % 2 === 0 ? a : b))
  }

  private buildPallet(root: Node, input: CalcInput, r: CalcResult): number {
    const p = input.pallet
    const space: Dims = { l: p.base.l, w: p.base.w, h: p.maxHeight - p.base.h }
    root.add(floor(p.base))
    root.add(boxMesh(containerToScene(p.base), Material.lit({ color: scene3d.pallet })))
    this.frame({ l: space.l, w: space.w, h: p.maxHeight })
    const full = Material.lit({ color: scene3d.box })
    const partial = Material.unlit({ color: scene3d.boxPartial })
    const hasPartial = r.lastBoxCount > 0 && r.lastBoxCount < r.inBox.count
    const last = r.onPallet.placements.length - 1
    // на первой паллете последний короб поставки — неполный, если остаток меньше полного короба
    const lastIsPartial = hasPartial && r.palletsTotal === 1
    return drop(root, r.onPallet.placements, space, p.base.h, (pl) => (lastIsPartial && pl.order === last ? partial : full))
  }

  private buildTruck(root: Node, input: CalcInput, r: CalcResult): number {
    const t = input.truck
    if (!t) return 0
    const p = input.pallet
    root.add(floor(t.inner))
    root.add(boxMesh(containerToScene(t.inner), Material.unlit({ color: scene3d.truck, transparent: true })))
    this.frame(t.inner)
    const slab = Material.lit({ color: scene3d.pallet })
    const cargo = Material.lit({ color: scene3d.cargo })
    const n = r.inTruck.placements.length
    if (n === 0) return 0
    const step = Math.min(300, TOTAL_MS / n)
    for (const pl of r.inTruck.placements) {
      const s = placementToScene(pl, t.inner)
      const node = new Node()
      node.position = [s.position[0], s.position[1] + DROP_M, s.position[2]]
      node.scale = [0.001, 0.001, 0.001]
      const [sx, sy, sz] = s.size
      const slabH = Math.min(p.base.h / 100, sy * 0.5)
      // паллета внизу, груз над ней — оба в размерах placement, повёрнутых ядром
      node.add(Mesh.box({ size: [sx, slabH, sz], position: [0, -sy / 2 + slabH / 2, 0], material: slab }))
      node.add(Mesh.box({ size: [sx * 0.98, sy - slabH, sz * 0.98], position: [0, slabH / 2, 0], material: cargo }))
      root.add(node)
      node.animateTo({ position: s.position, scale: [1, 1, 1], delay: pl.order * step, duration: FALL_MS * 1.5, easing: 'outCubic' })
    }
    return (n - 1) * step + FALL_MS * 1.5
  }

  /** Камера смотрит на весь объект: чем он больше, тем дальше. Объект — в верхней половине экрана,
   *  нижнюю закрывает панель с цифрами. */
  private frame(d: Dims): void {
    this.framed = d
    const span = Math.max(d.l, d.w) / 100
    const h = d.h / 100
    const dist = (Math.max(span, h) * 1.7 + 0.4) * this.zoom
    this.scene.camera.position = [dist * 0.75, h * 0.6 + dist * 0.6, dist]
    this.scene.camera.lookAt([0, h * 0.4 - dist * 0.32, 0])
  }
}

function boxMesh(b: { position: [number, number, number]; size: [number, number, number] }, material: Material): Mesh {
  return Mesh.box({ size: b.size, position: b.position, material })
}

function floor(d: Dims): Mesh {
  const pad = 20 // см вокруг
  return Mesh.box({
    size: [(d.l + pad * 2) / 100, 0.01, (d.w + pad * 2) / 100],
    position: [0, -0.006, 0],
    material: Material.lit({ color: scene3d.floor }),
  })
}

/**
 * Опускает объекты на их места по порядку укладки.
 * До 200 штук — каждую отдельно, больше — слоями; больше 1500 — слой одним блоком.
 */
function drop(
  root: Node,
  placements: Placement[],
  space: Dims,
  liftCm: number,
  materialFor: (p: Placement) => Material,
): number {
  const n = placements.length
  if (n === 0) return 0

  if (n <= MAX_PER_ITEM) {
    const step = Math.min(160, TOTAL_MS / n) // 45 штук ≈ 6 с, 200 штук ≈ 6 с
    for (const p of placements) {
      const s = placementToScene(p, space, liftCm)
      const mesh = Mesh.box({
        size: s.size,
        position: [s.position[0], s.position[1] + DROP_M, s.position[2]],
        material: materialFor(p),
      })
      mesh.scale = [0.001, 0.001, 0.001] // невидим до своей очереди
      root.add(mesh)
      mesh.animateTo({ position: s.position, scale: [1, 1, 1], delay: p.order * step, duration: FALL_MS, easing: 'outCubic' })
    }
    return (n - 1) * step + FALL_MS
  }

  const layers = new Map<number, Placement[]>()
  for (const p of placements) {
    const list = layers.get(p.layer)
    if (list) list.push(p)
    else layers.set(p.layer, [p])
  }
  const step = Math.min(400, TOTAL_MS / layers.size)
  const asBlocks = n > MAX_MESHES
  let i = 0
  layers.forEach((list, layer) => {
    const node = new Node()
    node.position = [0, DROP_M, 0]
    node.scale = [0.001, 0.001, 0.001]
    root.add(node)
    if (asBlocks) {
      node.add(boxMesh(layerBounds(list, space, liftCm), materialFor(list[0])))
    } else {
      for (const p of list) node.add(boxMesh(placementToScene(p, space, liftCm), materialFor(p)))
    }
    node.animateTo({ position: [0, 0, 0], scale: [1, 1, 1], delay: layer * step, duration: FALL_MS * 1.5, easing: 'outCubic' })
    i++
  })
  return (i - 1) * step + FALL_MS * 1.5
}

/** Габарит слоя — для очень большого числа штук рисуем слой одним блоком. */
function layerBounds(list: Placement[], space: Dims, liftCm: number) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  const z = list[0].z
  const h = list[0].size.h
  for (const p of list) {
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x + p.size.l)
    y1 = Math.max(y1, p.y + p.size.w)
  }
  return placementToScene({ x: x0, y: y0, z, size: { l: x1 - x0, w: y1 - y0, h }, order: 0, layer: 0 }, space, liftCm)
}
