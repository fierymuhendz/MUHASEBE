# Muhasebe

Web tabanlı ön muhasebe ve genel muhasebe uygulaması.

## Teknoloji seçimi

| Katman | Teknoloji | Neden |
| --- | --- | --- |
| Frontend | React 19 + TypeScript + Vite | Yaygın, hızlı geliştirme, geniş ekosistem |
| Yönlendirme | React Router 7 | Sayfa sayfa geliştirmeye uygun, iç içe layout desteği |
| Stil | Tailwind CSS 4 | Ek bileşen kütüphanesi olmadan tutarlı arayüz |
| Yazı tipi | Inter (`@fontsource-variable/inter`) | Her işletim sisteminde aynı görünen, rakamları düzgün hizalanan arayüz yazısı; uygulamayla birlikte paketlenir |
| Backend | Node.js 22 + Express 5 + TypeScript | Frontend ile aynı dil, tipler paylaşılabilir |
| Doğrulama | Zod | İstek gövdesi ve ortam değişkenleri için tip güvenli şema |
| Veritabanı | PostgreSQL 17 (Docker) | Muhasebe için gerekli işlem (transaction) güvenliği ve sayısal hassasiyet |
| Bulut veri / giriş | Supabase (`@supabase/supabase-js`) | Tüm cihazlarda aynı veri: Postgres + Auth + dosya deposu + anlık senkron, ücretsiz paket yeterli (kurulum `supabase/kurulum.sql`) |
| PDF okuma | pdf.js (`pdfjs-dist`) | Zirve Finansman raporlarını (PDF) tarayıcıda okuyup içe aktarmak için; yalnızca aktarım ekranında yüklenir |
| Zirve otomatik aktarım | esbuild (yalnızca derleme) + PowerShell + taşınabilir Node | Zirve bilgisayarında kurulumsuz çalışan tek dosyalık aktarım programı (`tools/zirve-senkron`) |
| Test | Vitest + Supertest | API uçlarının hızlı testi |

> Tutarlar her yerde **kuruş cinsinden tam sayı** olarak tutulur, gösterimde TL'ye çevrilir
> (`packages/shared/src/money.ts`). Kayan nokta yuvarlama hatalarını önlemek içindir.

## Klasör yapısı

```
.
├── apps/
│   ├── web/                 # React arayüzü
│   │   └── src/
│   │       ├── layouts/     # AppLayout (yan menü + üst bar), AuthLayout
│   │       ├── pages/       # Her ekran bir sayfa bileşeni
│   │       ├── components/  # Ortak bileşenler
│   │       ├── lib/api.ts   # Backend istemcisi
│   │       ├── navigation.ts# Menü ve sayfa tanımları
│   │       └── router.tsx   # Rotalar
│   └── api/                 # Express API
│       ├── src/
│       │   ├── config/      # Ortam değişkenleri (zod)
│       │   ├── middleware/  # Hata yönetimi
│       │   └── modules/     # İş modülleri (cari, faturalar, stok, ...)
│       └── test/
├── packages/
│   └── shared/              # Frontend ve backend'in ortak tipleri ve yardımcıları
├── docs/YOL_HARITASI.md     # Geliştirme adımları
└── docker-compose.yml       # Geliştirme veritabanı (PostgreSQL)
```

## Kurulum

Gerekenler: Node.js 22+, npm 10+ (veritabanı aşamasında Docker).

```bash
npm install
cp apps/api/.env.example apps/api/.env
npm run dev          # API: http://localhost:4000/api  ·  Web: http://localhost:5173
```

Diğer komutlar:

```bash
npm run build        # tüm paketleri derler
npm test             # testleri çalıştırır
npm run dev:web      # sadece arayüz
npm run dev:api      # sadece API
docker compose up -d # PostgreSQL (backend aşamasında)
```

## Sayfalar ve API modülleri

| Sayfa | Rota | API |
| --- | --- | --- |
| Giriş | `/giris` | `/api/auth` |
| Hesabım (şifre değiştirme) | `/hesap` | `/api/auth/sifre-degistir` |
| Kullanıcılar (yönetici) | `/kullanicilar` | `/api/auth/kullanicilar` |
| Ana Ekran (özet şeridi + modül kartları) | `/` | `/api/raporlar` |
| Cari Hesaplar | `/cari` | `/api/cari` |
| Kasa | `/kasa` | `/api/kasa-banka` |
| Banka | `/banka` | `/api/kasa-banka` |
| Çek | `/cek` | `/api/cek` |
| Faturalar | `/faturalar` | `/api/faturalar` |
| Stok | `/stok` | `/api/stok` |
| Hesap Planı | `/hesap-plani` | `/api/hesap-plani` |
| Yevmiye Fişleri | `/yevmiye` | `/api/yevmiye` |
| Raporlar | `/raporlar` | `/api/raporlar` |
| Ayarlar | `/ayarlar` | `/api/ayarlar` |

Ana ekranda yan menü yoktur; modül sayfaları modüller arası geçiş için yan menülü düzende açılır.

Şu an `/api/health` ve `/api/auth` çalışır; diğer modüller oturum ister ve `501 NOT_IMPLEMENTED` döner.

## Giriş ve kullanıcılar

Kayıt ekranı yoktur; kullanıcıları yönetici **Kullanıcılar** sayfasından ekler. API ilk açılışta bir yönetici hesabı oluşturur:

| E-posta | Şifre |
| --- | --- |
| `admin@muhasebe.local` | `123456` |

> ⚠️ `123456` yalnızca test içindir. Üretimde `ADMIN_EPOSTA`, `ADMIN_SIFRE` ve en az 32 karakterlik `AUTH_SECRET`
> ortam değişkenlerini tanımlayın ve ilk girişte şifreyi **Hesabım** sayfasından değiştirin. Varsayılan/geçici şifreyle
> giriş yapan kullanıcıya her sayfada uyarı gösterilir. Kullanıcılar şimdilik bellekte tutulur (API yeniden başlayınca
> yönetici dışındakiler sıfırlanır); veritabanı aşamasında kalıcı olacak.

- Şifreler `scrypt` (tuzlu) ile özetlenir, oturum HMAC-SHA256 imzalı JWT ile tutulur (`Authorization: Bearer`).
- Şifre değişince eski tokenlar geçersiz olur. Art arda 5 hatalı denemede hesap 1 dakika kilitlenir.

### Herkese açık demo (GitHub Pages)

`.github/workflows/demo-pages.yml`, web uygulamasını **sunucusuz demo modunda** (`VITE_DEMO_AUTH=true`) derleyip
`gh-pages` dalına yayınlar. İlk seferde bir kez **Settings → Pages → Source: Deploy from a branch → `gh-pages` / (root)**
seçilmelidir. Adres: `https://<kullanıcı>.github.io/MUHASEBE/`.

Demo modunda backend yoktur: kullanıcılar (PBKDF2 özetli) ve girilen tüm kayıtlar o tarayıcının `localStorage`'ında
tutulur. Veriler sayfa yenilemede ve yeni sürüm yayınlarında **sıfırlanmaz** (şema değişikliklerinde
`apps/web/src/data/kalicilik.ts` ile taşınır). Bu mod gerçek güvenlik sağlamaz; yalnızca arayüzü denemek içindir.
Geliştirme sırası için [docs/YOL_HARITASI.md](docs/YOL_HARITASI.md) dosyasına bakın.
