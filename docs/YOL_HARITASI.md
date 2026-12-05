# Yol haritası

Her adım ayrı bir PR olarak ilerler.

## Aşama 0 · Altyapı ✅
- Monorepo (npm workspaces): `apps/web`, `apps/api`, `packages/shared`
- Ana sayfa düzeni (yan menü, üst bar), router, yer tutucu sayfalar, giriş ekranı
- API iskeleti: sağlık kontrolü, hata yönetimi, modül yer tutucuları, testler, CI

## Aşama 1 · Arayüz (sayfa sayfa, örnek verilerle)
Önce ortak bileşenler, sonra sayfalar. Sayfalar backend olmadan örnek veriyle çalışır.

1. Ortak bileşenler: tablo (sıralama, arama, sayfalama), form alanları, modal, buton, tutar/tarih girişi
2. Cari Hesaplar ✅ (örnek veri): liste (ad/soyad arama, ad/soyad/kod/bakiye sıralama, 8 kod türü filtresi), cari kartı formu, cari ekstre;
   karttan işlemler: tahsilat/ödeme fişi, borç/alacak dekontu (karşı kart seçimi zorunlu), satış/alış/iade faturası, müstahsil makbuzu, çek giriş/çıkış (ciro).
   Kalan: hareket düzeltme/silme, ekstre yazdırma/dışa aktarım, tarih aralığı filtresi
3. Stok ✅ (örnek veri): stok kartları (ticari mal/mamul/hammadde/hizmet, otomatik kod STK/MML/HMD/HZM, birim, KDV, alış/satış fiyatı, barkod, grup,
   kritik seviye, açılış stoku), liste (arama, tür/grup/kritik filtresi), stok kartı (giriş/çıkış/kalan miktar, hareketli ağırlıklı ortalama maliyet,
   stok değeri, net alış/satış, satılan malın maliyeti, brüt kâr, yürüyen kalan). Cari faturalarında satıra stok seçilir; kayıtta stok hareketi
   aynı `islemId` ile yazılır (hizmet hariç). Stok hareketleri cari/stok/tür/yön/tarih filtreli, cari seçilince stok bazında alış/satış özeti.
   Stok düzeltme: sayım fazlası, fire, devir. Eksi stok uyarı verir, engellemez.
   Kalan: depo/lokasyon, seri-lot, birim çevrimleri (koli→adet), fatura/hareket düzeltme-silme, FIFO seçeneği.
4. Faturalar ✅ (örnek veri): tüm faturaların listesi (`/faturalar`), tür sekmeleri (satış, alış, satış iade, alış iade, perakende satış,
   perakende satış iade, müstahsil), fatura no / tarih / tutara göre sıralama, cariye göre filtre (carisiz perakende dahil), arama, net satış/alış ve KDV farkı özeti.
   Sayfadan yeni fatura (cari formda seçilir), fatura detayı (`/faturalar/:id`: satırlar, KDV dağılımı, oluşan cari/kasa/stok kayıtları, iadeler), yazdırma.
   Perakende: cari isteğe bağlı (alıcı adı/TCKN), peşinde tutar kasaya giriş (iadede çıkış), açık hesapta cari zorunlu.
   Kalan: fatura düzeltme/iptal, iade faturasının satırlarını asıl faturadan getirme, e-Fatura/e-Arşiv.
   Vade takibi ✅ (örnek veri): satış/alış faturalarında ödeme şekli (peşin / vadeli + vade tarihi / açık hesap); Cari → Vade takibi
   (`/cari/vade-takibi`): vadesi gelenler (gecikme günü), vadesi gelmeyenler, açık hesap; tahsil edilecek / ödenecek ayrı, cari filtresi.
   Sağ tık → Ödendi işaretle (yalnızca takip işareti, hareket yok; kısmi ödeme, geri alma); iade faturası asıl faturanın kalanından düşer.
5. Kasa ✅ (örnek veri): varsayılan tek kasa + yeni kasa ekleme (açılış bakiyesi), kasa defteri (yürüyen bakiye, devreden, tarih/tür/arama filtresi);
   işlemler: cari tahsilat/ödeme (cari ekstresine de yazılır, carideki nakit fiş de kasaya düşer), bankaya yatırılan/bankadan çekilen (örnek banka hesapları),
   çek tahsilatı (portföydeki alınan çek → tahsil) ve çek ödemesi (verilen kendi çekimiz → ödendi). Kasa eksi bakiye veremez.
   Kalan: hareket düzeltme/silme, kasa sayımı, döviz kasası, yazdırma.
   Banka ✅ (örnek veri): banka hesapları + yeni hesap ekleme (IBAN doğrulama, açılış bakiyesi), hesap hareketleri (yürüyen bakiye, devreden,
   tarih/tür/arama filtresi); işlemler: para yatırma/çekme (kasa ile tek kayıt, iki tarafta görünür), hesaplar arası virman,
   gelen/giden havale-EFT (cari ekstresine tahsilat/ödeme fişi; carideki banka fişi de bankaya düşer), masraf/komisyon (+%5 BSMV). Vadesiz hesap eksi bakiye veremez.
   Kalan: hareket düzeltme/silme, banka ekstresi içe aktarma/mutabakat, döviz hesapları, POS/kredi kartı hesapları, KMH/kredi.
6. Çek ✅ (örnek veri): tüm çekler, "Tahsil edilecekler" (portföydeki alınan), "Ödenecek çekler" (verilen kendi çeklerimiz), ciro edilenler ve
   tahsil/ödenmiş sekmeleri (adet + toplam); vade dilimleri (vadesi geçmiş, bu hafta, bu ay, gelecek ay, daha ileri), cari filtresi, arama, sıralama;
   liste / cariye göre / vadeye göre gruplu görünüm (grup ara toplamları); özet kartları (tahsil edilecek, ödenecek, bu hafta, net çek pozisyonu).
   Satırdan kasaya tahsil, ciro (cari seçerek) ve kasadan ödeme; üstten cari seçerek çek girişi/çıkışı. Filtreler URL'de (`?sekme=&vade=&cari=&gorunum=`).
   Kalan: bankaya tahsile verme, karşılıksız/iade, çek bordrosu yazdırma.
7. Hesap Planı: tekdüzen hesap planı ağacı
8. Yevmiye Fişleri: fiş listesi, borç/alacak dengeli fiş girişi
9. Raporlar ✅ (örnek veri, belge/hareket esaslı yönetim raporları): `/raporlar` katalog + `/raporlar/:id` rapor görünümü, 27 rapor.
   Özet: yönetici özeti, kâr/zarar (600/610/621…/780), aylık gelir-gider, KDV özeti (391/191, aylık devreden), likidite (cari/asit-test/nakit oranı).
   Cari: bakiye listesi (risk limiti), ekstre (tek/tüm cari), alacak/borç yaşlandırma (FIFO + vade dilimleri), borç/alacak durumu (TDHP grupları).
   Kasa/banka: bakiyeler, kasa ve banka hareket dökümleri (masraf/BSMV özeti), aylık nakit akışı + çek vadesine göre beklenen akış.
   Stok: envanter (tarih itibarıyla), giriş-çıkış özeti, hareket dökümü, ürün kârlılığı, kritik stok (sipariş önerisi).
   Fatura: satış/alış listeleri, cariye/ürüne göre, KDV oranına göre döküm, Form Ba/Bs. Çek: portföy, vade analizi.
   Detaylı genel rapor (hepsi bir arada, içindekiler). Tarih aralığı + hazır dönemler, filtreler URL'de; yazdır/PDF (yatay A4) ve Excel uyumlu CSV.
   Kalan (yevmiye modülüyle): mizan, bilanço, resmi gelir tablosu, yevmiye defteri/defter-i kebir; karşılaştırmalı dönem; gerçek .xlsx/PDF.
10. Ana Ekran ✅ (özet şeridi + modül kartları, örnek veri); grafikler sonra
11. Ayarlar: firma bilgileri, mali dönem (Kullanıcılar `/kullanicilar` ve Hesabım `/hesap` ✅)
12. Çalışma yılı ve devir ✅: girişten sonra yıl seçimi, her yıl ayrı veri (işlem tarihleri yıl içinde; çek/fatura vadeleri hariç),
    ana ekranda Devir (kasa, banka, cari bakiyeleri, stok, açık çekler, vadeli/açık hesap faturalar → sonraki yıla açılış fişi; tekrar devir günceller)

13. Zirve'den içe aktarma ✅ (ilk adım): `/zirve-aktar` (yönetici). Zirve "Detaylı Cari Durum Raporu" ve "Cari Hesap Listesi" PDF'lerinden
    cari kartları, önceki yıldan devir (açılış fişi), faturalar (stok satırları, KDV/indirim), tahsilat/ödeme fişleri, havaleler, dekontlar ve çekler;
    önizlemede her carinin bakiyesi Zirve ile karşılaştırılır, tekrar aktarım çift kayıt oluşturmaz, vade takibi FIFO eşleştirmeyle kapatılır.
    Tam aktarım ✅: Kasa Defteri, Banka Hesap Ekstresi, Stok Ekstresi ve Çek ve Senet Listesi de okunur; kasa/banka/stok hareketleri,
    perakende faturalar, transfer/virman ve çek durumları cari fişleriyle aynı `islemId` ile bağlanır, kapanmış cariler yeniden kurulur,
    önizlemede kasa/banka/stok bakiyeleri Zirve toplamlarıyla karşılaştırılır.

## Aşama 2 · Arka plan (backend)
1. Veritabanı: PostgreSQL + ORM (Prisma veya Drizzle), migration ve seed (tekdüzen hesap planı)
2. Kimlik doğrulama ✅ (ilk adım): scrypt şifre özeti, HMAC imzalı JWT, admin/kullanıcı rolleri, korumalı uçlar, yönetici kullanıcı ekler (kayıt yok), şifre değiştirme.
   Kalan: kullanıcıları veritabanına taşıma (şu an bellekte), ilk girişte şifre değişikliğini zorunlu kılma, şifre sıfırlama.
3. Modül modül CRUD uçları (cari, stok, fatura, kasa/banka, yevmiye) + zod şemaları + testler
4. Muhasebe çekirdeği: faturadan ve tahsilat/ödemeden otomatik yevmiye kaydı, çift taraflı kayıt kontrolü
5. Raporlar: mizan, bilanço, gelir tablosu sorguları
6. Arayüzdeki örnek verilerin API ile değiştirilmesi

## Aşama 3 · Yayına alma
- Docker imajları, ortam ayarları, yedekleme
- İsteğe bağlı: e-Fatura/e-Arşiv entegrasyonu, Excel/PDF dışa aktarım
