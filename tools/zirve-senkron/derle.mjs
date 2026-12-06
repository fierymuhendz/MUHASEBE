// Zirve otomatik aktarım araçlarını sitenin yayın klasörüne koyar: Zirve bilgisayarındaki kurulum
// (kur.ps1) dosyaları buradan indirir (`<site>/araclar/zirve-senkron/`). Gizli bilgi içermez; site adresi ve
// herkese açık anahtar kurulumda yazılır, kullanıcı şifresi yalnızca Zirve bilgisayarında kalır.
// Kullanım: node tools/zirve-senkron/derle.mjs <çıktı klasörü>   (web build sonunda çağrılır)
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const burasi = dirname(fileURLToPath(import.meta.url));
const cikti = resolve(process.argv[2] ?? join(burasi, 'dist'));
mkdirSync(cikti, { recursive: true });

await build({
  entryPoints: [join(burasi, 'senkron.ts')],
  outfile: join(cikti, 'senkron.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  minify: true,
  legalComments: 'none',
  logLevel: 'warning',
  // supabase-js içindeki CommonJS parçaları için.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
for (const f of ['oku.ps1', 'zirve-senkron.ps1', 'sql-baslat.ps1', 'kur.ps1']) copyFileSync(join(burasi, f), join(cikti, f));
console.log(`Zirve aktarım araçları: ${cikti}`);
