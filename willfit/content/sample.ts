// Тестовые данные для доски экранов: кружки, большой короб, евро-паллета, машина 5 т, тариф РФ.
import {
  calculate,
  BOX_PRESETS,
  DEFAULT_BOX,
  DEFAULT_PALLET,
  DEFAULT_TRUCK,
  REGIONS,
  type CalcInput,
  type CalcResult,
  type Product,
} from '../src/core/index'

export const sampleProduct: Product = {
  name: 'Кружка керамическая',
  dims: { l: 10, w: 10, h: 12 },
  weight: 0.4,
  quantity: 500,
  fragile: true,
  canLieOnSide: false,
  estimated: ['weight'],
}

export const sampleInput: CalcInput = {
  product: sampleProduct,
  box: DEFAULT_BOX,
  boxPresets: BOX_PRESETS,
  pallet: DEFAULT_PALLET,
  truck: DEFAULT_TRUCK,
  tariff: REGIONS[0].tariff,
  shrinkAllowance: 1,
}

export const sampleResult: CalcResult = calculate(sampleInput)
