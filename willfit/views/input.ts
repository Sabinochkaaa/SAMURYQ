import { colors, type, radius } from "../ui/tokens"
import { Header, PrimaryButton, Chip, LinkButton, type Live, type Shell, type ShellActions } from "../ui/kit"
import { t } from "../content/i18n"

export type Data = Shell & {
    text: string // начальный текст поля
    examples: string[]
    busy: Live<boolean>
    hint: string // «Опишите товар…» под полем
}
export type Actions = ShellActions & {
    setText(text: string): void
    submit(): void
    manual(): void
    openHistory(): void
}

const EXAMPLES = ["500 кружек, 10×10×12 см, 400 г", "200 футболок в пакетах 30×25×3 см", "1000 mugs 4×4×5 in, 14 oz"]

export const examples: Record<string, Data> = {
    "ru": { lang: "ru", units: "metric", text: "", examples: EXAMPLES, busy: { value: false }, hint: "" },
    "en": { lang: "en", units: "imperial", text: EXAMPLES[2], examples: EXAMPLES, busy: { value: false }, hint: "" },
    "not-a-product": { lang: "ru", units: "metric", text: "привет", examples: EXAMPLES, busy: { value: false }, hint: "Опишите товар: что это, размеры, вес, количество" },
}

export const View = (data: Live<Data>, on: Actions) => {
    const L = () => data.value.lang
    const text = signal(data.value.text)
    const dots = signal("")
    let ticker: number | undefined

    const area = UITextArea({
        ...type.body, color: colors.text, bgColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border,
        minHeight: 110, maxHeight: 200, px: 14, py: 12, maxLength: 300, placeholder: t("inputPlaceholder", L()),
    }).named("phrase")
    area.value = data.value.text
    area.onChange((v) => { text.value = v; on.setText(v) })

    const canSubmit = () => text.value.trim().length > 0 && !data.value.busy.value
    const label = () => {
        if (!data.value.busy.value) {
            if (ticker !== undefined) { clearInterval(ticker); ticker = undefined; dots.value = "" }
            return t("toResult", L())
        }
        if (ticker === undefined) ticker = setInterval(() => (dots.value = dots.peek().length >= 3 ? "" : dots.peek() + "."), 300)
        return `${t("calculating", L())}${dots.value}`
    }

    return UIScreen(
        Header(() => t("input", L()), data, on, { history: on.openHistory }),
        UIScrollable(
            UIColumn(
                UIText(() => t("inputTitle", L())).style({ ...type.h2, color: colors.text }),
                area,
                UIText(() => data.value.hint).named("hint").style({ ...type.small, color: colors.danger }),
                UIText(() => t("examples", L())).style({ ...type.small, color: colors.textMuted }),
                UIRow(
                    data.value.examples.map((p, i) =>
                        Chip(() => p, () => text.value === p).named(`chip-${i}`).onClick(() => {
                            area.value = p
                            text.value = p
                            on.setText(p)
                        }),
                    ),
                ).style({ gap: 8, flexWrap: "wrap" }),
                LinkButton(() => t("manual", L())).named("manual").style({ alignSelf: "flex-start" }).onClick(on.manual),
            ).style({ gap: 12, pb: 16 }),
        ).style({ flexGrow: 1, px: 16 }),
        UIColumn(
            PrimaryButton(label)
                .named("calc")
                .style({ opacity: () => (canSubmit() ? 1 : 0.45) })
                .onClick(() => { if (canSubmit()) on.submit() }),
        ).style({ px: 16, pt: 12, pb: "comfort-bottom" }),
    ).style({ bgColor: colors.bg })
}
