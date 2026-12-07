import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  clearScreen: false,
  build: { target: 'es2022', outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 3000, rollupOptions: { input: { search: 'search.html' } } },
  server: { port: 5173, strictPort: true },
});
