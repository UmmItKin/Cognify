import {
  defineConfig,
  presetWind4,
  transformerDirectives,
  transformerVariantGroup,
} from "unocss"

/**
 * Colour tokens are declared as CSS custom properties in src/styles/global.css
 * (:root and .dark). Mapping them here is what makes `bg-background`,
 * `text-muted-foreground`, `border-border` and friends resolve, and it keeps
 * light/dark switching in CSS where shadcn/ui expects it.
 */
const shadcnColors = {
  background: "var(--background)",
  foreground: "var(--foreground)",
  card: {
    DEFAULT: "var(--card)",
    foreground: "var(--card-foreground)",
  },
  popover: {
    DEFAULT: "var(--popover)",
    foreground: "var(--popover-foreground)",
  },
  primary: {
    DEFAULT: "var(--primary)",
    foreground: "var(--primary-foreground)",
  },
  secondary: {
    DEFAULT: "var(--secondary)",
    foreground: "var(--secondary-foreground)",
  },
  muted: {
    DEFAULT: "var(--muted)",
    foreground: "var(--muted-foreground)",
  },
  accent: {
    DEFAULT: "var(--accent)",
    foreground: "var(--accent-foreground)",
  },
  destructive: {
    DEFAULT: "var(--destructive)",
    foreground: "var(--destructive-foreground)",
  },
  border: "var(--border)",
  input: "var(--input)",
  ring: "var(--ring)",
  chart: {
    1: "var(--chart-1)",
    2: "var(--chart-2)",
    3: "var(--chart-3)",
    4: "var(--chart-4)",
    5: "var(--chart-5)",
  },
  sidebar: {
    DEFAULT: "var(--sidebar)",
    foreground: "var(--sidebar-foreground)",
    primary: "var(--sidebar-primary)",
    "primary-foreground": "var(--sidebar-primary-foreground)",
    accent: "var(--sidebar-accent)",
    "accent-foreground": "var(--sidebar-accent-foreground)",
    border: "var(--sidebar-border)",
    ring: "var(--sidebar-ring)",
  },
}

// Spacing step used by the slide-* helpers below, matching Tailwind's 0.25rem unit.
const SPACING = 0.25

function slide(axis: "x" | "y", sign: 1 | -1, steps: string, phase: "enter" | "exit") {
  return { [`--un-${phase}-translate-${axis}`]: `${sign * Number(steps) * SPACING}rem` }
}

export default defineConfig({
  presets: [
    presetWind4({
      preflights: {
        reset: true,
      },
    }),
  ],

  transformers: [
    // Enables @apply / theme() inside src/styles/global.css
    transformerDirectives(),
    // Lets `hover:(bg-accent text-accent-foreground)` work if we ever want it
    transformerVariantGroup(),
  ],

  theme: {
    colors: shadcnColors,
    // preset-wind4 renamed borderRadius -> radius
    radius: {
      sm: "calc(var(--radius) - 4px)",
      md: "calc(var(--radius) - 2px)",
      lg: "var(--radius)",
      xl: "calc(var(--radius) + 4px)",
    },
  },

  rules: [
    /**
     * Replacement for tw-animate-css, which we had to drop: it ships
     * Tailwind-v4-only syntax (@utility, @theme inline, --value()) that UnoCSS
     * cannot parse. Only the classes this codebase actually uses are covered.
     * ponytail: hand-rolled for the ~12 classes in use. If the surface grows,
     * swap in a dedicated animations preset rather than extending this list.
     */
    ["animate-in", {
      "animation-name": "enter",
      "animation-duration": "var(--un-duration, 150ms)",
      "animation-fill-mode": "both",
    }],
    ["animate-out", {
      "animation-name": "exit",
      "animation-duration": "var(--un-duration, 150ms)",
      "animation-fill-mode": "both",
    }],
    ["animate-accordion-down", {
      "animation": "accordion-down 200ms ease-out",
    }],
    ["animate-accordion-up", {
      "animation": "accordion-up 200ms ease-out",
    }],

    [/^fade-in-(\d+)$/, ([, n]) => ({ "--un-enter-opacity": Number(n) / 100 })],
    [/^fade-out-(\d+)$/, ([, n]) => ({ "--un-exit-opacity": Number(n) / 100 })],
    [/^zoom-in-(\d+)$/, ([, n]) => ({ "--un-enter-scale": Number(n) / 100 })],
    [/^zoom-out-(\d+)$/, ([, n]) => ({ "--un-exit-scale": Number(n) / 100 })],

    [/^slide-in-from-top-(\d+)$/, ([, n]) => slide("y", -1, n, "enter")],
    [/^slide-in-from-bottom-(\d+)$/, ([, n]) => slide("y", 1, n, "enter")],
    [/^slide-in-from-left-(\d+)$/, ([, n]) => slide("x", -1, n, "enter")],
    [/^slide-in-from-right-(\d+)$/, ([, n]) => slide("x", 1, n, "enter")],
    [/^slide-out-to-top-(\d+)$/, ([, n]) => slide("y", -1, n, "exit")],
    [/^slide-out-to-bottom-(\d+)$/, ([, n]) => slide("y", 1, n, "exit")],
    [/^slide-out-to-left-(\d+)$/, ([, n]) => slide("x", -1, n, "exit")],
    [/^slide-out-to-right-(\d+)$/, ([, n]) => slide("x", 1, n, "exit")],

    /**
     * Container-query markers. UnoCSS generates the `@md/field-group:` variants
     * but not the class that declares the container itself, so without these
     * the responsive field layouts never trigger.
     */
    ["@container", { "container-type": "inline-size" }],
    [/^@container\/([\w-]+)$/, ([, name]) => ({
      "container-type": "inline-size",
      "container-name": name,
    })],
  ],

  variants: [
    /**
     * `aria-invalid:` is a Tailwind built-in with no UnoCSS equivalent.
     * Matches Tailwind's semantics: the attribute must be literally "true",
     * so aria-invalid="false" does not style as invalid.
     */
    (matcher) => {
      if (!matcher.startsWith("aria-invalid:")) return
      return {
        matcher: matcher.slice("aria-invalid:".length),
        selector: (s) => `${s}[aria-invalid="true"]`,
      }
    },
  ],

  preflights: [
    {
      getCSS: () => `
@keyframes enter {
  from {
    opacity: var(--un-enter-opacity, 1);
    transform: translate3d(var(--un-enter-translate-x, 0), var(--un-enter-translate-y, 0), 0)
      scale3d(var(--un-enter-scale, 1), var(--un-enter-scale, 1), 1);
  }
}
@keyframes exit {
  to {
    opacity: var(--un-exit-opacity, 1);
    transform: translate3d(var(--un-exit-translate-x, 0), var(--un-exit-translate-y, 0), 0)
      scale3d(var(--un-exit-scale, 1), var(--un-exit-scale, 1), 1);
  }
}
/* Radix (React) and reka-ui (Vue) publish the measured height under different
   variable names, so accept either while both renderers are in the tree. */
@keyframes accordion-down {
  from { height: 0; }
  to { height: var(--reka-accordion-content-height, var(--radix-accordion-content-height)); }
}
@keyframes accordion-up {
  from { height: var(--reka-accordion-content-height, var(--radix-accordion-content-height)); }
  to { height: 0; }
}
`,
    },
  ],

  content: {
    /*
     * Astro mounts most feature components with client:only="react", so those
     * modules never pass through the SSR transform pipeline that UnoCSS hooks
     * into, and their classes silently produce no CSS. Scanning from disk
     * covers them regardless of how the bundler resolves the island.
     */
    filesystem: ["src/**/*.{astro,vue,tsx,ts,jsx,js,md,mdx,html}"],
    pipeline: {
      // .ts is not scanned by default, and a few helpers build class strings there
      include: [/\.(astro|vue|[jt]sx|mdx?|html)($|\?)/, "src/**/*.ts"],
    },
  },
})
