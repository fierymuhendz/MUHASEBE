// Karanlık tema CSS'ini üretir: `node apps/web/scripts/karanlik-tema.mjs` → apps/web/src/karanlik.css
// Uygulamadaki yüzlerce Tailwind sınıfına tek tek `dark:` eklemek yerine, karanlık modda renkleri tek yerden çevirir:
//  - slate tonları ters çevrilir (açık zemin → koyu zemin, koyu yazı → açık yazı),
//  - renkli açık zeminler (bg-*-50/100) yarı saydam koyu tona, koyu renkli yazılar (text-*-600..900) açık tona çevrilir.
// Kurallar `@media screen` içindedir: yazdırma her zaman açık tema ile çıkar.
// `.acik-tema` sınıfı taşıyan alan (ör. giriş ekranı) karanlık moddan etkilenmez.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const themeCss = readFileSync(require.resolve('tailwindcss/theme.css'), 'utf8');
const renk = (ad, ton) => {
  const m = themeCss.match(new RegExp(`--color-${ad}-${ton}:\\s*([^;]+);`));
  if (!m) throw new Error(`${ad}-${ton} bulunamadı`);
  return m[1].trim();
};
const BRAND = { 50: '#eef6ff', 100: '#d9eaff', 200: '#bfdbfe', 300: '#93c5fd', 400: '#60a5fa', 500: '#2563eb', 600: '#1d4ed8', 700: '#1e40af', 800: '#1e3a8a', 900: '#1e3a8a' };
const tonu = (ad, ton) => (ad === 'brand' ? BRAND[ton] : renk(ad, ton));

const RENKLER = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose', 'brand'];
const TONLAR = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

// Karanlıkta slate ölçeği (zemin → yazı sırasıyla).
const KOYU_SLATE = {
  50: '#172135',
  100: '#1e293b',
  200: '#2a3950',
  300: '#3b4c64',
  400: '#7f8ea4',
  500: '#97a5b9',
  600: '#adb9ca',
  700: '#c5cedb',
  800: '#dce3eb',
  900: '#eef2f7',
  950: '#f8fafc',
};
const KART = '#111a2c'; // bg-white
const SAYFA = '#0b1221'; // gövde zemini

const KAPSAM = ':not(.acik-tema, .acik-tema *)';
const esc = (s) => s.replace(/[:/.]/g, (c) => `\\${c}`);
/** Bir yardımcı sınıf için düz, hover: ve group-hover: seçicilerini üretir. */
const secici = (sinif, { hover = true } = {}) => {
  const list = [`html.dark .${esc(sinif)}${KAPSAM}`];
  if (hover) {
    list.push(`html.dark .${esc('hover:' + sinif)}:hover${KAPSAM}`);
    list.push(`html.dark .group:hover .${esc('group-hover:' + sinif)}${KAPSAM}`);
  }
  return list.join(',\n  ');
};
const mix = (c, yuzde) => `color-mix(in oklab, ${c} ${yuzde}%, transparent)`;

let css = `/* OTOMATİK ÜRETİLDİ — elle düzenleme; scripts/karanlik-tema.mjs dosyasını değiştirip yeniden çalıştır. */\n\n@media screen {\n`;

// 1) slate değişkenleri
css += `  html.dark {\n    color-scheme: dark;\n`;
for (const t of TONLAR) css += `    --color-slate-${t}: ${KOYU_SLATE[t]};\n`;
css += `  }\n`;
css += `  html.dark .acik-tema {\n    color-scheme: light;\n`;
for (const t of TONLAR) css += `    --color-slate-${t}: ${renk('slate', t)};\n`;
css += `  }\n`;
css += `  html.dark body {\n    background-color: ${SAYFA};\n  }\n`;

// 2) beyaz zeminler
css += `  ${secici('bg-white')} {\n    background-color: ${KART};\n  }\n`;
for (const a of [50, 60, 70, 80, 90, 95]) css += `  ${secici(`bg-white/${a}`)} {\n    background-color: ${mix(KART, a)};\n  }\n`;
css += `  html.dark .hover\\:bg-white:hover${KAPSAM} {\n    background-color: #1a2539;\n  }\n`;

// 3) koyu slate zeminler (seçili çipler, bildirimler, karartma katmanı) koyu ama ayırt edilebilir kalsın
const SLATE_SABIT = { 'bg-slate-900': '#334155', 'bg-slate-800': '#3b4a60', 'bg-slate-950': '#1e293b' };
for (const [s, v] of Object.entries(SLATE_SABIT)) css += `  ${secici(s)} {\n    background-color: ${v};\n  }\n`;
css += `  ${secici('ring-slate-900', { hover: false })} {\n    --tw-ring-color: #334155;\n  }\n`;
for (const a of [40, 50, 60, 70, 80]) css += `  ${secici(`bg-slate-900/${a}`, { hover: false })} {\n    background-color: rgb(0 0 0 / ${Math.min(a + 25, 85)}%);\n  }\n`;
// slate geçişli avatarlar beyaz yazı taşır: özgün koyu tonları koru
for (const t of [400, 500, 600, 700, 800]) {
  css += `  ${secici(`from-slate-${t}`, { hover: false })} {\n    --tw-gradient-from: ${renk('slate', t)};\n  }\n`;
  css += `  ${secici(`to-slate-${t}`, { hover: false })} {\n    --tw-gradient-to: ${renk('slate', t)};\n  }\n`;
}

// 3b) beyaz/renkli zemin çevirileri katmansız olduğu için Tailwind'in durum sınıflarını (hover:bg-slate-50 vb.) ezer;
//     slate durum sınıflarını yeniden yazarak üzerine geçme davranışını koru.
const DURUMLAR = [
  ['hover', (s) => `html.dark .${esc('hover:' + s)}:hover${KAPSAM}`],
  ['group-hover', (s) => `html.dark .group:hover .${esc('group-hover:' + s)}${KAPSAM}`],
  ['active', (s) => `html.dark .${esc('active:' + s)}:active${KAPSAM}`],
  ['focus', (s) => `html.dark .${esc('focus:' + s)}:focus${KAPSAM}`],
  ['disabled', (s) => `html.dark .${esc('disabled:' + s)}:disabled${KAPSAM}`],
];
for (const t of TONLAR) {
  for (const [ozellik, onek] of [['background-color', 'bg'], ['color', 'text']]) {
    if (onek === 'bg' && t >= 800) continue; // koyu zeminler yukarıda sabitlendi
    const sel = DURUMLAR.map(([, f]) => f(`${onek}-slate-${t}`)).join(',\n  ');
    css += `  ${sel} {\n    ${ozellik}: var(--color-slate-${t});\n  }\n`;
  }
}
css += `  html.dark .${esc('focus:bg-white')}:focus${KAPSAM} {\n    background-color: ${KART};\n  }\n`;

// 4) renkli tonlar
//    Açık tonlar (50/100/200) değişken düzeyinde yarı saydam koyu tona çevrilir; böylece bg-rose-50/40, hover:bg-brand-50 gibi
//    tüm türevler kendiliğinden uyum sağlar. Bu tonlar yazı rengi olarak kullanıldığında (koyu zemin üstünde açık yazı) özgün kalır.
//    Koyu yazı tonları (600..900) ise açık tona çevrilir; düğme zeminleri (bg-*-600/700) etkilenmesin diye bu kısım sınıf düzeyindedir.
const ACIK_TON = { 50: 13, 100: 22, 200: 36 };
css += `  html.dark {\n`;
for (const r of RENKLER) for (const [t, y] of Object.entries(ACIK_TON)) css += `    --color-${r}-${t}: ${mix(tonu(r, 500), y)};\n`;
css += `  }\n  html.dark .acik-tema {\n`;
for (const r of RENKLER) for (const t of Object.keys(ACIK_TON)) css += `    --color-${r}-${t}: ${tonu(r, t)};\n`;
css += `  }\n`;
for (const r of RENKLER) {
  css += `  /* ${r} */\n`;
  for (const t of Object.keys(ACIK_TON)) css += `  ${secici(`text-${r}-${t}`)} {\n    color: ${tonu(r, t)};\n  }\n`;
  const yazi = { 600: 400, 700: 300, 800: 200, 900: 100 };
  for (const [k, a] of Object.entries(yazi)) css += `  ${secici(`text-${r}-${k}`)} {\n    color: ${tonu(r, a)};\n  }\n`;
}
css += `}\n`;

const hedef = fileURLToPath(new URL('../src/karanlik.css', import.meta.url));
writeFileSync(hedef, css);
console.log('yazıldı:', hedef, css.length, 'bayt');
