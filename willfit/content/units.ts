// Единицы показа: ядро всегда считает в см и кг, переключатель меняет только отображение и ввод.
import type { Units } from './i18n'

const IN = 2.54
const LB = 0.453592

const r = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d

export const lenUnit = (u: Units) => (u === 'imperial' ? 'in' : 'см')
export const weightUnit = (u: Units) => (u === 'imperial' ? 'lb' : 'кг')

/** см → число в единицах показа */
export const toLen = (cm: number, u: Units) => (u === 'imperial' ? r(cm / IN) : r(cm, 1))
/** число в единицах показа → см */
export const fromLen = (v: number, u: Units) => (u === 'imperial' ? r(v * IN) : v)
export const toWeight = (kg: number, u: Units) => (u === 'imperial' ? r(kg / LB) : r(kg, 3))
export const fromWeight = (v: number, u: Units) => (u === 'imperial' ? r(v * LB, 3) : v)
