// Экраны: ввод → проверка данных → результат в 3D.
// Вёрстка нейтральная; цвета и размеры — в theme.ts, их меняет дизайн.

import { BOX_PRESETS, fmt, type Advice, type ProductDraft } from '../src/core/index'
import { parseProduct, type ParseOutcome } from '../src/ai/parseProduct'
import { DEMO_PHRASES } from '../src/ai/demoCache'
import { draftToProduct } from '../src/ai/validate'
import { summarizeBefore } from '../src/ai/explainAdvice'
import { parse, adviceText } from '../vlezet.server'
import { PackScene, type PackView } from './packScene'
import { box, calc, draft, num, parseSource, product, recalc, shrink, tariff } from './state'
import { button, colors, input as inputStyle, text } from './theme'

// ---------- 1. Ввод ----------

export function homeScreen(): UIScreen {
  const status = signal('')
  const busy = signal(false)
  const phrase = UIInput({ ...inputStyle, placeholder: 'Например: 500 кружек, 10×10×12 см, 400 г' }).named('phrase')

  const submit = async (raw: string) => {
    const t = raw.trim()
    if (!t || busy.peek()) return
    busy.value = true
    status.value = 'Разбираю…'
    let outcome: ParseOutcome
    try {
      outcome = online.peek() ? await parse(t) : await parseProduct(t)
    } catch {
      outcome = await parseProduct(t) // бэкенд недоступен — кеш демо или локальный разбор
    }
    busy.value = false
    if (!outcome.ok) {
      status.value = outcome.error === 'not_a_product' ? 'Опишите товар: размеры, вес, количество' : 'Введите описание товара'
      return
    }
    status.value = ''
    draft.value = outcome.draft
    parseSource.value = outcome.source
    checkScreen().open()
  }

  phrase.onSubmit((v) => submit(v))

  return UIScreen(
    UIText('Влезет?').style(text.title),
    UIText('Сколько товара влезет в короб и на паллету и как платить меньше за логистику').style(text.muted),
    phrase,
    UIColumn(
      DEMO_PHRASES.map((p, i) =>
        UIButton(UIText(p).style(text.body))
          .named(`demo-${i}`)
          .style({ ...button.secondary, alignItems: 'flex-start' })
          .onClick(() => {
            phrase.value = p
            submit(p)
          }),
      ),
    ).style({ gap: 8 }),
    UIButton(UIText(() => (busy.value ? 'Разбираю…' : 'Рассчитать')).style({ ...text.body, fontWeight: 700 }))
      .named('calc')
      .style(button.primary)
      .onClick(() => submit(phrase.value)),
    UIText(() => status.value).named('status').style({ ...text.muted, color: colors.warn }),
    UIButton(UIText('Ввести размеры вручную').style(text.muted))
      .named('manual')
      .style({ alignSelf: 'center' })
      .onClick(() => {
        draft.value = emptyDraft()
        parseSource.value = 'manual'
        checkScreen().open()
      }),
  )
    .named('home')
    .style({ bgColor: colors.bg, p: 20, pt: 'safe-top', gap: 14 })
}

function emptyDraft(): ProductDraft {
  return { name: 'Товар', dims: null, weight: null, quantity: null, fragile: false, canLieOnSide: true, estimated: [] }
}

// ---------- 2. Проверка данных ----------

export function checkScreen(): UIScreen {
  const d = draft.peek() ?? emptyDraft()
  const fragile = signal(d.fragile)
  const error = signal('')
  const estimated = d.estimated

  const field = (label: string, name: string, value: number | null, mark = false) => {
    const el = UIInput({ ...inputStyle, type: 'decimal' }).named(name)
    el.value = value === null ? '' : String(value)
    return {
      el,
      view: UIColumn(
        UIText(mark ? `${label} · оценка ИИ` : label).style({ ...text.muted, color: mark ? colors.estimated : colors.muted }),
        el,
      ).style({ gap: 4, flexGrow: 1 }),
    }
  }

  const dimsMark = estimated.includes('dims')
  const l = field('Длина, см', 'len', d.dims?.l ?? null, dimsMark)
  const w = field('Ширина, см', 'wid', d.dims?.w ?? null, dimsMark)
  const h = field('Высота, см', 'hei', d.dims?.h ?? null, dimsMark)
  const kg = field('Вес 1 шт, кг', 'weight', d.weight, estimated.includes('weight'))
  const qty = field('Штук в поставке', 'qty', d.quantity)
  const t = tariff.peek()
  const first = field('₽ за 1-й литр', 'first-liter', t.firstLiter)
  const extra = field('₽ за след. литр', 'extra-liter', t.extraLiter)
  const perBox = field('₽ за короб', 'per-box', t.perBox || null)
  const shr = field('Можно ужать упаковку на, см', 'shrink', shrink.peek() || null)

  const show = () => {
    const dims = { l: num(l.el.value), w: num(w.el.value), h: num(h.el.value) }
    const weight = num(kg.el.value)
    const q = num(qty.el.value)
    if (!dims.l || !dims.w || !dims.h) return void (error.value = 'Укажите все три размера')
    if (!weight) return void (error.value = 'Укажите вес одной штуки')
    if (!q || !Number.isInteger(q)) return void (error.value = 'Количество — целое число')
    const p = draftToProduct({
      ...d,
      dims: { l: dims.l, w: dims.w, h: dims.h },
      weight,
      quantity: q,
      fragile: fragile.peek(),
      canLieOnSide: !fragile.peek() && d.canLieOnSide,
    })
    if (!p) return void (error.value = 'Не хватает данных')
    tariff.value = { firstLiter: num(first.el.value) ?? 0, extraLiter: num(extra.el.value) ?? 0, perBox: num(perBox.el.value) ?? 0 }
    shrink.value = num(shr.el.value) ?? 0
    error.value = ''
    openResult(p)
  }

  return UIScreen(
    UIScrollable(
      UIColumn(
        UIText(d.name).style(text.title),
        UIText(sourceLabel(parseSource.peek())).style(text.muted),
        UIRow(l.view, w.view, h.view).style({ gap: 8 }),
        UIRow(kg.view, qty.view).style({ gap: 8 }),
        UIButton(UIText(() => (fragile.value ? 'Хрупкое, только дном вниз' : 'Можно класть боком')).style(text.body))
          .named('fragile')
          .style(button.secondary)
          .onClick(() => (fragile.value = !fragile.peek())),
        UIText('Короб').style(text.muted),
        UIRow(
          BOX_PRESETS.map((b) =>
            UIButton(UIText(b.name.replace('Короб ', '')).style(text.body))
              .named(b.id)
              .style({ ...button.secondary, flexGrow: 1, bgColor: () => (box.value.id === b.id ? colors.cardActive : colors.card) })
              .onClick(() => (box.value = b)),
          ),
        ).style({ gap: 8 }),
        UIText('Тариф — пример, проверьте свои ставки').style({ ...text.muted, color: colors.warn }),
        UIRow(first.view, extra.view).style({ gap: 8 }),
        UIRow(perBox.view, shr.view).style({ gap: 8 }),
        UIText(() => error.value).named('error').style({ ...text.muted, color: colors.error }),
        UIButton(UIText('Показать укладку').style({ ...text.body, fontWeight: 700 })).named('show').style(button.primary).onClick(show),
        UIButton(UIText('Назад').style(text.muted)).named('back').style({ alignSelf: 'center' }).onClick(() => homeScreen().open()),
      ).style({ gap: 12, p: 20, pt: 'safe-top' }),
    ).style({ flexGrow: 1 }),
  )
    .named('check')
    .style({ bgColor: colors.bg })
}

function sourceLabel(s: string): string {
  if (s === 'llm') return 'Разобрал ИИ — проверьте цифры'
  if (s === 'cache') return 'Демо-пример'
  if (s === 'manual') return 'Ввод вручную'
  return 'Разобрано без ИИ — проверьте цифры'
}

// ---------- 3. Результат: 3D + HUD ----------

let pack: PackScene | null = null
const view = signal<PackView>('box')
const aiText = signal<string | null>(null)

function openResult(p: ReturnType<typeof draftToProduct> & object): void {
  const { input, result } = recalc(p)
  console.log(`result perBox=${result.inBox.count} boxes=${result.boxesTotal} pallets=${result.palletsTotal} advice=${result.advice.length}`)
  const s = sceneOnce()
  aiText.value = null
  s.show(input, result, view.peek())
  // повторный open() уже открытой сцены сбрасывает её виджеты — открываем только при переходе
  if (Scene.active !== s.scene) s.scene.open()
  askAiForAdvice()
}

function applyAdvice(a: Advice): void {
  const p = product.peek()
  if (!p) return
  const preset = BOX_PRESETS.find((b) => b.id === a.boxId)
  if (preset) box.value = preset
  openResult({ ...p, dims: a.newDims })
}

/** Формулировка первого совета от ИИ; без сети или при ошибке остаётся шаблон из ядра. */
async function askAiForAdvice(): Promise<void> {
  const c = calc.peek()
  const p = product.peek()
  const first = c?.result.advice[0]
  if (!c || !p || !first || !online.peek()) return
  try {
    const out = await adviceText(p, summarizeBefore(c.result), c.input.box.name, first)
    if (calc.peek() === c && out.source === 'llm') aiText.value = out.text
  } catch {
    // шаблонный текст уже на экране
  }
}

function sceneOnce(): PackScene {
  if (pack) return pack
  const s = new PackScene()
  const r = () => calc.value?.result

  const stat = (name: string, label: string, value: () => string) =>
    UIColumn(UIText(value).named(name).style(text.stat), UIText(label).style(text.muted)).style({
      bgColor: colors.card,
      borderRadius: 12,
      p: 10,
      flexGrow: 1,
      gap: 2,
    })

  const top = UIWidget(
    UIRow(
      stat('per-box', 'шт в коробе', () => String(r()?.inBox.count ?? 0)),
      stat('boxes', 'коробов', () => String(r()?.boxesTotal ?? 0)),
      stat('pallets', 'паллет', () => String(r()?.palletsTotal ?? 0)),
    ).style({ gap: 8 }),
    UIText(() => {
      const x = r()
      if (!x) return ''
      return `Литраж ${fmt(x.unitLiters, 3)} л · ${fmt(x.logisticsPerUnit)} ₽/шт · всего ${fmt(x.costTotal)} ₽`
    })
      .named('cost')
      .style(text.body),
    UIText(() => (r()?.warnings ?? []).map((w) => w.message).join('\n'))
      .named('warnings')
      .style({ ...text.muted, color: colors.error }),
  )
    .named('result')
    .style({ top: 'safe-top', left: 16, right: 16, gap: 8 })

  const tab = (v: PackView, label: string) =>
    UIButton(UIText(label).style(text.body))
      .named(`view-${v}`)
      .style({ ...button.secondary, flexGrow: 1, bgColor: () => (view.value === v ? colors.cardActive : colors.card) })
      .onClick(() => {
        view.value = v
        s.setView(v)
      })

  const bottom = UIWidget(
    UIColumn(() => {
      const x = r()
      const list = x?.advice ?? []
      if (!list.length) return [UIText('Упаковка уже оптимальна для этого короба').named('no-advice').style(text.muted)]
      return list.map((a, i) =>
        UIButton(UIText(i === 0 && aiText.value ? aiText.value : a.text).style(text.body))
          .named(`advice-${i}`)
          .style({ ...button.secondary, height: 'auto', py: 10, alignItems: 'flex-start' })
          .onClick(() => applyAdvice(a)),
      )
    }).style({ gap: 8 }),
    UIRow(tab('box', 'Короб'), tab('pallet', 'Паллета')).style({ gap: 8 }),
    UIRow(
      UIButton(UIText('Повторить').style(text.body)).named('replay').style({ ...button.secondary, flexGrow: 1 }).onClick(() => s.replay()),
      UIButton(UIText('Изменить').style(text.body)).named('edit').style({ ...button.secondary, flexGrow: 1 }).onClick(() => checkScreen().open()),
      UIButton(UIText('Новый товар').style(text.body)).named('new').style({ ...button.secondary, flexGrow: 1 }).onClick(() => homeScreen().open()),
    ).style({ gap: 8 }),
  ).style({ bottom: 'safe-bottom', left: 16, right: 16, gap: 8, pb: 12 })

  s.scene.widgets(top, bottom)
  pack = s
  return s
}
