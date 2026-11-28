// Общее состояние приложения: что разобрали, какой короб, тариф, последний расчёт.

import {
  calculate,
  BOX_PRESETS,
  DEFAULT_PALLET,
  DEFAULT_TARIFF,
  DEFAULT_SHRINK_ALLOWANCE,
  type CalcInput,
  type CalcResult,
  type Container,
  type Product,
  type ProductDraft,
  type Tariff,
} from '../src/core/index'

export const draft = signal<ProductDraft | null>(null)
export const parseSource = signal<string>('local')
export const box = signal<Container>(BOX_PRESETS[0])
export const tariff = signal<Tariff>({ ...DEFAULT_TARIFF })
export const shrink = signal<number>(DEFAULT_SHRINK_ALLOWANCE)
export const product = signal<Product | null>(null)
export const calc = signal<{ input: CalcInput; result: CalcResult } | null>(null)

export function recalc(p: Product): { input: CalcInput; result: CalcResult } {
  const input: CalcInput = {
    product: p,
    box: box.peek(),
    boxPresets: BOX_PRESETS,
    pallet: DEFAULT_PALLET,
    tariff: tariff.peek(),
    shrinkAllowance: shrink.peek(),
  }
  const out = { input, result: calculate(input) }
  product.value = p
  calc.value = out
  return out
}

/** «1,5» → 1.5; пусто, ноль, мусор → null. */
export function num(s: string): number | null {
  const v = Number(s.replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(v) && v > 0 ? v : null
}
