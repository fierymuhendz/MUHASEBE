# Muhasebe

Web tabanlı ön muhasebe ve genel muhasebe uygulaması.

## Teknoloji seçimi

| Katman | Teknoloji | Neden |
| --- | --- | --- |
| Frontend | React 19 + TypeScript + Vite | Yaygın, hızlı geliştirme, geniş ekosistem |
| Yönlendirme | React Router 7 | Sayfa sayfa geliştirmeye uygun, iç içe layout desteği |
| Stil | Tailwind CSS 4 | Ek bileşen kütüphanesi olmadan tutarlı arayüz |
| Backend | Node.js 22 + Express 5 + TypeScript | Frontend ile aynı dil, tipler paylaşılabilir |
| Doğrulama | Zod | İstek gövdesi ve ortam değişkenleri için tip güvenli şema |
| Veritabanı | PostgreSQL 17 (Docker) | Muhasebe için gerekli işlem (transaction) güvenliği ve sayısal hassasiyet |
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

Şu an sadece `/api/health` çalışır; diğer modüller `501 NOT_IMPLEMENTED` döner.
Geliştirme sırası için [docs/YOL_HARITASI.md](docs/YOL_HARITASI.md) dosyasına bakın.
