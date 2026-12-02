# Yol haritası

Her adım ayrı bir PR olarak ilerler.

## Aşama 0 · Altyapı ✅
- Monorepo (npm workspaces): `apps/web`, `apps/api`, `packages/shared`
- Ana sayfa düzeni (yan menü, üst bar), router, yer tutucu sayfalar, giriş ekranı
- API iskeleti: sağlık kontrolü, hata yönetimi, modül yer tutucuları, testler, CI

## Aşama 1 · Arayüz (sayfa sayfa, örnek verilerle)
Önce ortak bileşenler, sonra sayfalar. Sayfalar backend olmadan örnek veriyle çalışır.

1. Ortak bileşenler: tablo (sıralama, arama, sayfalama), form alanları, modal, buton, tutar/tarih girişi
2. Cari Hesaplar: liste, cari kartı formu, cari ekstre
3. Stok: ürün/hizmet listesi ve kartı, birimler, KDV oranları
4. Faturalar: liste, satış/alış faturası formu (satırlar, KDV, iskonto, toplamlar), yazdırma görünümü
5. Kasa & Banka: hesaplar, tahsilat/ödeme/virman işlemleri
6. Hesap Planı: tekdüzen hesap planı ağacı
7. Yevmiye Fişleri: fiş listesi, borç/alacak dengeli fiş girişi
8. Raporlar: mizan, bilanço, gelir tablosu, KDV özeti
9. Gösterge Paneli: özet kartlar ve grafikler
10. Ayarlar: firma bilgileri, kullanıcılar, mali dönem

## Aşama 2 · Arka plan (backend)
1. Veritabanı: PostgreSQL + ORM (Prisma veya Drizzle), migration ve seed (tekdüzen hesap planı)
2. Kimlik doğrulama: kullanıcılar, şifre hash, oturum/JWT, roller
3. Modül modül CRUD uçları (cari, stok, fatura, kasa/banka, yevmiye) + zod şemaları + testler
4. Muhasebe çekirdeği: faturadan ve tahsilat/ödemeden otomatik yevmiye kaydı, çift taraflı kayıt kontrolü
5. Raporlar: mizan, bilanço, gelir tablosu sorguları
6. Arayüzdeki örnek verilerin API ile değiştirilmesi

## Aşama 3 · Yayına alma
- Docker imajları, ortam ayarları, yedekleme
- İsteğe bağlı: e-Fatura/e-Arşiv entegrasyonu, Excel/PDF dışa aktarım
