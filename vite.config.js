import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  base: './', // chemins relatifs : les pages sont chargées en file:// une fois construites
  server: { port: 5173, strictPort: true },
  build: {
    rollupOptions: {
      input: {
        companion: resolve(import.meta.dirname, 'index.html'),
        settings: resolve(import.meta.dirname, 'settings.html'),
      },
    },
  },
});
