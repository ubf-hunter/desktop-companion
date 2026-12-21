import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './', // chemins relatifs : la page est chargée en file:// une fois construite
  server: { port: 5173, strictPort: true },
});
