/**
 * Reports class-like tokens in src/ that UnoCSS cannot generate CSS for.
 *
 * The Tailwind -> UnoCSS migration's main failure mode is silent: an
 * unsupported utility produces no CSS and no error, so the page just renders
 * wrong. This walks every source file, pulls tokens out of the string literals
 * that feed className/cn()/cva, and asks the real generator which ones miss.
 *
 * Usage: bun scripts/check-uno.mjs
 * Exits non-zero if anything is unmatched.
 */
import { readFileSync } from "node:fs"
import { globSync } from "node:fs"
import { createGenerator } from "unocss"
import config from "../uno.config.ts"

const FILES = globSync("src/**/*.{astro,vue,tsx,ts}")

/*
 * Reviewed baseline. Everything here is app vocabulary that merely looks like a
 * class (storage keys, question types, package names, cva variant names, shiki
 * themes) plus the hand-written animations that live in global.css. Anything
 * NOT on this list that fails to generate is a real regression.
 *
 * ponytail: the extractor scans every string literal instead of only class
 * contexts, so this hand-reviewed allowlist is what keeps the output readable.
 * Upgrade when a new entry is not obviously app vocabulary, or when the list
 * passes ~40 entries: make extraction class-context-aware (class= / :class= /
 * cn() spans) and the allowlist mostly disappears.
 */
const KNOWN_BENIGN = new Set([
  // hand-written in src/styles/global.css
  "animate-fade-in", "animate-slide-up", "animate-bounce-subtle",
  "animation-delay-100", "animation-delay-200", "animation-delay-300",
  "animation-delay-500", "dark",
  // hand-written in global.css: the case-policy utilities
  "preserve-case", "lowercase-chrome", "eyebrow", "lit",
  // localStorage keys and settings ids
  "apa-search-provider", "api-priority", "auth-token", "auth-user",
  "current-password", "new-password", "perplexity-api-key", "perplexity-model",
  "confirm-password", "invite-code", "target-words", "ordering.\\n-",
  // exam question types and UI vocabulary
  "fill-blank", "multiple-choice", "short-answer", "true-false",
  "section-instruction", "auto-saved", "auto-saved!", "bottom-right",
  "real-time", "language-", "[x]", 'class="answer-box', "gatsby-config.*",
  // cva variant names, not classes
  "icon-sm", "icon-lg",
  // package names and shiki themes
  "class-variance-authority", "embla-carousel-react", "lucide-react",
  "react-markdown", "tailwind-merge", "vitesse-dark", "vitesse-light",
  "lucide-vue-next", "reka-ui", "vue-sonner", "embla-carousel-vue",
  "embla-carousel", "markdown-it", "cn('md-body",
  "utf-8", "width=device-width",
])

/*
 * String literals in this codebase hold plenty of things that are not classes.
 * Rather than try to detect class context precisely, skip the literals whose
 * preceding source makes their purpose obvious.
 */
const NON_CLASS_ATTR =
  /(?:data-slot|data-testid|id|name|key|href|src|type|value|placeholder|title|aria-label|htmlFor|from|import|require)\s*[=:(]\s*$/

// Tokens that can never be utilities, checked by shape.
const NOT_A_UTILITY = [
  /[A-Z]/, //                         prose, component names, import paths
  /:$/, //                            sentence fragments like "Score:"
  /^(lucide|mdi|simple-icons|astro|virtual|http|https):/, // icon + module ids
  /^(grok|gemini|sonar|claude|gpt)-/, //      model identifiers
  /^(group|peer)\//, //               marker classes; emit no CSS in Tailwind either
  /^@[\w.-]+\//, //                   npm scopes
  // Slash-separated words that are not an opacity modifier, so: import paths.
  /\/(?!\d+$)[a-z]/,
  /^[\d.]/, //                        SVG path data and bare numbers
  /\$\{/, //                          template-literal interpolation
  /^[[\]{}()<>=*!.,-]+$/, //          punctuation debris from splitting

  // --- Vue template syntax ------------------------------------------------
  // The extractor was written for JSX. Vue templates put bindings, directives
  // and inline expressions inside the same quoted spans, so they all show up
  // as candidate tokens.
  /^[:@#]/, //                        :prop / @event / #slot bindings
  /=$/, //                            attribute names split off their value
  /^['"]|['"],?$/, //                 nested quotes from inline expressions
  /\.(ts|vue|astro|mjs|css|md)$/, //   file paths in comments
]

function tokensFrom(code) {
  const out = new Set()
  for (const m of code.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
    if (NON_CLASS_ATTR.test(code.slice(Math.max(0, m.index - 40), m.index))) continue
    const body = m[2]
    if (/\s{2,}|[.!?]\s|https?:/.test(body)) continue // prose
    for (const tok of body.split(/\s+/)) {
      if (!tok || tok.length > 80) continue
      if (!tok.includes("-") && !tok.includes(":") && !tok.includes("[")) continue
      if (NOT_A_UTILITY.some((re) => re.test(tok))) continue
      out.add(tok)
    }
  }
  return out
}

const uno = await createGenerator(config)

const all = new Set()
for (const file of FILES) {
  for (const t of tokensFrom(readFileSync(file, "utf8"))) all.add(t)
}

const missing = []
for (const tok of all) {
  if (KNOWN_BENIGN.has(tok)) continue
  const { css } = await uno.generate(tok, { preflights: false })
  if (!css.trim()) missing.push(tok)
}

console.log(`scanned ${FILES.length} files, ${all.size} candidate tokens`)
if (missing.length === 0) {
  console.log("no unmatched utilities")
  process.exit(0)
}
console.log(`\n${missing.length} unmatched (review, many will be false positives):`)
for (const m of missing.sort()) console.log("  " + m)
process.exit(1)
