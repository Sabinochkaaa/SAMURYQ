// will fit — точка входа. Здесь состояние и действия; экраны (views/*) только рисуют.
// Ввод → Проверка данных → Результат (3D + цифры) ⇄ История.
// Без интернета работают ручной ввод, разбор фразы, расчёт, 3D и история.

import { View as InputView, examples as inputExamples, type Data as InputData, type Actions as InputActions } from './views/input'
import { View as CheckView, type Data as CheckData, type Actions as CheckActions, type Form } from './views/check'
import { Tabs as ResultTabs, Panel as ResultPanel, type Data as ResultData, type Actions as ResultActions, type PackView } from './views/result'
import { View as HistoryView, type Data as HistoryData, type Actions as HistoryActions } from './views/history'
import type { Shell, ShellActions } from './ui/kit'
import { colors } from './ui/tokens'
import { t, type Units } from './content/i18n'
import { fromLen, fromWeight, toLen, toWeight } from './content/units'
import { PackScene } from './app/packScene'
import { addHistory, clearHistory, formatDate, loadHistory } from './app/history'
import { parse, adviceText } from './vlezet.server'
import { parseProduct, type ParseOutcome } from './src/ai/parseProduct'
import { summarizeBefore } from './src/ai/explainAdvice'
import {
  BOX_PRESETS,
  DEFAULT_SHRINK_ALLOWANCE,
  PALLET_PRESETS,
  REGIONS,
  TRUCK_PRESETS,
  calculate,
  currencySymbol,
  customBox,
  fmt,
  type CalcInput,
  type CalcResult,
  type EstimatedField,
  type ProductDraft,
  type RegionId,
} from './src/core/index'

const PARSE_TIMEOUT_MS = 9000 // сервер сам ждёт ИИ до 8 с, дальше — локальный разбор

// ---------- оболочка: язык и единицы ----------

const shell = signal<Shell>({ lang: 'ru', units: 'metric' })
const shellOn: ShellActions = {
  setLang(lang) {
    shell.value = { ...shell.peek(), lang }
  },
  setUnits(units) {
    const prev = shell.peek().units
    if (prev === units) return
    convertForm(prev, units)
    shell.value = { ...shell.peek(), units }
  },
}
const u = (): Units => shell.peek().units

// ---------- 1. Ввод ----------

let inputText = ''
const busy = signal(false)
const hint = signal('')

const inputData = computed<InputData>(() => ({
  ...shell.value,
  text: inputText,
  examples: inputExamples.ru.examples,
  busy,
  hint: hint.value,
}))

const inputOn: InputActions = {
  ...shellOn,
  setText(text) {
    inputText = text
    if (hint.peek()) hint.value = ''
  },
  async submit() {
    const text = inputText.trim()
    if (!text || busy.peek()) return
    busy.value = true
    let outcome: ParseOutcome
    try {
      if (!online.peek()) throw new Error('offline')
      outcome = await withTimeout(parse(text), PARSE_TIMEOUT_MS)
    } catch {
      outcome = await parseProduct(text) // нет сети или бэкенд молчит — кеш примеров или разбор без ИИ
    }
    busy.value = false
    const lang = shell.peek().lang
    if (!outcome.ok) {
      const err = (outcome as { error?: string }).error
      hint.value = t(err === 'not_a_product' ? 'notAProduct' : 'emptyText', lang)
      return
    }
    fillForm(outcome.draft, outcome.source, outcome.source === 'local' ? t('noAi', lang) : '')
    openCheck()
  },
  manual() {
    fillForm({ name: '', dims: null, weight: null, quantity: null, fragile: false, canLieOnSide: true, estimated: [] }, 'manual', '')
    openCheck()
  },
  openHistory: () => openHistory(),
}

function openInput(): void {
  InputView(inputData, inputOn).named('input').open()
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    p.then(
      (v) => (clearTimeout(timer), resolve(v)),
      (e) => (clearTimeout(timer), reject(e)),
    )
  })
}

// ---------- 2. Проверка данных ----------

const ru = REGIONS[0].tariff
const form: Form = {
  name: '', l: '', w: '', h: '', weight: '', qty: '',
  fragile: false, side: true,
  boxId: 'box_60x40x40', cl: '', cw: '', ch: '',
  region: 'ru', first: String(ru.firstLiter), extra: String(ru.extraLiter), perBox: '', perKg: '4', divisor: '5000',
  shrink: String(DEFAULT_SHRINK_ALLOWANCE),
  palletId: 'euro', palletH: '180', truckId: 'truck5', palletOpen: false,
}
let estimated: EstimatedField[] = []
const source = signal('manual')
const note = signal('')
const error = signal('')
const valid = signal(false)
const rev = signal(0)

const n = (s: string): number | null => {
  const v = Number(s.replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(v) && v > 0 ? v : null
}
const s = (x: number | null | undefined) => (x === null || x === undefined ? '' : String(x))

function updateValid(): void {
  const req = [form.l, form.w, form.h, form.weight, form.qty, form.palletH]
  if (form.boxId === 'custom') req.push(form.cl, form.cw, form.ch)
  valid.value = req.every((x) => n(x) !== null)
}

function fillForm(d: ProductDraft, src: string, banner: string): void {
  form.name = d.name
  form.l = s(d.dims && toLen(d.dims.l, u()))
  form.w = s(d.dims && toLen(d.dims.w, u()))
  form.h = s(d.dims && toLen(d.dims.h, u()))
  form.weight = s(d.weight === null ? null : toWeight(d.weight, u()))
  form.qty = s(d.quantity)
  form.fragile = d.fragile
  form.side = !d.fragile && d.canLieOnSide
  estimated = [...d.estimated]
  source.value = src
  note.value = banner
  error.value = ''
  updateValid()
  rev.value++
}

/** Переключили см/кг ↔ in/lb — пересчитать введённые числа. */
function convertForm(from: Units, to: Units): void {
  const len = (x: string) => {
    const v = n(x)
    return v === null ? x : String(toLen(fromLen(v, from), to))
  }
  for (const k of ['l', 'w', 'h', 'cl', 'cw', 'ch', 'palletH', 'shrink'] as const) form[k] = len(form[k])
  const w = n(form.weight)
  if (w !== null) form.weight = String(toWeight(fromWeight(w, from), to))
  rev.value++
}

const checkData = computed<CheckData>(() => ({
  ...shell.value,
  form,
  estimated,
  source: source.value,
  note: note.value,
  error: error.value,
  valid,
  rev: rev.value,
}))

const checkOn: CheckActions = {
  ...shellOn,
  set(key, value) {
    ;(form as Record<string, unknown>)[key] = value
    if (key === 'fragile' && value) form.side = false
    if (key === 'side' && value) form.fragile = false
    if (key === 'region') {
      const tr = REGIONS.find((r) => r.id === value)!.tariff
      form.first = s(tr.firstLiter || null)
      form.extra = s(tr.extraLiter || null)
      form.perBox = s(tr.perBox || null)
      form.perKg = s(tr.perKg)
      form.divisor = s(tr.volumetricDivisor)
    }
    updateValid()
    if (typeof value !== 'string') rev.value++
  },
  show() {
    const input = buildInput()
    if (!input) return
    error.value = ''
    openResult(input)
  },
  back: () => openInput(),
  openHistory: () => openHistory(),
}

function buildInput(): CalcInput | null {
  const lang = shell.peek().lang
  updateValid()
  if (!valid.peek()) return void (error.value = t('fillRed', lang)), null
  const qty = n(form.qty)!
  if (!Number.isInteger(qty)) return void (error.value = t('qtyInteger', lang)), null
  const len = (x: string) => fromLen(n(x)!, u())
  const region = REGIONS.find((r) => r.id === form.region)!
  const tariff =
    form.region === 'world'
      ? { ...region.tariff, perKg: n(form.perKg) ?? 0, volumetricDivisor: n(form.divisor) ?? 5000 }
      : { ...region.tariff, firstLiter: n(form.first) ?? 0, extraLiter: n(form.extra) ?? 0, perBox: n(form.perBox) ?? 0 }
  const pallet = PALLET_PRESETS.find((p) => p.id === form.palletId) ?? PALLET_PRESETS[0]
  return {
    product: {
      name: form.name.trim() || (lang === 'en' ? 'Product' : 'Товар'),
      dims: { l: len(form.l), w: len(form.w), h: len(form.h) },
      weight: fromWeight(n(form.weight)!, u()),
      quantity: qty,
      fragile: form.fragile,
      canLieOnSide: !form.fragile && form.side,
      estimated,
    },
    box:
      form.boxId === 'custom'
        ? customBox({ l: len(form.cl), w: len(form.cw), h: len(form.ch) })
        : BOX_PRESETS.find((b) => b.id === form.boxId) ?? BOX_PRESETS[2],
    boxPresets: BOX_PRESETS,
    pallet: { ...pallet, maxHeight: Math.max(pallet.base.h + 10, len(form.palletH)) },
    truck: TRUCK_PRESETS.find((x) => x.id === form.truckId) ?? TRUCK_PRESETS[1],
    tariff,
    shrinkAllowance: n(form.shrink) === null ? 0 : len(form.shrink),
  }
}

function openCheck(): void {
  CheckView(checkData, checkOn).named('check').open()
}

// ---------- 3. Результат: 3D-сцена + панель ----------

const calc = signal<{ input: CalcInput; result: CalcResult } | null>(null)
const view = signal<PackView>('box')
const aiTexts = signal<(string | null)[]>([])
const picked = signal(-1)

const resultData = computed<ResultData>(() => ({
  ...shell.value,
  calc: calc.value,
  view: view.value,
  aiTexts: aiTexts.value,
  picked: picked.value,
}))

let pack: PackScene | null = null

const resultOn: ResultActions = {
  ...shellOn,
  setView(v) {
    view.value = v
    pack?.setView(v)
  },
  replay: () => void pack?.replay(),
  pickAdvice(i) {
    const c = calc.peek()
    const a = c?.result.advice[i]
    if (!c || !a) return
    picked.value = i
    const box = BOX_PRESETS.find((b) => b.id === a.boxId) ?? c.input.box
    // форма тоже получает новые размеры — «Изменить» покажет их
    form.l = s(toLen(a.newDims.l, u()))
    form.w = s(toLen(a.newDims.w, u()))
    form.h = s(toLen(a.newDims.h, u()))
    if (BOX_PRESETS.some((b) => b.id === a.boxId)) form.boxId = a.boxId
    estimated = estimated.filter((e) => e !== 'dims')
    setTimeout(
      () => openResult({ ...c.input, box, product: { ...c.input.product, dims: a.newDims, estimated } }),
      200,
    )
  },
  edit: () => openCheck(),
  newCalc: () => openInput(),
  openHistory: () => openHistory(),
}

function sceneOnce(): PackScene {
  if (pack) return pack
  const p = new PackScene()
  const top = UIWidget(ResultTabs(resultData, resultOn))
    .named('result')
    .style({ top: 'safe-top', left: 16, right: 16, pt: 8 })
  const panel = UIWidget(UIScrollable(UIColumn(ResultPanel(resultData, resultOn)).style({ p: 16, pb: 28 })).style({ flexGrow: 1 }))
    .named('panel')
    .style({ bottom: 0, left: 0, right: 0, height: '52%', bgColor: colors.bg, borderRadius: 20 })
  p.scene.widgets(top, panel)
  pack = p
  return p
}

function openResult(input: CalcInput): void {
  const result = calculate(input)
  console.log(
    `result perBox=${result.inBox.count} boxes=${result.boxesTotal} pallets=${result.palletsTotal} trucks=${result.trucksTotal} advice=${result.advice.length}`,
  )
  calc.value = { input, result }
  aiTexts.value = []
  picked.value = -1
  addHistory(input, result, form.region as RegionId, currencySymbol(input.tariff.currency))
  const p = sceneOnce()
  p.show(input, result, view.peek())
  // повторный open() уже открытой сцены сбрасывает её виджеты — открываем только при переходе
  if (Scene.active !== p.scene) p.scene.open()
  askAiForAdvice()
}

/** Тексты советов от ИИ; без сети или при ошибке остаётся шаблон ядра. */
function askAiForAdvice(): void {
  const c = calc.peek()
  if (!c || !c.result.advice.length || !online.peek()) return
  const before = summarizeBefore(c.result, currencySymbol(c.input.tariff.currency))
  c.result.advice.forEach(async (a, i) => {
    try {
      const out = await adviceText(c.input.product, before, c.input.box.name, a)
      if (calc.peek() !== c || out.source !== 'llm') return
      const next = aiTexts.peek().slice()
      next[i] = out.text
      aiTexts.value = next
    } catch {
      // шаблонный текст уже на экране
    }
  })
}

// ---------- 4. История ----------

const historyRev = signal(0)
const historyData = computed<HistoryData>(() => {
  historyRev.value
  return {
    ...shell.value,
    items: loadHistory().map((e) => ({
      name: e.summary.name,
      date: formatDate(e.at),
      line: `${e.summary.perBox} / ${e.summary.boxesTotal} / ${e.summary.palletsTotal} · ${fmt(e.summary.costTotal)} ${e.summary.currency}`,
    })),
  }
})

const historyOn: HistoryActions = {
  ...shellOn,
  back: () => openInput(),
  open(i) {
    const e = loadHistory()[i]
    if (!e) return
    const inp = e.input
    fillForm({ ...inp.product }, 'history', '')
    form.boxId = BOX_PRESETS.some((b) => b.id === inp.box.id) ? inp.box.id : 'custom'
    if (form.boxId === 'custom') {
      form.cl = s(toLen(inp.box.outer.l, u()))
      form.cw = s(toLen(inp.box.outer.w, u()))
      form.ch = s(toLen(inp.box.outer.h, u()))
    }
    form.region = e.region
    form.palletId = inp.pallet.id ?? 'euro'
    form.palletH = s(toLen(inp.pallet.maxHeight, u()))
    form.truckId = inp.truck?.id ?? 'truck5'
    openResult(inp)
  },
  clear() {
    clearHistory()
    historyRev.value++
  },
}

function openHistory(): void {
  historyRev.value++
  HistoryView(historyData, historyOn).named('history').open()
}

openInput()
