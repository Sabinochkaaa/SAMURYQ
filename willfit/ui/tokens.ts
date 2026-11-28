const palette = { bg: "#F3F5F9", surface: "#FFFFFF", border: "#E1E6EF", text: "#14213D", textMuted: "#6B7690", accent: "#2457F5", accentSoft: "#E3EAFE", onAccent: "#FFFFFF", danger: "#C93C3C", warn: "#9A6700", warnSoft: "#FFF4D6", good: "#1F9D63", estimate: "#F2B300" }
export const colors: { [K in keyof typeof palette]: string } = theme({ ...palette, fontFamily: font("manrope") })
export const type = {
    h1: { fontSize: 32, fontWeight: 700 }, h2: { fontSize: 22, fontWeight: 700 },
    bodyStrong: { fontSize: 16, fontWeight: 700 }, body: { fontSize: 15, fontWeight: 500 }, small: { fontSize: 13, fontWeight: 500 },
}
export const radius = 16
