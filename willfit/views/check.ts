import { colors, type } from "../ui/tokens"
import { Header, PrimaryButton, Card, CardTitle, Chip, Banner, NumField, LinkButton, type Live, type Shell, type ShellActions } from "../ui/kit"
import { t, type Key, type Lang } from "../content/i18n"
import { lenUnit, weightUnit } from "../content/units"
import type { EstimatedField, RegionId } from "../src/core/index"

/** Поля формы — строки в единицах показа (см/кг или in/lb). Ядро получает см/кг из store. */
export type Form = {
    name: string, l: string, w: string, h: string, weight: string, qty: string
    fragile: boolean, side: boolean
    boxId: string, cl: string, cw: string, ch: string
    region: RegionId, first: string, extra: string, perBox: string, perKg: string, divisor: string, shrink: string
    palletId: string, palletH: string, truckId: string, palletOpen: boolean
}

export type Data = Shell & {
    form: Form // один и тот же объект: ввод текста меняет его без перерисовки экрана
    estimated: EstimatedField[]
    source: string
    note: string // «Разобрали без ИИ, проверьте поля»
    error: string
    valid: Live<boolean>
    rev: number // меняется при выборе чипов — перерисовать форму
}
export type Actions = ShellActions & {
    set<K extends keyof Form>(key: K, value: Form[K]): void
    show(): void
    back(): void
    openHistory(): void
}

const sampleForm = (): Form => ({
    name: "Кружка керамическая", l: "10", w: "10", h: "12", weight: "0.4", qty: "500",
    fragile: true, side: false,
    boxId: "box_60x40x40", cl: "", cw: "", ch: "",
    region: "ru", first: "46", extra: "14", perBox: "", perKg: "4", divisor: "5000", shrink: "1",
    palletId: "euro", palletH: "180", truckId: "truck5", palletOpen: false,
})

export const examples: Record<string, Data> = {
    "ru": { lang: "ru", units: "metric", form: sampleForm(), estimated: ["weight"], source: "llm", note: "", error: "", valid: { value: true }, rev: 0 },
    "no-ai-empty": {
        lang: "ru", units: "metric", form: { ...sampleForm(), h: "", qty: "", palletOpen: true }, estimated: [], source: "local",
        note: "Разобрали без ИИ, проверьте поля", error: "", valid: { value: false }, rev: 0,
    },
    "en-world": {
        lang: "en", units: "imperial", form: { ...sampleForm(), l: "3.94", w: "3.94", h: "4.72", weight: "0.88", region: "world" },
        estimated: ["dims"], source: "llm", note: "", error: "", valid: { value: true }, rev: 0,
    },
}

const BOXES: Array<[string, Key]> = [["box_30x20x20", "boxSmall"], ["box_40x30x30", "boxMedium"], ["box_60x40x40", "boxLarge"]]
const REGIONS: Array<[RegionId, Key]> = [["ru", "regionRu"], ["kz", "regionKz"], ["world", "regionWorld"]]
const PALLETS: Array<[string, string]> = [["euro", "Евро 120×80 / Euro"], ["us", "US 48×40 in"]]
const TRUCKS: Array<[string, Key]> = [["van", "truckVan"], ["truck5", "truck5"], ["semi", "truckSemi"]]

const currencyOf = (r: RegionId) => (r === "kz" ? "₸" : r === "world" ? "$" : "₽")

function sourceKey(s: string): Key {
    if (s === "llm") return "sourceLlm"
    if (s === "cache") return "sourceCache"
    if (s === "manual") return "sourceManual"
    if (s === "history") return "sourceHistory"
    return "sourceLocal"
}

export const View = (data: Live<Data>, on: Actions) => {
    const L = (): Lang => data.value.lang
    const row = (...kids: any[]) => UIRow(...kids).style({ gap: 8 })
    const chips = (...kids: any[]) => UIRow(...kids).style({ gap: 8, flexWrap: "wrap" })

    const form = () => {
        const d = data.value
        const f = d.form
        const lang = d.lang
        const lu = lenUnit(d.units)
        const wu = weightUnit(d.units)
        const est = (k: EstimatedField) => (d.estimated.includes(k) ? () => t("aiEstimate", lang) : undefined)
        const txt = (k: keyof Form) => (v: string) => on.set(k, v as never)
        const cur = currencyOf(f.region)
        const world = f.region === "world"

        const kids: any[] = []
        if (d.note) kids.push(Banner(() => d.note).named("note"))
        kids.push(UIText(t(sourceKey(d.source), lang)).style({ ...type.small, color: colors.textMuted }))

        const nameEl = UIInput({ ...type.body, color: colors.text, height: 44, px: 12, borderRadius: 12, bgColor: colors.bg, borderWidth: 1, borderColor: colors.border, placeholder: t("name", lang) }).named("name")
        nameEl.value = f.name
        nameEl.onChange(txt("name"))
        kids.push(Card(
            CardTitle(() => t("product", lang)),
            nameEl,
            row(
                NumField(() => `${t("length", lang)}, ${lu}`, "len", f.l, txt("l"), { required: true, estimate: est("dims") }),
                NumField(() => `${t("width", lang)}, ${lu}`, "wid", f.w, txt("w"), { required: true, estimate: est("dims") }),
                NumField(() => `${t("height", lang)}, ${lu}`, "hei", f.h, txt("h"), { required: true, estimate: est("dims") }),
            ),
            row(
                NumField(() => `${t("weight", lang)}, ${wu}`, "weight", f.weight, txt("weight"), { required: true, estimate: est("weight") }),
                NumField(() => t("quantity", lang), "qty", f.qty, txt("qty"), { required: true }),
            ),
            chips(
                Chip(() => t("fragile", lang), () => f.fragile).named("fragile").onClick(() => on.set("fragile", !f.fragile)),
                Chip(() => t("canLieOnSide", lang), () => f.side).named("side").onClick(() => on.set("side", !f.side)),
            ),
        ))

        const boxCard: any[] = [
            CardTitle(() => t("box", lang)),
            chips(
                ...BOXES.map(([id, key]) => Chip(() => t(key, lang), () => f.boxId === id).named(id).onClick(() => on.set("boxId", id))),
                Chip(() => t("boxCustom", lang), () => f.boxId === "custom").named("box-custom").onClick(() => on.set("boxId", "custom")),
            ),
        ]
        if (f.boxId === "custom") {
            boxCard.push(row(
                NumField(() => `${t("length", lang)}, ${lu}`, "box-l", f.cl, txt("cl"), { required: true }),
                NumField(() => `${t("width", lang)}, ${lu}`, "box-w", f.cw, txt("cw"), { required: true }),
                NumField(() => `${t("height", lang)}, ${lu}`, "box-h", f.ch, txt("ch"), { required: true }),
            ))
        }
        boxCard.push(UIText(t("boxLimit", lang)).style({ ...type.small, color: colors.textMuted }))
        kids.push(Card(...boxCard))

        kids.push(Card(
            CardTitle(() => t("region", lang)),
            chips(...REGIONS.map(([id, key]) => Chip(() => t(key, lang), () => f.region === id).named(`region-${id}`).onClick(() => on.set("region", id)))),
            UIText(t(world ? "byDimWeight" : "byLiters", lang)).style({ ...type.small, color: colors.textMuted }),
            world
                ? row(
                    NumField(() => t("perKg", lang), "per-kg", f.perKg, txt("perKg")),
                    NumField(() => t("divisor", lang), "divisor", f.divisor, txt("divisor")),
                )
                : row(
                    NumField(() => `${cur} ${t("firstLiter", lang)}`, "first-liter", f.first, txt("first")),
                    NumField(() => `${cur} ${t("extraLiter", lang)}`, "extra-liter", f.extra, txt("extra")),
                    NumField(() => `${cur} ${t("perBox", lang)}`, "per-box", f.perBox, txt("perBox")),
                ),
            UIText(t("approx", lang)).style({ ...type.small, color: colors.warn }),
            NumField(() => `${t("shrink", lang)}, ${lu}`, "shrink", f.shrink, txt("shrink")),
        ))

        const pt: any[] = [
            UIButton(UIText(`${t("palletTruck", lang)} ${f.palletOpen ? "▾" : "▸"}`).style({ ...type.bodyStrong, color: colors.text }))
                .named("pallet-toggle").style({ justifyContent: "flex-start" }).onClick(() => on.set("palletOpen", !f.palletOpen)),
        ]
        if (f.palletOpen) {
            pt.push(
                chips(...PALLETS.map(([id, label]) => Chip(() => label, () => f.palletId === id).named(`pallet-${id}`).onClick(() => on.set("palletId", id)))),
                NumField(() => `${t("palletHeight", lang)}, ${lu}`, "pallet-height", f.palletH, txt("palletH"), { required: true }),
                UIText(t("truck", lang)).style({ ...type.small, color: colors.textMuted }),
                chips(...TRUCKS.map(([id, key]) => Chip(() => t(key, lang), () => f.truckId === id).named(`truck-${id}`).onClick(() => on.set("truckId", id)))),
            )
        }
        kids.push(Card(...pt))
        if (d.error) kids.push(UIText(d.error).named("error").style({ ...type.small, color: colors.danger }))
        return kids
    }

    return UIScreen(
        Header(() => t("check", L()), data, on, { back: on.back, history: on.openHistory }),
        UIScrollable(UIColumn(form).style({ gap: 12, pb: 16 })).style({ flexGrow: 1, px: 16 }),
        UIColumn(
            PrimaryButton(() => t("show", L()))
                .named("show")
                .style({ opacity: () => (data.value.valid.value ? 1 : 0.45) })
                .onClick(on.show),
        ).style({ px: 16, pt: 12, pb: "comfort-bottom" }),
    ).style({ bgColor: colors.bg })
}
