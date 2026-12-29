import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { marketNewsPlugin } from './marketNewsPlugin.mjs';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), marketNewsPlugin()],
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
