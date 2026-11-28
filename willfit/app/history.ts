// История расчётов на устройстве. Работает без интернета.
//
// Для команды бэкенда: чтобы история жила и на сервере, задайте historySync —
// она получит device и запись после каждого расчёта (ошибки игнорируются, локальная копия
// остаётся). Пример: historySync = (device, e) => saveHistory(device, e) из history.server.ts.

import type { CalcInput, CalcResult, RegionId } from '../src/core/index'

export interface HistoryEntry {
  id: string
  at: number // ms с 1970
  device: string
  region: RegionId
  input: CalcInput
  summary: {
    name: string
    perBox: number
    boxesTotal: number
    palletsTotal: number
    trucksTotal: number
    logisticsPerUnit: number
    costTotal: number
    currency: string
  }
}

const DEVICE_KEY = 'vlezet.device'
const HISTORY_KEY = 'vlezet.history.v1'
const MAX = 30

export let historySync: ((device: string, entry: HistoryEntry) => Promise<unknown>) | null = null

export function setHistorySync(fn: typeof historySync): void {
  historySync = fn
}

function randomId(): string {
  let s = ''
  for (let i = 0; i < 16; i++) s += Math.floor(Math.random() * 16).toString(16)
  return s
}

/** Случайный id устройства: создаётся при первом запуске и хранится локально. */
export function deviceId(): string {
  try {
    const have = localStorage.getItem(DEVICE_KEY)
    if (have) return have
    const id = randomId()
    localStorage.setItem(DEVICE_KEY, id)
    return id
  } catch {
    return 'local'
  }
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    const list = raw ? (JSON.parse(raw) as HistoryEntry[]) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

/** Без координат 3D: они пересчитываются при открытии. */
export function addHistory(input: CalcInput, result: CalcResult, region: RegionId, currency: string): HistoryEntry {
  const entry: HistoryEntry = {
    id: randomId(),
    at: Date.now(),
    device: deviceId(),
    region,
    input,
    summary: {
      name: input.product.name,
      perBox: result.inBox.count,
      boxesTotal: result.boxesTotal,
      palletsTotal: result.palletsTotal,
      trucksTotal: result.trucksTotal,
      logisticsPerUnit: result.logisticsPerUnit,
      costTotal: result.costTotal,
      currency,
    },
  }
  const list = loadHistory()
  // тот же товар с теми же настройками подряд не дублируем
  const prev = list[0]
  if (prev && JSON.stringify(prev.input) === JSON.stringify(input)) return prev
  list.unshift(entry)
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX)))
  } catch {
    // нет места — история просто не сохранится
  }
  if (historySync) historySync(entry.device, entry).catch(() => undefined)
  return entry
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY)
  } catch {
    // ничего
  }
}

export function formatDate(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => (n < 10 ? `0${n}` : String(n))
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`
}
