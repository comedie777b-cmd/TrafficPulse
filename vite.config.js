import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  root: 'client',
  plugins: [react],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:10000', '/r': 'http://localhost:10000' }
  },
  build: { outDir: '../dist', emptyOutDir: true }
});