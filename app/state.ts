// Общее состояние приложения: что разобрали, короб, регион, паллета, машина, последний расчёт.

import {
  calculate,
  DEFAULT_BOX,
  BOX_PRESETS,
  DEFAULT_PALLET,
  DEFAULT_TRUCK,
  DEFAULT_SHRINK_ALLOWANCE,
  REGIONS,
  currencySymbol,
  type CalcInput,
  type CalcResult,
  type Container,
  type Pallet,
  type Product,
  type ProductDraft,
  type RegionId,
  type Tariff,
  type Truck,
} from '../src/core/index'

export const draft = signal<ProductDraft | null>(null)
/** Откуда черновик: 'llm' | 'cache' | 'local' | 'manual' | 'history'. */
export const parseSource = signal<string>('local')
/** Плашка на «Проверке данных», например «Разобрали без ИИ, проверьте поля». */
export const parseNote = signal<string>('')

export const box = signal<Container>(DEFAULT_BOX)
export const regionId = signal<RegionId>('ru')
export const tariff = signal<Tariff>({ ...REGIONS[0].tariff })
export const shrink = signal<number>(DEFAULT_SHRINK_ALLOWANCE)
export const pallet = signal<Pallet>(DEFAULT_PALLET)
export const truck = signal<Truck>(DEFAULT_TRUCK)

export const product = signal<Product | null>(null)
export const calc = signal<{ input: CalcInput; result: CalcResult } | null>(null)

export function currency(): string {
  return currencySymbol(tariff.peek().currency)
}

export function buildInput(p: Product): CalcInput {
  return {
    product: p,
    box: box.peek(),
    boxPresets: BOX_PRESETS,
    pallet: pallet.peek(),
    truck: truck.peek(),
    tariff: tariff.peek(),
    shrinkAllowance: shrink.peek(),
  }
}

export function recalc(p: Product): { input: CalcInput; result: CalcResult } {
  const input = buildInput(p)
  const out = { input, result: calculate(input) }
  product.value = p
  calc.value = out
  return out
}

/** Поставить настройки из сохранённого расчёта (история). */
export function restoreInput(input: CalcInput, region: RegionId): void {
  box.value = input.box
  pallet.value = input.pallet
  if (input.truck) truck.value = input.truck
  tariff.value = input.tariff
  regionId.value = region
  shrink.value = input.shrinkAllowance
}

/** «1,5» → 1.5; пусто, ноль, мусор → null. */
export function num(s: string): number | null {
  const v = Number(s.replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(v) && v > 0 ? v : null
}
