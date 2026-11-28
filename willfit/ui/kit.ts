import { colors, type, radius } from "./tokens"
import type { Lang, Units } from "../content/i18n"

export type Live<T> = { readonly value: T }
export type Shell = { lang: Lang, units: Units }
export type ShellActions = { setLang(lang: Lang): void, setUnits(units: Units): void }

const Seg = (label: string, selected: () => boolean) =>
    UIButton(UIText(label).style({ ...type.small, fontWeight: 700, color: colors.textMuted, $selected: { color: colors.onAccent } }))
        .style({ height: 32, px: 14, borderRadius: 16, $selected: { bgColor: colors.accent }, $pressed: { opacity: 0.8 } })
        .class({ selected })

const Pill = (...kids: any[]) => UIRow(...kids).style({ bgColor: colors.surface, borderRadius: 20, p: 2, border: `1px solid ${colors.border}` })

export const Header = (title: () => string, data: Live<Shell>, on: ShellActions, nav: { back?: () => void, history?: () => void }) =>
    UIColumn(
        UIRow(
            nav.back ? UIButton(UIImage(assetIcon("tabler:arrow-left")).style({ width: 22, height: 22, tintColor: colors.text }))
                .style({ width: 44, height: 44, borderRadius: 22, bgColor: colors.surface, $pressed: { opacity: 0.8 } }).onClick(nav.back).named("back") : null,
            UIText(title).style({ ...type.h1, flexGrow: 1, flexShrink: 1 }),
            nav.history ? UIButton(UIImage(assetIcon("tabler:history")).style({ width: 22, height: 22, tintColor: colors.accent }))
                .style({ width: 44, height: 44, borderRadius: 22, bgColor: colors.accentSoft, $pressed: { opacity: 0.8 } }).onClick(nav.history).named("history") : null,
        ).style({ alignItems: "center", gap: 12 }),
        UIRow(
            Pill(
                Seg("RU", () => data.value.lang === "ru").onClick(() => on.setLang("ru")).named("lang-ru"),
                Seg("EN", () => data.value.lang === "en").onClick(() => on.setLang("en")).named("lang-en"),
            ),
            Pill(
                Seg("см/кг", () => data.value.units === "metric").onClick(() => on.setUnits("metric")).named("units-metric"),
                Seg("in/lb", () => data.value.units === "imperial").onClick(() => on.setUnits("imperial")).named("units-imperial"),
            ),
        ).style({ gap: 10 }),
    ).style({ gap: 14, px: 16, pt: "comfort-top", pb: 12 })

export const PrimaryButton = (label: () => string) =>
    UIButton(UIText(label).style({ ...type.bodyStrong, color: colors.onAccent }))
        .style({ height: 54, borderRadius: radius, bgColor: colors.accent, $pressed: { opacity: 0.85 } })

export const GhostButton = (label: () => string) =>
    UIButton(UIText(label).style({ ...type.bodyStrong, color: colors.accent }))
        .style({ height: 54, borderRadius: radius, bgColor: colors.accentSoft, $pressed: { opacity: 0.85 } })

export const Placeholder = (icon: SvgSource, hint: () => string, note: () => string) =>
    UIColumn(
        UIImage(icon).style({ width: 40, height: 40, tintColor: colors.accent }),
        UIText(hint).style({ ...type.bodyStrong, textAlign: "center" }),
        UIText(note).style({ ...type.small, color: colors.textMuted, textAlign: "center" }),
    ).style({ alignItems: "center", gap: 10, p: 28, bgColor: colors.surface, borderRadius: radius, border: `1px solid ${colors.border}` })

// ---- Компоненты экранов расчёта ----

export const Card = (...kids: any[]) =>
    UIColumn(...kids).style({ bgColor: colors.surface, borderRadius: radius, p: 14, gap: 10, border: `1px solid ${colors.border}` })

export const CardTitle = (label: () => string) => UIText(label).style({ ...type.bodyStrong, color: colors.text })

export const Chip = (label: () => string, selected: () => boolean) =>
    UIButton(UIText(label).style({ ...type.small, fontWeight: 700, color: colors.text, $selected: { color: colors.onAccent } }))
        .style({ height: 36, px: 14, borderRadius: 18, bgColor: colors.bg, border: `1px solid ${colors.border}`, $selected: { bgColor: colors.accent }, $pressed: { opacity: 0.8 } })
        .class({ selected })

export const Stat = (value: () => string, label: () => string, name: string) =>
    UIColumn(UIText(value).named(name).style({ ...type.h2, color: colors.text }), UIText(label).style({ ...type.small, color: colors.textMuted }))
        .style({ bgColor: colors.surface, borderRadius: radius, p: 12, gap: 2, flexGrow: 1, flexBasis: 0, border: `1px solid ${colors.border}` })

export const Banner = (text: () => string) =>
    UIRow(UIText(text).style({ ...type.small, color: colors.warn, flexShrink: 1 })).style({ bgColor: colors.warnSoft, borderRadius: 12, p: 10 })

export const AiMark = (label: () => string) =>
    UIRow(UIText(label).style({ fontSize: 11, fontWeight: 700, color: colors.text })).style({ bgColor: colors.estimate, borderRadius: 6, px: 6, py: 1 })

export const LinkButton = (label: () => string) =>
    UIButton(UIText(label).style({ ...type.body, fontWeight: 700, color: colors.accent })).style({ height: 40, $pressed: { opacity: 0.7 } })

/** Числовое поле: подпись, метка «оценка ИИ», красная рамка, если обязательное пустое или не число. */
export const NumField = (
    label: () => string,
    name: string,
    init: string,
    onChange: (v: string) => void,
    opts: { required?: boolean, estimate?: () => string } = {},
) => {
    const isBad = (s: string) => !!opts.required && !(Number(s.replace(/\s/g, "").replace(",", ".")) > 0)
    const el = UIInput({ ...type.body, color: colors.text, type: "decimal", height: 44, px: 12, borderRadius: 12, bgColor: colors.bg, borderWidth: 1 }).named(name)
    const paint = (s: string) => el.style({ borderColor: isBad(s) ? colors.danger : colors.border })
    el.value = init
    paint(init)
    el.onChange((v) => { paint(v); onChange(v) })
    const head: any[] = [UIText(label).style({ ...type.small, color: colors.textMuted })]
    if (opts.estimate) head.push(AiMark(opts.estimate))
    return UIColumn(UIRow(...head).style({ gap: 6, alignItems: "center", flexWrap: "wrap" }), el).style({ gap: 4, flexGrow: 1, flexBasis: 0 })
}
