// Экраны: Ввод → Проверка данных → Результат (3D + цифры) и История.
// Вёрстка нейтральная; цвета и размеры — в theme.ts, их меняет дизайн.
// Без интернета работают ручной ввод, разбор фразы, расчёт, 3D и история.

import {
  BOX_PRESETS,
  PALLET_PRESETS,
  REGIONS,
  TRUCK_PRESETS,
  customBox,
  fmt,
  type Advice,
  type Dims,
  type Product,
  type ProductDraft,
  type RegionId,
} from '../src/core/index'
import { parseProduct, type ParseOutcome } from '../src/ai/parseProduct'
import { DEMO_PHRASES } from '../src/ai/demoCache'
import { summarizeBefore } from '../src/ai/explainAdvice'
import { parse, adviceText } from '../vlezet.server'
import { PackScene, type PackView } from './packScene'
import { addHistory, formatDate, loadHistory, clearHistory, type HistoryEntry } from './history'
import {
  box,
  calc,
  currency,
  draft,
  num,
  pallet,
  parseNote,
  parseSource,
  product,
  recalc,
  regionId,
  restoreInput,
  shrink,
  tariff,
  truck,
} from './state'
import { button, card, chip, colors, disabledOpacity, input as inputStyle, text } from './theme'

const PARSE_TIMEOUT_MS = 9000 // сервер сам ждёт ИИ до 8 с, дальше локальный разбор

// ---------- 1. Ввод ----------

export function homeScreen(): UIScreen {
  const phraseText = signal('')
  const busy = signal(false)
  const dots = signal('')
  const hint = signal('')

  const { height: _h, ...areaBase } = inputStyle
  const area = UITextArea({
    ...areaBase,
    minHeight: 96,
    maxHeight: 180,
    py: 10,
    maxLength: 300,
    placeholder: '500 кружек, упаковка 10×10×12 см, 400 г',
  }).named('phrase')
  area.onChange((v) => {
    phraseText.value = v
    if (hint.peek()) hint.value = ''
  })

  const canSubmit = () => phraseText.value.trim().length > 0 && !busy.value

  const submit = async () => {
    const t = area.value.trim()
    if (!t || busy.peek()) return
    busy.value = true
    const ticker = setInterval(() => (dots.value = dots.peek().length >= 3 ? '' : dots.peek() + '.'), 300)
    let outcome: ParseOutcome
    try {
      if (!online.peek()) throw new Error('offline')
      outcome = await withTimeout(parse(t), PARSE_TIMEOUT_MS)
    } catch {
      outcome = await parseProduct(t) // нет сети или бэкенд молчит — кеш демо или локальный разбор
    }
    clearInterval(ticker)
    busy.value = false
    if (!outcome.ok) {
      hint.value =
        outcome.error === 'not_a_product' ? 'Опишите товар: что это, размеры, вес, количество' : 'Введите описание товара'
      return
    }
    draft.value = outcome.draft
    parseSource.value = outcome.source
    parseNote.value = outcome.source === 'local' ? 'Разобрали без ИИ, проверьте поля' : ''
    checkScreen().open()
  }

  return UIScreen(
    UIScrollable(
      UIColumn(
        UIText('Сколько влезет в короб?').style(text.title),
        UIText('Опишите товар — посчитаем короба, паллеты, машины и логистику').style(text.muted),
        area,
        UIText(() => hint.value)
          .named('hint')
          .style({ ...text.muted, color: colors.error }),
        UIRow(
          DEMO_PHRASES.map((p, i) =>
            UIButton(UIText(p).style({ ...text.muted, color: colors.text }))
              .named(`chip-${i}`)
              .style(chip)
              .onClick(() => {
                area.value = p
                phraseText.value = p
                hint.value = ''
              }),
          ),
        ).style({ gap: 8, flexWrap: 'wrap' }),
        UIButton(
          UIText(() => (busy.value ? `Считаю${dots.value}` : 'Рассчитать')).style({ ...text.body, fontWeight: 700 }),
        )
          .named('calc')
          .style({ ...button.primary, opacity: () => (canSubmit() ? 1 : disabledOpacity) })
          .onClick(() => {
            if (canSubmit()) submit()
          }),
        UIRow(
          UIButton(UIText('Ввести вручную').style({ ...text.body, color: colors.accent }))
            .named('manual')
            .onClick(() => {
              draft.value = emptyDraft()
              parseSource.value = 'manual'
              parseNote.value = ''
              checkScreen().open()
            }),
          UIButton(UIText('История').style({ ...text.body, color: colors.accent }))
            .named('history')
            .onClick(() => historyScreen().open()),
        ).style({ justifyContent: 'space-between' }),
      ).style({ gap: 14, p: 20, pt: 'safe-top' }),
    ).style({ flexGrow: 1 }),
  )
    .named('home')
    .style({ bgColor: colors.bg })
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    p.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

function emptyDraft(): ProductDraft {
  return { name: 'Товар', dims: null, weight: null, quantity: null, fragile: false, canLieOnSide: true, estimated: [] }
}

// ---------- 2. Проверка данных ----------

type Label = string | (() => string)

/** Числовое поле: подпись, метка «оценка ИИ», красная рамка, если обязательное пустое. */
function numField(label: Label, name: string, init: number | null, opts: { required?: boolean; estimated?: boolean } = {}) {
  const v = signal(init === null ? '' : String(init))
  const bad = () => !!opts.required && num(v.value) === null
  const el = UIInput({ ...inputStyle, type: 'decimal', borderWidth: 1 }).named(name)
  const paint = () => el.style({ borderColor: bad() ? colors.error : colors.border })
  el.value = v.peek()
  paint()
  el.onChange((x) => {
    v.value = x
    paint()
  })
  const head: UINode[] = [UIText(label).style(text.muted)]
  if (opts.estimated) head.push(aiMark())
  return {
    v,
    bad,
    set(x: number) {
      el.value = x ? String(x) : ''
      v.value = el.value
      paint()
    },
    view: UIColumn(UIRow(head).style({ gap: 6, alignItems: 'center' }), el).style({ gap: 4, flexGrow: 1, flexBasis: 0 }),
  }
}

function aiMark(): UINode {
  return UIRow(UIText('оценка ИИ').style({ fontSize: 11, fontWeight: 700, color: colors.bg })).style({
    bgColor: colors.estimated,
    borderRadius: 6,
    px: 6,
    py: 1,
  })
}

function chipButton(name: string, label: Label, active: () => boolean, onClick: () => void): UIButton {
  return UIButton(UIText(label).style({ ...text.muted, color: colors.text }))
    .named(name)
    .style({ ...chip, bgColor: () => (active() ? colors.cardActive : colors.card) })
    .onClick(onClick)
}

function section(title: string, ...children: UINode[]): UINode {
  return UIColumn(UIText(title).style({ ...text.body, fontWeight: 700 }), ...children).style(card)
}

export function checkScreen(): UIScreen {
  const d = draft.peek() ?? emptyDraft()
  const est = d.estimated
  const fragile = signal(d.fragile)
  const side = signal(!d.fragile && d.canLieOnSide)
  const error = signal('')

  const nameEl = UIInput({ ...inputStyle, placeholder: 'Название товара' }).named('name')
  nameEl.value = d.name

  const l = numField('Длина, см', 'len', d.dims?.l ?? null, { required: true, estimated: est.includes('dims') })
  const w = numField('Ширина, см', 'wid', d.dims?.w ?? null, { required: true, estimated: est.includes('dims') })
  const h = numField('Высота, см', 'hei', d.dims?.h ?? null, { required: true, estimated: est.includes('dims') })
  const kg = numField('Вес 1 шт, кг', 'weight', d.weight, { required: true, estimated: est.includes('weight') })
  const qty = numField('Количество, шт', 'qty', d.quantity, { required: true })

  // короб
  const custom = signal(box.peek().id === 'custom')
  const cb = box.peek()
  const cl = numField('Д, см', 'box-l', custom.peek() ? cb.outer.l : null, { required: true })
  const cw = numField('Ш, см', 'box-w', custom.peek() ? cb.outer.w : null, { required: true })
  const ch = numField('В, см', 'box-h', custom.peek() ? cb.outer.h : null, { required: true })

  // регион и тариф
  const t0 = tariff.peek()
  const cur = () => currencyOf(regionId.value)
  const first = numField(() => `${cur()} за 1-й литр`, 'first-liter', t0.firstLiter || null)
  const extra = numField(() => `${cur()} за каждый след. литр`, 'extra-liter', t0.extraLiter || null)
  const perBox = numField(() => `${cur()} за короб`, 'per-box', t0.perBox || null)
  const perKg = numField('$ за кг объёмного веса', 'per-kg', t0.perKg ?? null)
  const divisor = numField('Делитель, см³/кг', 'divisor', t0.volumetricDivisor ?? null)
  const shr = numField('Можно ужать упаковку на, см', 'shrink', shrink.peek() || null)
  const volumetric = () => regionId.value === 'world'

  const setRegion = (id: RegionId) => {
    regionId.value = id
    const t = REGIONS.find((r) => r.id === id)!.tariff
    first.set(t.firstLiter)
    extra.set(t.extraLiter)
    perBox.set(t.perBox)
    perKg.set(t.perKg ?? 0)
    divisor.set(t.volumetricDivisor ?? 5000)
  }

  // паллета и машина
  const palletOpen = signal(false)
  const palletId = signal(pallet.peek().id ?? 'euro')
  const palletH = numField('Лимит высоты паллеты, см', 'pallet-height', pallet.peek().maxHeight, { required: true })
  const truckId = signal(truck.peek().id)

  const valid = () =>
    !l.bad() &&
    !w.bad() &&
    !h.bad() &&
    !kg.bad() &&
    !qty.bad() &&
    !palletH.bad() &&
    (!custom.value || (!cl.bad() && !cw.bad() && !ch.bad()))

  const show = () => {
    if (!valid()) return void (error.value = 'Заполните поля, отмеченные красным')
    const q = num(qty.v.peek())!
    if (!Number.isInteger(q)) return void (error.value = 'Количество — целое число')
    const dims: Dims = { l: num(l.v.peek())!, w: num(w.v.peek())!, h: num(h.v.peek())! }
    const p: Product = {
      name: nameEl.value.trim() || 'Товар',
      dims,
      weight: num(kg.v.peek())!,
      quantity: q,
      fragile: fragile.peek(),
      canLieOnSide: !fragile.peek() && side.peek(),
      estimated: est,
    }
    if (custom.peek()) box.value = customBox({ l: num(cl.v.peek())!, w: num(cw.v.peek())!, h: num(ch.v.peek())! })
    const region = REGIONS.find((r) => r.id === regionId.peek())!
    tariff.value = volumetric()
      ? { ...region.tariff, perKg: num(perKg.v.peek()) ?? 0, volumetricDivisor: num(divisor.v.peek()) ?? 5000 }
      : {
          ...region.tariff,
          firstLiter: num(first.v.peek()) ?? 0,
          extraLiter: num(extra.v.peek()) ?? 0,
          perBox: num(perBox.v.peek()) ?? 0,
        }
    const pp = PALLET_PRESETS.find((x) => x.id === palletId.peek()) ?? PALLET_PRESETS[0]
    pallet.value = { ...pp, maxHeight: Math.max(pp.base.h + 10, num(palletH.v.peek())!) }
    truck.value = TRUCK_PRESETS.find((x) => x.id === truckId.peek()) ?? TRUCK_PRESETS[0]
    shrink.value = num(shr.v.peek()) ?? 0
    error.value = ''
    openResult(p)
  }

  const hide = (on: () => boolean) => ({ display: () => (on() ? 'flex' : 'none') }) as const

  return UIScreen(
    UIScrollable(
      UIColumn(
        UIText('Проверьте данные').style(text.title),
        UIRow(UIText(() => parseNote.value).style({ ...text.muted, color: colors.text }))
          .named('note')
          .style({ bgColor: colors.warnBg, borderRadius: 10, p: 10, ...hide(() => parseNote.value !== '') }),
        UIText(sourceLabel(parseSource.peek())).style(text.muted),

        section(
          'Товар',
          nameEl,
          UIRow(l.view, w.view, h.view).style({ gap: 8 }),
          UIRow(kg.view, qty.view).style({ gap: 8 }),
          UIRow(
            chipButton('fragile', () => (fragile.value ? '✓ Хрупкий' : 'Хрупкий'), () => fragile.value, () => {
              fragile.value = !fragile.peek()
              if (fragile.peek()) side.value = false
            }),
            chipButton('side', () => (side.value ? '✓ Можно класть боком' : 'Можно класть боком'), () => side.value, () => {
              side.value = !side.peek()
              if (side.peek()) fragile.value = false
            }),
          ).style({ gap: 8, flexWrap: 'wrap' }),
        ),

        section(
          'Короб',
          UIRow(
            ...BOX_PRESETS.map((b) =>
              chipButton(b.id, b.name, () => !custom.value && box.value.id === b.id, () => {
                custom.value = false
                box.value = b
              }),
            ),
            chipButton('box-custom', 'Свои размеры', () => custom.value, () => (custom.value = true)),
          ).style({ gap: 8, flexWrap: 'wrap' }),
          UIRow(cl.view, cw.view, ch.view).style({ gap: 8, ...hide(() => custom.value) }),
          UIText('Лимит веса короба — 25 кг').style(text.muted),
        ),

        section(
          'Регион и тариф',
          UIRow(
            REGIONS.map((r) =>
              chipButton(`region-${r.id}`, r.id === 'world' ? 'Мир, $' : `${r.name}, ${currencyOf(r.id)}`, () => regionId.value === r.id, () =>
                setRegion(r.id),
              ),
            ),
          ).style({ gap: 8, flexWrap: 'wrap' }),
          UIText(() => (volumetric() ? 'Тариф по объёмному весу' : 'Тариф по литрам')).style(text.muted),
          UIRow(first.view, extra.view).style({ gap: 8, ...hide(() => !volumetric()) }),
          UIRow(perBox.view).style({ gap: 8, ...hide(() => !volumetric()) }),
          UIRow(perKg.view, divisor.view).style({ gap: 8, ...hide(volumetric) }),
          UIText('Примерные значения, укажите свои').style({ ...text.muted, color: colors.warn }),
          shr.view,
        ),

        UIColumn(
          UIButton(UIText(() => `Паллета и машина ${palletOpen.value ? '▾' : '▸'}`).style({ ...text.body, fontWeight: 700 }))
            .named('pallet-toggle')
            .style({ alignItems: 'flex-start' })
            .onClick(() => (palletOpen.value = !palletOpen.peek())),
          UIColumn(
            UIRow(
              PALLET_PRESETS.map((p) =>
                chipButton(`pallet-${p.id}`, p.name ?? '', () => palletId.value === p.id, () => (palletId.value = p.id!)),
              ),
            ).style({ gap: 8, flexWrap: 'wrap' }),
            palletH.view,
            UIText('Машина').style(text.muted),
            UIRow(
              TRUCK_PRESETS.map((t) => chipButton(`truck-${t.id}`, t.name, () => truckId.value === t.id, () => (truckId.value = t.id))),
            ).style({ gap: 8, flexWrap: 'wrap' }),
          ).style({ gap: 8, ...hide(() => palletOpen.value) }),
        ).style(card),

        UIText(() => error.value)
          .named('error')
          .style({ ...text.muted, color: colors.error }),
        UIButton(UIText('Показать').style({ ...text.body, fontWeight: 700 }))
          .named('show')
          .style({ ...button.primary, opacity: () => (valid() ? 1 : disabledOpacity) })
          .onClick(show),
        UIButton(UIText('Назад').style(text.muted)).named('back').style({ alignSelf: 'center' }).onClick(() => homeScreen().open()),
      ).style({ gap: 12, p: 16, pt: 'safe-top', pb: 32 }),
    ).style({ flexGrow: 1 }),
  )
    .named('check')
    .style({ bgColor: colors.bg })
}

function currencyOf(id: RegionId): string {
  return id === 'kz' ? '₸' : id === 'world' ? '$' : '₽'
}

function sourceLabel(s: string): string {
  if (s === 'llm') return 'Разобрал ИИ — проверьте цифры'
  if (s === 'cache') return 'Пример'
  if (s === 'manual') return 'Ввод вручную'
  if (s === 'history') return 'Из истории'
  return 'Разобрано без ИИ — проверьте цифры'
}

// ---------- 3. Результат: 3D сверху, цифры и советы снизу ----------

let pack: PackScene | null = null
const view = signal<PackView>('box')
const aiTexts = signal<(string | null)[]>([])
const picked = signal(-1)

function openResult(p: Product): void {
  const { input, result } = recalc(p)
  console.log(
    `result perBox=${result.inBox.count} boxes=${result.boxesTotal} pallets=${result.palletsTotal} trucks=${result.trucksTotal} advice=${result.advice.length}`,
  )
  addHistory(input, result, regionId.peek(), currency())
  const s = sceneOnce()
  aiTexts.value = []
  picked.value = -1
  s.show(input, result, view.peek())
  // повторный open() уже открытой сцены сбрасывает её виджеты — открываем только при переходе
  if (Scene.active !== s.scene) s.scene.open()
  askAiForAdvice()
}

/** Совет: пересобираем вход с новыми размерами и коробом, считаем заново, анимация с начала. */
function applyAdvice(a: Advice, i: number): void {
  const p = product.peek()
  if (!p) return
  picked.value = i
  const preset = BOX_PRESETS.find((b) => b.id === a.boxId)
  if (preset) box.value = preset
  setTimeout(() => openResult({ ...p, dims: a.newDims, estimated: p.estimated.filter((e) => e !== 'dims') }), 150)
}

/** Тексты советов от ИИ; без сети или при ошибке остаётся шаблон из ядра. */
async function askAiForAdvice(): Promise<void> {
  const c = calc.peek()
  const p = product.peek()
  if (!c || !p || !c.result.advice.length || !online.peek()) return
  const before = summarizeBefore(c.result, currency())
  c.result.advice.forEach(async (a, i) => {
    try {
      const out = await adviceText(p, before, c.input.box.name, a)
      if (calc.peek() !== c || out.source !== 'llm') return
      const next = aiTexts.peek().slice()
      next[i] = out.text
      aiTexts.value = next
    } catch {
      // шаблонный текст уже на экране
    }
  })
}

function shortBox(name: string): string {
  return name.replace(/^(Малый|Средний|Большой|Свой)\s*/, '')
}

function sceneOnce(): PackScene {
  if (pack) return pack
  const s = new PackScene()
  const r = () => calc.value?.result
  const cur = () => {
    calc.value // пересчитать при новом расчёте
    return currency()
  }

  const stat = (name: string, label: string, value: () => string) =>
    UIColumn(UIText(value).named(name).style(text.stat), UIText(label).style(text.muted)).style({
      bgColor: colors.card,
      borderRadius: 12,
      p: 10,
      flexGrow: 1,
      flexBasis: 0,
      gap: 2,
    })

  const tab = (v: PackView, label: string) =>
    UIButton(UIText(label).style(text.body))
      .named(`view-${v}`)
      .style({ ...button.secondary, flexGrow: 1, bgColor: () => (view.value === v ? colors.cardActive : colors.card) })
      .onClick(() => {
        view.value = v
        s.setView(v)
      })

  const top = UIWidget(
    UIRow(tab('box', 'Короб'), tab('pallet', 'Паллета'), tab('truck', 'Машина')).style({ gap: 8 }),
    UIRow(
      UIButton(UIText('↻ Повторить анимацию').style(text.muted))
        .named('replay')
        .style({ ...chip, bgColor: colors.overlay })
        .onClick(() => s.replay()),
    ).style({ justifyContent: 'flex-end' }),
  )
    .named('result')
    .style({ top: 'safe-top', left: 16, right: 16, gap: 8, pt: 8 })

  const adviceCard = (a: Advice, i: number) => {
    const base = r()?.inBox.count ?? 0
    const diff = a.perBox - base
    const d = a.newDims
    return UIButton(
      UIColumn(
        UIText(`${fmt(d.l, 1)}×${fmt(d.w, 1)}×${fmt(d.h, 1)} см · ${shortBox(a.boxName)}`).style({ ...text.body, fontWeight: 700 }),
        UIText(diff > 0 ? `+${diff} шт в коробе (${a.perBox})` : `${a.perBox} шт в коробе`).style(text.body),
        UIText(`экономия ${fmt(a.savingTotal)} ${cur()} на поставку`).style({ ...text.body, color: colors.good }),
        UIText(() => aiTexts.value[i] ?? a.text).style(text.muted),
      ).style({ gap: 4, alignItems: 'flex-start', alignSelf: 'stretch' }),
    )
      .named(`advice-${i}`)
      .style({
        height: 'auto',
        flexDirection: 'column',
        justifyContent: 'flex-start',
        bgColor: () => (picked.value === i ? colors.cardActive : colors.card),
        borderRadius: 12,
        borderWidth: 1,
        borderColor: () => (picked.value === i ? colors.accent : colors.border),
        p: 12,
        alignItems: 'stretch',
      })
      .onClick(() => applyAdvice(a, i))
  }

  const panel = UIWidget(
    UIScrollable(
      UIColumn(
        UIRow(
          stat('per-box', 'шт в коробе', () => String(r()?.inBox.count ?? 0)),
          stat('boxes', 'коробов', () => String(r()?.boxesTotal ?? 0)),
        ).style({ gap: 8 }),
        UIRow(
          stat('pallets', 'паллет / машин', () => `${r()?.palletsTotal ?? 0} / ${r()?.trucksTotal ?? 0}`),
          stat('per-unit', 'логистика за шт', () => `${fmt(r()?.logisticsPerUnit ?? 0)} ${cur()}`),
        ).style({ gap: 8 }),
        UIText(() => {
          const x = r()
          return x ? `Логистика за поставку: ${fmt(x.costTotal)} ${cur()} · литраж ${fmt(x.unitLiters, 3)} л` : ''
        })
          .named('cost')
          .style(text.muted),
        UIColumn(() =>
          (r()?.warnings ?? []).map((w, i) =>
            UIRow(UIText(`⚠ ${w.message}`).style({ ...text.body, color: colors.warn }))
              .named(`warning-${i}`)
              .style({ bgColor: colors.warnBg, borderRadius: 10, p: 10 }),
          ),
        ).style({ gap: 6 }),
        UIText('Как сэкономить').style({ ...text.body, fontWeight: 700 }),
        UIColumn(() => {
          const list = r()?.advice ?? []
          if (!list.length) return [UIText('Упаковка уже оптимальна для этого короба').named('no-advice').style(text.muted)]
          return list.map(adviceCard)
        }).style({ gap: 8 }),
        UIRow(
          UIButton(UIText('Изменить').style(text.body)).named('edit').style({ ...button.secondary, flexGrow: 1 }).onClick(() => {
            const p = product.peek()
            if (p) draft.value = { ...p }
            parseNote.value = ''
            checkScreen().open()
          }),
          UIButton(UIText('История').style(text.body)).named('to-history').style({ ...button.secondary, flexGrow: 1 }).onClick(() => historyScreen().open()),
          UIButton(UIText('Новый').style(text.body)).named('new').style({ ...button.secondary, flexGrow: 1 }).onClick(() => homeScreen().open()),
        ).style({ gap: 8 }),
      ).style({ gap: 10, p: 16, pb: 24 }),
    ).style({ flexGrow: 1 }),
  )
    .named('panel')
    .style({ bottom: 0, left: 0, right: 0, height: '52%', bgColor: colors.overlay, borderRadius: 18 })

  s.scene.widgets(top, panel)
  pack = s
  return s
}

// ---------- 4. История ----------

export function historyScreen(): UIScreen {
  const list = signal<HistoryEntry[]>(loadHistory())

  const row = (e: HistoryEntry, i: number) =>
    UIButton(
      UIColumn(
        UIRow(
          UIText(e.summary.name).style({ ...text.body, fontWeight: 700, flexGrow: 1 }),
          UIText(formatDate(e.at)).style(text.muted),
        ).style({ gap: 8 }),
        UIText(
          `${e.summary.perBox} шт/короб · ${e.summary.boxesTotal} коробов · ${e.summary.palletsTotal} паллет · ${fmt(e.summary.costTotal)} ${e.summary.currency}`,
        ).style(text.muted),
      ).style({ gap: 4, alignItems: 'stretch', flexGrow: 1 }),
    )
      .named(`history-${i}`)
      .style({ ...card, height: 'auto', flexDirection: 'column', justifyContent: 'flex-start', alignItems: 'stretch' })
      .onClick(() => {
        restoreInput(e.input, e.region)
        draft.value = { ...e.input.product }
        parseSource.value = 'history'
        openResult(e.input.product)
      })

  return UIScreen(
    UIScrollable(
      UIColumn(
        UIText('История').style(text.title),
        UIColumn(() => {
          const items = list.value
          if (!items.length) return [UIText('Здесь появятся ваши расчёты').named('history-empty').style(text.muted)]
          return items.map(row)
        }).style({ gap: 8 }),
        UIRow(
          UIButton(UIText('Назад').style(text.body)).named('history-back').style({ ...button.secondary, flexGrow: 1 }).onClick(() => homeScreen().open()),
          UIButton(UIText('Очистить').style({ ...text.body, color: colors.error }))
            .named('history-clear')
            .style({ ...button.secondary, flexGrow: 1 })
            .onClick(() => {
              clearHistory()
              list.value = []
            }),
        ).style({ gap: 8 }),
      ).style({ gap: 12, p: 16, pt: 'safe-top', pb: 32 }),
    ).style({ flexGrow: 1 }),
  )
    .named('history')
    .style({ bgColor: colors.bg })
}
