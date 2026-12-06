import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

/**
 * Hizmet çalışanı (sw/sw.js) yayın derlemesinde dist/sw.js olarak çıkar: sürümü derleme özeti, önceden indirilecek
 * dosyaları derlenen JS/CSS/yazı tipleri olur (yalnızca Zirve aktarımında kullanılan büyük PDF okuyucu hariç).
 */
function swEklentisi(): Plugin {
  return {
    name: 'muhasebe-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const dosyalar = Object.keys(bundle)
        .filter((f) => f.startsWith('assets/') && /\.(js|css|woff2)$/.test(f) && !/\/pdf[.-]/.test(f))
        .sort();
      const surum = createHash('sha256').update(dosyalar.join('|')).digest('hex').slice(0, 12);
      const kaynak = readFileSync(fileURLToPath(new URL('./sw/sw.js', import.meta.url)), 'utf8')
        .replace("'__SURUM__'", JSON.stringify(surum))
        .replace('/* __VARLIKLAR__ */ []', JSON.stringify(dosyalar));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: kaynak });
    },
  };
}

export default defineConfig({
  // Alt yolda yayın için (GitHub Pages: WEB_BASE=/MUHASEBE/). Varsayılan kök.
  base: process.env.WEB_BASE ?? '/',
  plugins: [react(), tailwindcss(), swEklentisi()],
  // Eski mobil tarayıcılarda (iOS 14+, Android Chrome 87+) da çalışsın diye JS sözdizimi buna göre derlenir.
  build: {
    target: ['es2020', 'safari14', 'chrome87', 'firefox78', 'edge88'],
    rollupOptions: {
      output: {
        // Seyrek değişen büyük kütüphaneler ayrı paketlenir (tarayıcı önbelleği, paralel indirme).
        manualChunks(id: string) {
          if (id.includes('node_modules/@supabase') || id.includes('node_modules/@supabase/')) return 'supabase';
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'react';
        },
      },
    },
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // Geliştirmede /api isteklerini backend'e yönlendir
    proxy: { '/api': 'http://localhost:4000' },
  },
});
