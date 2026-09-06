<script setup lang="ts">
import { computed } from "vue"
import MarkdownIt from "markdown-it"
import { cn } from "@/lib/utils"

/**
 * Replaces the React react-markdown version. That one styled output by passing
 * a component map; markdown-it emits plain HTML, so the equivalent styling is
 * done with descendant selectors on .md-body below.
 *
 * `html: false` is deliberate and load-bearing: this renders model output and
 * user text, so raw HTML in the source must be escaped rather than injected.
 */
const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: false,
})

// Open links in a new tab without leaking the opener.
const defaultLinkOpen =
  md.renderer.rules.link_open ||
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet("target", "_blank")
  tokens[idx].attrSet("rel", "noopener noreferrer")
  return defaultLinkOpen(tokens, idx, options, env, self)
}

const props = defineProps<{ content: string; class?: string }>()

const html = computed(() => md.render(props.content ?? ""))
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- markdown-it runs with html:false, so the input is escaped -->
  <div :class="cn('md-body text-sm', props.class)" v-html="html" />
</template>

<style>
/* Not scoped: the markup is generated at runtime by markdown-it, so scoped
   attribute hashes would never land on it. Namespaced under .md-body instead. */
.md-body > :first-child {
  margin-top: 0;
}

.md-body h1 {
  font-size: var(--text-md);
  font-weight: 600;
  color: var(--color-ink);
  border-bottom: 1px solid var(--color-rule);
  padding-bottom: 0.5rem;
  margin-bottom: 1rem;
}

.md-body h2 {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--color-ink);
  margin: 1.25rem 0 0.5rem;
}

.md-body h3 {
  font-size: 1rem;
  font-weight: 600;
  color: var(--color-ink);
  margin: 1rem 0 0.5rem;
}

.md-body h4 {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--color-ink);
  margin: 0.75rem 0 0.25rem;
}

.md-body p {
  color: var(--color-muted);
  line-height: 1.625;
  margin: 0.5rem 0;
}

.md-body ul,
.md-body ol {
  margin: 0.5rem 0;
  padding-left: 1.25rem;
  color: var(--color-muted);
}

.md-body ul {
  list-style: disc;
}

.md-body ol {
  list-style: decimal;
}

.md-body li + li {
  margin-top: 0.25rem;
}

/* Task lists: markdown-it emits a bare checkbox input as the first child. */
.md-body li:has(> input[type="checkbox"]) {
  list-style: none;
  margin-left: -1rem;
}

.md-body input[type="checkbox"] {
  margin-right: 0.5rem;
  accent-color: var(--color-accent);
}

.md-body strong {
  font-weight: 600;
  color: var(--color-ink);
}

.md-body em {
  font-style: italic;
}

.md-body code {
  font-family: var(--font-mono);
  color: var(--color-accent);
  background: var(--color-accent-soft);
  padding: 0.125rem 0.375rem;
  border-radius: calc(var(--radius) - 2px);
  font-size: 0.75rem;
}

.md-body pre {
  background: var(--color-paper);
  border: 1px solid var(--color-rule);
  border-radius: var(--radius);
  padding: 0.75rem;
  margin: 0.75rem 0;
  overflow-x: auto;
}

.md-body pre code {
  background: transparent;
  color: inherit;
  padding: 0;
  font-size: 0.75rem;
}

.md-body a {
  color: var(--color-accent);
}

.md-body a:hover {
  text-decoration: underline;
}

.md-body blockquote {
  border-left: 4px solid var(--color-accent-soft);
  padding-left: 1rem;
  margin: 0.75rem 0;
  color: var(--color-muted);
  font-style: italic;
}

.md-body hr {
  margin: 1rem 0;
  border: 0;
  border-top: 1px solid var(--color-rule);
}

.md-body table {
  width: 100%;
  border-collapse: collapse;
  margin: 0.75rem 0;
  font-size: 0.8125rem;
}

.md-body th,
.md-body td {
  border: 1px solid var(--color-rule);
  padding: 0.375rem 0.5rem;
  text-align: left;
}

.md-body th {
  color: var(--color-ink);
  font-weight: 600;
  background: var(--color-paper-2);
}
</style>
