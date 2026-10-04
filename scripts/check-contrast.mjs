/**
 * Verifies every foreground/background pair in the design system against the
 * WCAG floors in design.md. Colour regressions are silent otherwise: a token
 * nudged two points darker still renders, it just stops being readable.
 *
 * Usage: bun scripts/check-contrast.mjs   (exits non-zero on any failure)
 */
// OKLCH -> sRGB -> WCAG relative luminance -> contrast ratio
const f = (t) => (t <= 0.0031308 ? 12.92 * t : 1.055 * Math.pow(t, 1 / 2.4) - 0.055)
function oklch2rgb(L, C, Hdeg) {
  const h = (Hdeg * Math.PI) / 180
  const a = C * Math.cos(h), b = C * Math.sin(h)
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3
  return [
    f(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    f(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    f(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
  ].map((v) => Math.min(1, Math.max(0, v)))
}
const lum = ([r, g, b]) => {
  const c = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b)
}
const ratio = (A, B) => {
  const [a, b] = [lum(oklch2rgb(...A)), lum(oklch2rgb(...B))]
  const [hi, lo] = a > b ? [a, b] : [b, a]
  return (hi + 0.05) / (lo + 0.05)
}
const css = await Bun.file(new URL("../src/styles/tokens.css", import.meta.url)).text()
const tokenNames = {
  paper: "paper", paper2: "paper-2", paper3: "paper-3",
  rule: "rule", rule2: "rule-2", neutral: "neutral", muted: "muted",
  ink2: "ink-2", ink: "ink", accent: "accent", accentInk: "accent-ink",
  success: "success", successInk: "success-ink",
  warning: "warning", warningInk: "warning-ink",
  danger: "danger", dangerInk: "danger-ink",
}
const T = Object.fromEntries(Object.entries(tokenNames).map(([key, name]) => {
  const declaration = css.match(new RegExp(`--color-${name}:\\s*oklch\\(([^)]+)\\)`))
  if (!declaration) throw new Error(`Missing OKLCH token: --color-${name}`)
  const [lightness, chroma, hue] = declaration[1].trim().split(/\s+/)
  return [key, [parseFloat(lightness) / (lightness.endsWith("%") ? 100 : 1), Number(chroma), Number(hue)]]
}))

const checks = [
  ["ink-2 on paper", "ink2", "paper", 4.5, "body text"],
  ["ink on paper", "ink", "paper", 4.5, "headings"],
  ["muted on paper", "muted", "paper", 4.5, "secondary text"],
  ["muted on paper-2", "muted", "paper2", 4.5, "secondary text on card"],
  ["neutral on paper-2", "neutral", "paper2", 4.5, "placeholder on card"],
  ["accent on paper", "accent", "paper", 4.5, "accent text / links"],
  ["accent on paper-2", "accent", "paper2", 4.5, "accent text on card"],
  ["accent-ink on accent", "accentInk", "accent", 4.5, "text on filled CTA"],
  ["success on paper", "success", "paper", 4.5, "correct-answer text"],
  ["success on paper-2", "success", "paper2", 4.5, "correct on card"],
  ["success-ink on success", "successInk", "success", 4.5, "text on success fill"],
  ["warning on paper", "warning", "paper", 4.5, "hint text"],
  ["warning-ink on warning", "warningInk", "warning", 4.5, "text on warning fill"],
  ["danger on paper", "danger", "paper", 4.5, "wrong-answer text"],
  ["danger on paper-2", "danger", "paper2", 4.5, "wrong on card"],
  ["danger-ink on danger", "dangerInk", "danger", 4.5, "text on destructive fill"],
  ["focus(accent) on paper", "accent", "paper", 3.0, "focus ring"],
]
let fail = 0
for (const [name, a, b, min, note] of checks) {
  const r = ratio(T[a], T[b])
  const ok = r >= min
  if (!ok) fail++
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(24)} ${r.toFixed(2).padStart(6)}:1  (min ${min})  ${note}`)
}
console.log(fail ? `\n${fail} FAILING` : "\nall contrast gates pass")
process.exit(fail ? 1 : 0)
