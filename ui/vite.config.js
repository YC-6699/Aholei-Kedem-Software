import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  clearScreen: false,
  build: { target: 'es2022', outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 3000 },
  server: { port: 5173, strictPort: true },
});
