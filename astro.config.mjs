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
        host: true,
        allowedHosts: true,
      },
	},

  devToolbar: {
    enabled: false
  },

  integrations: [react(), icon()],
});