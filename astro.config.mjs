// @ts-check

import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import vue from '@astrojs/vue';
import icon from 'astro-icon';
import node from '@astrojs/node';
import UnoCSS from 'unocss/astro';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),

  vite: {
      server: {
        host: true,
        allowedHosts: true,
      },
	},

  devToolbar: {
    enabled: false
  },

  // UnoCSS must come before the framework integrations so its transforms run first.
  // injectReset is off because presetWind4 ships its own reset.
  //
  // React and Vue run side by side during the Vue migration. Each is scoped by
  // include/exclude so Astro knows which renderer owns a given component, and
  // React comes out once the last .tsx island is gone.
  integrations: [
    UnoCSS({ injectReset: false }),
    vue(),
    react({ include: ['**/*.tsx'] }),
    icon(),
  ],
});