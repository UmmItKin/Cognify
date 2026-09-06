// @ts-check

import { defineConfig } from 'astro/config';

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

  // UnoCSS must come before the framework integration so its transforms run first.
  // injectReset is off because presetWind4 ships its own reset.
  integrations: [UnoCSS({ injectReset: false }), vue(), icon()],
});