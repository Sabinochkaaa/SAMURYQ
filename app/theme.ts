// Все цвета и размеры интерфейса и 3D — здесь. Дизайн меняет этот файл, логику не трогает.

export const colors = {
  bg: '#12151c',
  card: '#1d2230',
  cardActive: '#2c3550',
  text: '#f2f4f8',
  muted: '#9aa3b5',
  accent: '#4f7cff',
  warn: '#ffb547',
  error: '#ff6b6b',
  good: '#3ecf8e',
  estimated: '#ffb547',
  warnBg: '#3a2f16', // жёлтые плашки предупреждений
  estimatedBg: '#3a2f16', // метка «оценка ИИ»
  border: '#2a3142',
  overlay: '#12151cf2', // панель под 3D-сценой
} as const

export const scene3d = {
  sky: '#12151c',
  floor: '#232a3a',
  crate: '#9fb4ff2e', // полупрозрачные стенки короба (unlit + transparent)
  itemA: '#f2a541',
  itemB: '#e88a3a', // чередуем цвет по слоям, чтобы слои читались
  box: '#c69c6d',
  boxPartial: '#ff6b6b', // неполный последний короб
  pallet: '#8a6a45',
  truck: '#9fb4ff24', // полупрозрачный кузов
  cargo: '#c69c6d', // груз на паллете в кузове
} as const

export const radius = 12

export const text = {
  title: { fontSize: 28, fontWeight: 700, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  stat: { fontSize: 22, fontWeight: 700, color: colors.text },
} as const

export const button = {
  primary: { bgColor: colors.accent, borderRadius: radius, height: 48, justifyContent: 'center', alignItems: 'center' },
  secondary: { bgColor: colors.card, borderRadius: radius, height: 40, px: 14, justifyContent: 'center', alignItems: 'center' },
} as const

export const chip = {
  bgColor: colors.card,
  borderRadius: 18,
  height: 36,
  px: 14,
  justifyContent: 'center',
  alignItems: 'center',
} as const

/** Неактивная кнопка: та же, но бледная. */
export const disabledOpacity = 0.4

export const card = { bgColor: colors.card, borderRadius: radius, p: 12, gap: 6 } as const

export const input = {
  bgColor: colors.card,
  color: colors.text,
  placeholderColor: colors.muted,
  borderRadius: radius,
  height: 44,
  px: 12,
  fontSize: 15,
} as const
