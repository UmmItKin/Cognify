// @ts-check

import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import icon from 'astro-icon';
import node from '@astrojs/node';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),

  vite: {
      plugins: [tailwindcss()],
      server: {
        allowedHosts: ['ai.lamkin.me'],
      },
	},

  devToolbar: {
    enabled: false
  },

  integrations: [react(), icon()],
});