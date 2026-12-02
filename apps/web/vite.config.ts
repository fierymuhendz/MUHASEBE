import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  // Alt yolda yayın için (GitHub Pages: WEB_BASE=/MUHASEBE/). Varsayılan kök.
  base: process.env.WEB_BASE ?? '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // Geliştirmede /api isteklerini backend'e yönlendir
    proxy: { '/api': 'http://localhost:4000' },
  },
});
