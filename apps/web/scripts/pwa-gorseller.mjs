/*
 * Mobil uygulama görsellerini üretir (simgeler, iOS açılış ekranları, kısayol simgeleri) → public/.
 * Çalıştırma (kökten): node apps/web/scripts/pwa-gorseller.mjs
 * Ön koşul: Playwright + Chromium ve python3 + Pillow (depoda bağımlılık değil; geliştirme ortamında hazır).
 * Çıktılar depoya eklenir; derlemede çalışmaz. SPLASH listesi değişirse index.html'deki apple-touch-startup-image
 * satırlarını da güncelleyin.
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const kok = join(dirname(fileURLToPath(import.meta.url)), '..');
const cikti = join(kok, 'public');
mkdirSync(join(cikti, 'icons'), { recursive: true });
mkdirSync(join(cikti, 'splash'), { recursive: true });

const font = readFileSync(join(kok, '../../node_modules/@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2')).toString('base64');
const fontCss = `@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900}`;

/** Uygulama simgesi: marka gradyanı üzerinde defter sayfası + "M" + yeşil hesap çizgisi. `yuvarlak`: köşeler (favicon için). */
const simge = (yuvarlak = false) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3b82f6"/><stop offset="0.55" stop-color="#2563eb"/><stop offset="1" stop-color="#7c3aed"/>
    </linearGradient>
    <radialGradient id="isik" cx="0.22" cy="0.12" r="0.85">
      <stop offset="0" stop-color="#fff" stop-opacity="0.3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <filter id="golge" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#1e1b4b" flood-opacity="0.35"/></filter>
    <clipPath id="kirp"><rect width="512" height="512" rx="${yuvarlak ? 112 : 0}"/></clipPath>
  </defs>
  <g clip-path="url(#kirp)">
    <rect width="512" height="512" fill="url(#bg)"/>
    <rect width="512" height="512" fill="url(#isik)"/>
    <g transform="translate(256 262)">
      <rect x="-124" y="-136" width="232" height="268" rx="36" fill="#fff" opacity="0.18"/>
      <g filter="url(#golge)">
        <rect x="-108" y="-150" width="232" height="268" rx="36" fill="#fff"/>
      </g>
      <path d="M-50 44 V-66 L8 12 L66 -66 V44" fill="none" stroke="#1d4ed8" stroke-width="32" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="-50" y="74" width="116" height="16" rx="8" fill="#10b981"/>
    </g>
  </g>
</svg>`;

/** Ana ekran kısayolu simgesi (uzun basınca çıkan menü): beyaz zemin, marka renginde çizgi simge. */
const kisayol = (yol, renk = '#1d4ed8') => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <rect width="96" height="96" rx="24" fill="#eef4ff"/>
  <svg x="24" y="24" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="${renk}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${yol}</svg>
</svg>`;

const KISAYOLLAR = {
  fatura: '<path d="M6 2.8h9l4 4V21l-2.3-1.4L14.3 21 12 19.6 9.7 21l-2.4-1.4L5 21V3.8a1 1 0 0 1 1-1Z"/><path d="M14.5 3v4h4M8.5 10.5h7M8.5 14h7"/>',
  tahsilat: '<path d="M17 7 7 17M7 9v8h8"/>',
  odeme: '<path d="M7 17 17 7M9 7h8v8"/>',
  vade: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
};

/** iOS açılış ekranları (dikey, CSS piksel × oran). Kaynak: Apple cihaz ekran ölçüleri. */
const SPLASH = [
  [440, 956, 3], [420, 912, 3], [430, 932, 3], [428, 926, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [402, 874, 3],
  [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2], [1032, 1376, 2], [1024, 1366, 2], [834, 1210, 2], [834, 1194, 2], [834, 1112, 2], [820, 1180, 2], [810, 1080, 2], [768, 1024, 2], [744, 1133, 2],
];

const splashHtml = (koyu) => `<!doctype html><html><head><style>${fontCss}
  html,body{margin:0;height:100%}
  body{display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Inter,sans-serif;
    background:${koyu ? '#0b1220' : '#ffffff'}}
  .simge{width:24vmin;height:24vmin;border-radius:22%;overflow:hidden;box-shadow:0 2.4vmin 6vmin rgba(37,99,235,${koyu ? 0.45 : 0.3})}
  .simge svg{width:100%;height:100%;display:block}
  h1{margin:5vmin 0 0;font-size:7vmin;font-weight:650;letter-spacing:-0.02em;color:${koyu ? '#f1f5f9' : '#0f172a'}}
  p{margin:1.6vmin 0 0;font-size:3.4vmin;color:${koyu ? '#94a3b8' : '#64748b'}}
</style></head><body><div class="simge">${simge()}</div><h1>Muhasebe</h1><p>Ön muhasebe · cari · kasa · banka</p></body></html>`;

const tarayici = await chromium.launch();
const sayfa = await tarayici.newPage();

async function svgPng(svg, boyut, dosya) {
  await sayfa.setViewportSize({ width: boyut, height: boyut });
  await sayfa.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${boyut}" height="${boyut}" `)}</body></html>`);
  await sayfa.screenshot({ path: join(cikti, dosya), omitBackground: true, clip: { x: 0, y: 0, width: boyut, height: boyut } });
}

// Simgeler: tam kare (Android maskeler, iOS köşeleri kendisi yuvarlar) + yuvarlak köşeli favicon.
for (const b of [192, 512]) await svgPng(simge(), b, `icons/icon-${b}.png`);
await svgPng(simge(), 512, 'icons/maskable-512.png');
await svgPng(simge(), 180, 'icons/apple-touch-icon.png');
await svgPng(simge(true), 32, 'icons/favicon-32.png');
writeFileSync(join(cikti, 'icons/favicon.svg'), simge(true).trim());
// Android bildirim rozeti: saydam zemin üzerinde tek renk (beyaz) işaret; sistem kendisi renklendirir.
await svgPng(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><path d="M26 66 V32 L48 56 L70 32 V66" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><rect x="26" y="74" width="44" height="6" rx="3" fill="#fff"/></svg>`,
  96,
  'icons/badge-96.png',
);
for (const [ad, yol] of Object.entries(KISAYOLLAR)) await svgPng(kisayol(yol, ad === 'tahsilat' ? '#047857' : ad === 'odeme' ? '#be123c' : '#1d4ed8'), 96, `icons/kisayol-${ad}.png`);

// Açılış ekranları (açık + koyu tema).
for (const [w, h, r] of SPLASH) {
  const s = await tarayici.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: r });
  for (const koyu of [false, true]) {
    await s.setContent(splashHtml(koyu));
    await s.waitForTimeout(50);
    await s.screenshot({ path: join(cikti, `splash/${koyu ? 'koyu' : 'acik'}-${w * r}x${h * r}.png`) });
  }
  await s.close();
}
await tarayici.close();

// Chromium PNG'leri az sıkıştırır: açılış ekranlarını 128 renge indirip (düz zemin, kayıpsız görünür) küçült.
const sikistir = spawnSync(
  'python3',
  ['-c', `
import glob
from PIL import Image
for f in glob.glob('splash/*.png'):
    Image.open(f).convert('RGB').quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(f, optimize=True)
for f in glob.glob('icons/*.png'):
    Image.open(f).save(f, optimize=True)
`],
  { cwd: cikti, stdio: 'inherit' },
);
if (sikistir.status !== 0) console.warn('Uyarı: python3 + Pillow yok, görseller sıkıştırılmadı (yayından önce sıkıştırın).');
console.log('Mobil görseller üretildi →', cikti);
