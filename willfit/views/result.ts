import { colors, type, radius } from "../ui/tokens"
import { Header, GhostButton, Stat, Banner, Chip, type Live, type Shell, type ShellActions } from "../ui/kit"
import { t, type Lang } from "../content/i18n"
import { lenUnit, toLen } from "../content/units"
import { fmt, currencySymbol, type Advice, type CalcInput, type CalcResult } from "../src/core/index"
import { sampleInput, sampleResult } from "../content/sample"

export type PackView = "box" | "pallet" | "truck"

export type Data = Shell & {
    calc: { input: CalcInput, result: CalcResult } | null
    view: PackView
    aiTexts: (string | null)[] // тексты советов от ИИ; null — показываем шаблон ядра
    picked: number // подсвеченный совет
}
export type Actions = ShellActions & {
    setView(view: PackView): void
    replay(): void
    pickAdvice(index: number): void
    edit(): void
    newCalc(): void
    openHistory(): void
}

export const examples: Record<string, Data> = {
    "ru": { lang: "ru", units: "metric", calc: { input: sampleInput, result: sampleResult }, view: "box", aiTexts: [], picked: -1 },
    "en": { lang: "en", units: "imperial", calc: { input: sampleInput, result: sampleResult }, view: "truck", aiTexts: [], picked: 0 },
}

/** Вкладки 3D над сценой: Короб / Паллета / Машина и «Повторить анимацию». */
export const Tabs = (data: Live<Data>, on: Actions) => {
    const L = (): Lang => data.value.lang
    return UIColumn(
        UIRow(
            Chip(() => t("tabBox", L()), () => data.value.view === "box").named("view-box").style({ flexGrow: 1 }).onClick(() => on.setView("box")),
            Chip(() => t("tabPallet", L()), () => data.value.view === "pallet").named("view-pallet").style({ flexGrow: 1 }).onClick(() => on.setView("pallet")),
            Chip(() => t("tabTruck", L()), () => data.value.view === "truck").named("view-truck").style({ flexGrow: 1 }).onClick(() => on.setView("truck")),
        ).style({ gap: 8, bgColor: colors.surface, borderRadius: 22, p: 4 }),
        UIRow(
            UIButton(UIText(() => `↻ ${t("replay", L())}`).style({ ...type.small, fontWeight: 700, color: colors.accent }))
                .named("replay")
                .style({ height: 32, px: 12, borderRadius: 16, bgColor: colors.surface, $pressed: { opacity: 0.8 } })
                .onClick(on.replay),
        ).style({ justifyContent: "flex-end" }),
    ).style({ gap: 8 })
}

/** Цифры, предупреждения, советы и кнопки — под 3D-сценой. */
export const Panel = (data: Live<Data>, on: Actions) => {
    const L = (): Lang => data.value.lang
    const r = () => data.value.calc?.result
    const cur = () => currencySymbol(data.value.calc?.input.tariff.currency)

    const adviceCard = (a: Advice, i: number) => {
        const d = data.value
        const base = r()?.inBox.count ?? 0
        const diff = a.perBox - base
        const u = d.units
        const n = a.newDims
        const lang = d.lang
        return UIButton(
            UIText(`${toLen(n.l, u)}×${toLen(n.w, u)}×${toLen(n.h, u)} ${lenUnit(u)} · ${a.boxName}`).style({ ...type.bodyStrong, color: colors.text }),
            UIText(diff > 0 ? `+${diff} ${t("morePerBox", lang)} (${a.perBox})` : `${a.perBox} ${t("morePerBox", lang)}`).style({ ...type.body, color: colors.text }),
            UIText(`${t("saving", lang)} ${fmt(a.savingTotal)} ${cur()} ${t("perShipment", lang)}`).style({ ...type.body, fontWeight: 700, color: colors.good }),
            UIText(d.aiTexts[i] ?? a.text).style({ ...type.small, color: colors.textMuted }),
        )
            .named(`advice-${i}`)
            .style({
                flexDirection: "column", alignItems: "flex-start", justifyContent: "flex-start", height: "auto", gap: 4, p: 14,
                borderRadius: radius, borderWidth: d.picked === i ? 2 : 1,
                borderColor: d.picked === i ? colors.accent : colors.border,
                bgColor: d.picked === i ? colors.accentSoft : colors.surface,
                $pressed: { opacity: 0.85 },
            })
            .onClick(() => on.pickAdvice(i))
    }

    return UIColumn(
        UIRow(
            Stat(() => String(r()?.inBox.count ?? 0), () => t("perBoxStat", L()), "per-box"),
            Stat(() => String(r()?.boxesTotal ?? 0), () => t("boxesStat", L()), "boxes"),
        ).style({ gap: 8 }),
        UIRow(
            Stat(() => `${r()?.palletsTotal ?? 0} / ${r()?.trucksTotal ?? 0}`, () => t("palletsStat", L()), "pallets"),
            Stat(() => `${fmt(r()?.logisticsPerUnit ?? 0)} ${cur()}`, () => t("perUnitStat", L()), "per-unit"),
        ).style({ gap: 8 }),
        UIText(() => (r() ? `${t("totalCost", L())}: ${fmt(r()!.costTotal)} ${cur()}` : "")).named("cost").style({ ...type.small, color: colors.textMuted }),
        UIColumn(() => (r()?.warnings ?? []).map((w, i) => Banner(() => `⚠ ${w.message}`).named(`warning-${i}`))).style({ gap: 6 }),
        UIText(() => t("saveTitle", L())).style({ ...type.bodyStrong, color: colors.text }),
        UIColumn(() => {
            const list = r()?.advice ?? []
            if (!list.length) return [UIText(t("noAdvice", L())).named("no-advice").style({ ...type.small, color: colors.textMuted })]
            return list.map(adviceCard)
        }).style({ gap: 8 }),
        UIRow(
            GhostButton(() => t("edit", L())).named("edit").style({ flexGrow: 1, flexBasis: 0 }).onClick(on.edit),
            GhostButton(() => t("newCalc", L())).named("new").style({ flexGrow: 1, flexBasis: 0 }).onClick(on.newCalc),
        ).style({ gap: 8 }),
    ).style({ gap: 10 })
}

/** Для доски экранов: место 3D-сцены показано рамкой. В приложении Tabs и Panel лежат поверх настоящей 3D-сцены (main.ts). */
export const View = (data: Live<Data>, on: Actions) => UIScreen(
    Header(() => t("result", data.value.lang), data, on, { back: on.edit, history: on.openHistory }),
    UIScrollable(
        UIColumn(
            Tabs(data, on),
            UIColumn(UIText(() => t("scene3d", data.value.lang)).style({ ...type.small, color: colors.textMuted }))
                .style({ height: 220, borderRadius: radius, bgColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }),
            Panel(data, on),
        ).style({ gap: 12, pb: "comfort-bottom" }),
    ).style({ flexGrow: 1, px: 16 }),
).style({ bgColor: colors.bg })
