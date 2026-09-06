/**
 * Models return MCQ options in wildly inconsistent shapes: sometimes four clean
 * "A. …" strings, sometimes one string with pipe separators, sometimes a single
 * run of text with embedded "A." markers. This coerces all of those into four
 * "A. " … "D. " prefixed entries.
 *
 * Extracted from ExamPaperViewer.tsx so the generator can use it too.
 */
export function normalizeMcqOptions(options?: string[] | null): string[] {
  if (!options || options.length === 0) return []

  const cleaned = options.map((o) => (o ?? "").toString().trim()).filter(Boolean)
  if (cleaned.length === 0) return []

  const combined = cleaned.join(" | ").replace(/\s+/g, " ").trim()

  let parts: string[]

  if (cleaned.length === 4 && cleaned.every((p) => /^[A-D]\.\s+/.test(p))) {
    parts = cleaned
  } else if (combined.includes("|")) {
    parts = combined.split("|").map((p) => p.trim()).filter(Boolean)
  } else if ((combined.match(/\b[A-D]\./g) || []).length >= 2) {
    parts = combined.split(/(?=\b[A-D]\.\s)/g).map((p) => p.trim()).filter(Boolean)
  } else {
    parts = cleaned
  }

  if (parts.length < 2) parts = cleaned

  const withPrefixes = parts.map((p, idx) => {
    const letter = String.fromCharCode(65 + idx)
    const normalized = p.replace(/^([A-D])\s*[)\-:.]\s*/i, "$1. ")
    return /^[A-D]\.\s+/.test(normalized) ? normalized : `${letter}. ${normalized}`
  })

  const first4 = withPrefixes.slice(0, 4)
  return first4.length === 4 ? first4 : withPrefixes
}
