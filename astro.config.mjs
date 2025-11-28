// @ts-check

import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import icon from 'astro-icon';

// === Adapter Selection ===
// Uncomment the one you need:

// For Vercel deployment:
import vercel from '@astrojs/vercel';

// For VPS / Node.js standalone server:
// import node from '@astrojs/node';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  
  // For Vercel:
  adapter: vercel(),
  
  // For VPS / Node.js standalone:
  // adapter: node({
  //   mode: 'standalone'
  // }),

  vite: {
      plugins: [tailwindcss()],
	},

  devToolbar: {
    enabled: false
  },

  integrations: [react(), icon()],
});