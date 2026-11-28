import { colors, type, radius } from "../ui/tokens"
import { Header, Placeholder, GhostButton, type Live, type Shell, type ShellActions } from "../ui/kit"
import { t } from "../content/i18n"

export type Item = { name: string, date: string, line: string }

export type Data = Shell & { items: Item[] }
export type Actions = ShellActions & { back(): void, open(index: number): void, clear(): void }

export const examples: Record<string, Data> = {
    "ru": {
        lang: "ru", units: "metric",
        items: [
            { name: "Кружка керамическая", date: "28.11 16:40", line: "45 шт/короб · 12 коробов · 1 паллета · 30 000 ₽" },
            { name: "Футболка в пакете", date: "28.11 15:12", line: "72 шт/короб · 3 короба · 1 паллета · 9 200 ₽" },
        ],
    },
    "empty": { lang: "en", units: "imperial", items: [] },
}

export const View = (data: Live<Data>, on: Actions) => UIScreen(
    Header(() => t("history", data.value.lang), data, on, { back: on.back }),
    UIScrollable(
        UIColumn(() => {
            const d = data.value
            if (!d.items.length) {
                return [Placeholder(assetIcon("tabler:history"), () => t("historyEmpty", d.lang), () => t("historyHint", d.lang)).named("history-empty")]
            }
            return [
                ...d.items.map((it, i) =>
                    UIButton(
                        UIRow(
                            UIText(it.name).style({ ...type.bodyStrong, color: colors.text, flexGrow: 1, flexShrink: 1 }),
                            UIText(it.date).style({ ...type.small, color: colors.textMuted }),
                        ).style({ gap: 8, alignSelf: "stretch" }),
                        UIText(it.line).style({ ...type.small, color: colors.textMuted }),
                    )
                        .named(`history-${i}`)
                        .style({
                            flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start", height: "auto", gap: 4, p: 14,
                            bgColor: colors.surface, borderRadius: radius, border: `1px solid ${colors.border}`, $pressed: { opacity: 0.85 },
                        })
                        .onClick(() => on.open(i)),
                ),
                GhostButton(() => t("clear", d.lang)).named("history-clear").onClick(on.clear),
            ]
        }).style({ gap: 8, pb: "comfort-bottom" }),
    ).style({ flexGrow: 1, px: 16 }),
).style({ bgColor: colors.bg })
