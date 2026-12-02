# CLAUDE.md

Web tabanlı ön muhasebe / genel muhasebe uygulaması. **Tüm arayüz metinleri, hata mesajları, commit ve PR açıklamaları Türkçe.**
Bu dosya bağlamı kısa tutmak içindir: önce burayı oku, sadece işin gerektirdiği dosyaları aç.

## Mimari (npm workspaces monorepo)
| Paket | Yol | Teknoloji |
| --- | --- | --- |
| `@muhasebe/web` | `apps/web` | React 19, TS, Vite 8, React Router 7, Tailwind 4 (ek UI kütüphanesi yok) |
| `@muhasebe/api` | `apps/api` | Node 22, Express 5, TS (ESM), Zod 4, Vitest + Supertest |
| `@muhasebe/shared` | `packages/shared` | Ortak tipler ve para yardımcıları (web ve api ikisi de kullanır) |
Veritabanı: PostgreSQL 17 (`docker-compose.yml`), ORM henüz seçilmedi (Prisma/Drizzle, Aşama 2).

## Klasör haritası (sadece önemli dosyalar)
- `apps/web/src/navigation.ts` → menü + sayfa tanımları (`MAIN_MODULES`, `NAVIGATION`, `ALL_NAV_ITEMS`). Yeni sayfa önce buraya.
- `apps/web/src/router.tsx` → rotalar. `/` = `HomePage` (yan menüsüz), `/giris` = `AuthLayout`, diğerleri `AppLayout` içinde; henüz yazılmamış sayfalar `PlaceholderPage`.
- `apps/web/src/pages/` → her ekran bir `XxxPage.tsx`. `components/` ortak bileşenler (`PageHeader`, `icons.tsx` satır içi SVG simgeler, `Brand`).
- `apps/web/src/data/sampleData.ts` → backend gelene kadar örnek veriler (tutarlar kuruş).
- Cari modülü: `pages/cari/` (`CariListPage`, `CariKartPage`, `forms/` işlem modalları), veri `data/cariData.ts` + `data/cariStore.tsx` (context deposu, `main.tsx`'te sarılı), tipler/hesaplar `packages/shared/src/cari.ts` (`faturaHesapla`, `CARI_ISLEM_YON`).
- Kasa modülü: `pages/kasa/` (`KasaPage`, `forms/KasaIslemModal`, `forms/KasaFormModal`), örnek veri `data/kasaData.ts` (kasalar, kasa hareketleri), tipler `packages/shared/src/kasa.ts` (`KASA_ISLEM_YON`, `kasaYuruyenBakiye`). **Cari ve kasa aynı depoyu (`cariStore.tsx`) paylaşır**: kasadan cari tahsilat/ödeme ve carideki nakit fiş, aynı `islemId` ile hem `hareketler` hem `kasaHareketleri`ne tek `toplu` aksiyonla yazılır; çek tahsilat/ödemesi çek durumunu da günceller.
- Banka modülü: `pages/banka/` (`BankaPage`, `forms/BankaIslemModal`, `forms/BankaHesapFormModal`), örnek veri `data/bankaData.ts`, tipler `packages/shared/src/banka.ts` (`BANKA_ISLEM_YON`, masraf türleri/BSMV, `ibanGecerli`). Aynı depoda `bankaHesaplari` + `bankaHareketleri`: para yatırma/çekme kasa satırıyla, gelen/giden havale cari tahsilat/ödeme fişiyle aynı `islemId` ve belge no ile yazılır (`bankaIslemKaydet`, `kasaBankaTransfer`). Masraf/BSMV aynı işlemin ayrı satırlarıdır. Vadesiz hesap eksi bakiye veremez.
- Stok modülü: `pages/stok/` (`StokPage` kartlar + hareketler sekmesi, URL parametreli filtreler `?sekme=hareketler&cari=`, `StokKartPage`, `StokHareketTablosu`, `forms/StokFormModal`, `forms/StokDuzeltmeModal`), örnek veri `data/stokData.ts` (fatura hareketleri cari örnek faturalarıyla aynı `islemId`), tipler/hesap `packages/shared/src/stok.ts` (`STOK_HAREKET_YON`, `FATURA_STOK_HAREKET`, `stokYuruyen` = hareketli ağırlıklı ortalama). Aynı depoda `stoklar` + `stokHareketleri`; `faturaKaydet` stok seçili satırlardan (`FaturaSatiri.stokId`, hizmet hariç) stok hareketini cari hareketle aynı `islemId` ile yazar. Miktar ondalıklı olabilir (`miktarYuvarla`).
- Fatura modülü: `pages/fatura/` (`FaturaListPage` tür sekmeleri + no/tarih/tutar sıralama + cari filtresi, URL parametreli `?tur=&cari=&sirala=&yon=`; `FaturaDetayPage` `/faturalar/:id`; `faturaUi.tsx`). Form `pages/cari/forms/FaturaModal` (cari verilmezse formda seçilir). Depoda `faturalar` (`Fatura` = giriş + `islemId` + `toplam`), örnek `data/faturaData.ts` (cari/stok örnekleriyle aynı `islemId`). Perakende türleri (`PSF`/`PSIF`): cari isteğe bağlı; `kasaId` doluysa peşin → kasaya `perakende-satis`/`perakende-iade` satırı (cari varsa ekstreye fatura + tahsilat/ödeme), boşsa açık hesap ve cari zorunlu. `FATURA_TARAF` satış/alış/iade/perakende ayrımı.
- Vade takibi: faturada `odemeTipi` (`pesin`/`vadeli`/`acik-hesap`; iadede yok, perakende peşin = `kasaId`; boş/eski kayıt = açık hesap, `faturaOdemeTipi()`), vade tarihi yalnızca vadelide. Hesap `packages/shared/src/vade.ts` (`faturaTakipListesi`: kalan = tutar − işaretler − iade faturaları (`iadeFaturaNo` eşleşmesi), durum vadesi gelen/gelmeyen/açık hesap). Depoda `faturaOdemeleri` (`FaturaOdemeIsareti`, `faturaId` ile; YALNIZCA takip işareti, kasa/banka/cari hareketi yazmaz): `faturaOdemeIsaretle`, `odemeIsaretiGeriAl`, `faturaTakip`, `faturaTakibi`. Sayfa `pages/cari/VadeTakipPage` (`/cari/vade-takibi?liste=gelen|gelmeyen|acik&yon=tahsil|odeme&cari=`), üst sekmeler `CariSekmeleri`. Pencere `components/vade/OdemeIsaretModal` (sağ tık menüsünde takipteki faturalar için, `useSilme().odemeyiAc(faturaId)`). Depo sürüm 2 taşıması mevcut faturaları açık hesap yapar.
- Çek modülü: `pages/cek/` (`CekPage` sekmeler + vade dilimleri + cari/vade gruplu görünüm, URL parametreli; `cekUi.tsx` `vadeDilimi`, `acikMi`; `forms/CariSecModal` cari seçip carideki `CekGirisModal`/`CekCikisModal`'ı açar). Veri depodaki `cekler`; tahsil/ödeme `KasaIslemModal` (`cekId` ön seçimli) ile kasadan yapılır.
- Raporlar: `pages/rapor/` (`RaporlarPage` katalog, `RaporPage` `/raporlar/:id` filtre çubuğu + yazdır/CSV). Katalog `raporTanim.ts` (`RAPORLAR`; yeni rapor = `raporlar/<grup>.ts`'te `(veri, filtre) => RaporSonuc` + tanım), model `raporModel.ts` (`Bolum`/`Kolon`/`Kpi`, kolon tipleri para/bakiye/miktar…), ortak hesaplar `raporHesap.ts` (`gelirTablosu`, `kdvHesapla`, `cariYaslandirma`, `stokTarihte`), biçim/CSV `raporBicim.ts`, filtre URL'de (`useRaporFiltre`).
- Açılış fişi: kasa ("Kasa İşlemleri"), banka ("Hesap İşlemleri") ve cari kartı (Dekontlar, borç/alacak) için ortak `components/AcilisFisiModal`; depoda `kasaAcilisFisiKaydet`/`bankaAcilisFisiKaydet`/`cariAcilisFisiKaydet` yalnızca o hesaba `devir` satırı yazar (karşı hesap yok, seri `DVR-YYYY-NNNN`). Kart oluştururken girilen açılış bakiyesi de aynı `devir` türüdür. Nakit akışı ve gelir-gider `devir`i dışlar; bakiye listeleri (`cariDonem`/`kasaDonem`/`bankaDonem` `acilisDevirde=true`) dönem içi açılışı Devreden sütununa yazar.
- Silme / Son Silinenler: `components/silme/SilmeProvider.tsx` (`AppLayout`'ta sarılı; `useSilme().hedef(SilmeHedefi)` satıra yayılır → sağ tık / mobilde uzun basma menüsü; `SilDugmesi` detay sayfaları için). Açıklama zorunlu + ikinci onay. Plan/kontrol `data/silme.ts` (`silmePlaniOlustur`, `geriYuklemeEngeli`): silme birimi `islemId` (cari+kasa+banka+stok+fatura birlikte), çek durumları geri alınır, kasa/banka eksiye ve stok sıfır altına düşemez; kartlar hareketi varken silinemez. Depoda `silinenler` (tam kopya, kim/ne zaman, geri yükleme); sayfa `pages/silinen/SonSilinenlerPage` (`/son-silinenler`). Tipler `packages/shared/src/silme.ts`. Yeni bir liste satırı eklerken `silme.hedef(...)` yaymayı unutmayın.
- Düzenleme (sağ tık → Düzenle, `DuzenleDugmesi`): `components/silme/DuzenlePenceresi.tsx` kaydın türüne (ve açıldığı ekrana) göre ilgili formu `duzenle` değerleriyle açar. İşlemler `DuzenlemeKapsami` (`cariStore.tsx`) içinde çalışır: form eski işlem yokmuş gibi bir depo görür, kaydedince tek `duzenle` aksiyonuyla eski işlemin tüm bağlı kayıtları yenileriyle değişir (islemId, fatura ve çek kimliği korunur); sonuçta kasa/banka eksiye ya da stok sıfır altına düşerse kayıt yapılmaz. Yeni bir işlem formu eklerken `duzenle?` önyükleme desteği ve `DuzenlePenceresi`'nde eşlemesini ekleyin.
- Belgeler (işleme eklenen fatura/irsaliye görüntüsü, dekont, fiş): tipler/kurallar `packages/shared/src/belge.ts` (`BelgeKaydi`, kabul edilen türler resim+PDF, en fazla 10 MB, işlem başına 10; ileride `/api/belgeler` uçları). Depoda `belgeler` yalnızca bilgi tutar (`islemId` ile işleme bağlı); dosyalar `lib/belgeDeposu.ts`'te (demo: IndexedDB `muhasebe.belgeler` — silmeyin; `sunucuBelgeDeposu` hazır arayüz). Form alanı `components/belge/belgeAlani.tsx` (`useBelgeAlani(slotlar)` → `{alan, kaydet(fn)}`: dosyaları yazar, kaydı yapar, yeni/düzenlenen işleme bağlar). Sağ tık → Belge (ekle/görüntüle/sil) `BelgePenceresi`, satırlarda ataç `BelgeIsareti` (`SilmeProvider.tsx`), detay kartı `BelgelerKarti`. İşlem silinince belgeleri `SilinenVeri.belgeler` ile birlikte gider/geri gelir; tek belge silme `SilinenKayit.tur = 'belge'`; düzenleme belgeleri korur. Yeni işlem formuna `useBelgeAlani` ekleyin, yeni liste satırına `<BelgeIsareti islemId />`.
- Ortak form bileşenleri: `components/Modal.tsx`, `components/form.tsx` (`Field`, `Button`, `inputClass`, tarih yardımcıları), `components/MoneyInput.tsx` (kuruş döner; `parseKurus`).
- `apps/web/src/lib/api.ts` → `api<T>(path)` fetch sarmalayıcı (oturum tokenını `Authorization: Bearer` ekler), `/api` Vite proxy ile `localhost:4000`'e gider.
- Kimlik doğrulama: web `auth/` (`AuthContext` `useAuth`, `RequireAuth` korumalı rota sarmalayıcı, `OturumParcalari` kullanıcı menüsü + geçici şifre uyarısı), `lib/authArka.ts` (API ya da `VITE_DEMO_AUTH=true` ise tarayıcıda demo), `lib/oturum.ts` token deposu; sayfalar `pages/hesap/` (`HesapPage`, `KullanicilarPage` yönetici). API `modules/auth/` (scrypt + HS256 JWT, kullanıcılar şimdilik bellekte, admin env'den), `middleware/auth.ts` (`requireAuth`, `requireAdmin`); tipler `packages/shared/src/auth.ts`. Tüm iş modülü uçları oturum ister. Demo yayın: `.github/workflows/demo-pages.yml` → `gh-pages`.
- `apps/web/src/index.css` → Tailwind teması (`brand-*` renkleri) ve animasyonlar.
- `apps/api/src/app.ts` → Express kurulumu; `modules/index.ts` → `MODULES` listesi, her biri `/api/<path>`; yazılmamışlar `placeholder.ts` ile 501 döner.
- `apps/api/src/middleware/error.ts` → `HttpError(status, code, message, details?)`, ZodError → 400 `VALIDATION_ERROR`.
- `apps/api/src/config/env.ts` → zod ile ortam değişkenleri. `apps/api/test/` → Vitest testleri.
- `packages/shared/src/money.ts` (`formatMoney`, `toKurus`), `types.ts` (`ApiError`, `Paginated<T>`, `HealthResponse`).
- `docs/YOL_HARITASI.md` → aşamalar ve sıradaki adım. Bir adım bitince ✅ ile işaretle.

## Komutlar (kökten)
```bash
npm install
npm run dev            # shared'ı derler, API :4000 + web :5173
npm run typecheck      # tüm paketler
npm test               # api testleri (vitest)
npm run build          # CI bununla aynı: npm ci && npm run build && npm test
npm run build -w @muhasebe/shared   # shared değişince web/api'den önce derle
```

## Kurallar
- **Para:** Tutarlar her yerde **kuruş cinsinden tam sayı** (`number`, float değil). Sadece gösterimde `formatMoney(kurus)`. Kullanıcı girişini `toKurus()` ile çevir. KDV/iskonto hesabında satır bazında yuvarla (`Math.round`).
- **Tarih:** API'de ISO `YYYY-MM-DD` string; arayüzde `tr-TR` biçimi (`gg.aa.yyyy`).
- **Tipler:** API ile web arasında taşınan her tip `packages/shared/src/types.ts` içinde; iki tarafta kopyalama yok.
- **API modülü yapısı:** `modules/<ad>/<ad>.routes.ts`, `<ad>.service.ts`, `<ad>.schema.ts` (zod) + `test/<ad>.test.ts`; `modules/index.ts`'te placeholder yerine bağla. Hata için `HttpError` fırlat, yanıt biçimi `ApiError`. Liste uçları `Paginated<T>` döner.
- **ESM:** api ve shared'da göreli importlar `.js` uzantılı (`./foo.js`). Web'de `@/` takma adı = `apps/web/src`.
- **Arayüz:** Tailwind sınıfları, `slate` nötr + `brand` vurgu, `rounded-xl/2xl`, `border-slate-200`, beyaz kartlar. Simge gerekiyorsa `icons.tsx`'e satır içi SVG ekle, paket ekleme. Mobil uyumlu (önce mobil, `sm:/lg:` kırılımları).
- **Muhasebe:** Tekdüzen Hesap Planı (TDHP) kodları; her yevmiye fişinde borç toplamı = alacak toplamı. Ayrıntı için `muhasebe-uzmani` ajanı.
- **Test sitesi verisi asla sıfırlanmaz:** GitHub Pages demosu (`VITE_BOS_VERI=true`) depo verisini `data/kalicilik.ts` ile localStorage'da (`muhasebe.demo.veri`) saklar; kullanıcılar `muhasebe.demo.kullanicilar`'da. Bu anahtarları silmeyin/değiştirmeyin, depoyu örnek veriyle yeniden doldurmayın. Depo şeması değişirse (`State` alanı ekleme/yeniden adlandırma, kayıt biçimi) `SURUM`'u artırıp `TASIMALAR`'a taşıma adımı yazın; yeni dizi alanları kendiliğinden boş başlar.
- Yeni bağımlılık eklemeden önce gerçekten gerekli mi düşün; eklersen README'deki teknoloji tablosunu güncelle.
- Her yol haritası adımı ayrı dal + PR. PR'dan önce `npm run typecheck && npm test && npm run build`.

## Alt ajanlar ve komutlar (`.claude/`)
Ajanlar: `frontend-sayfa`, `backend-api`, `veritabani`, `muhasebe-uzmani`, `inceleyici`.
Komutlar: `/yeni-sayfa`, `/yeni-api`, `/kontrol`, `/siradaki-adim`.
Büyük işlerde ana oturumda dosya okumak yerine ilgili ajana devret; ajan sadece kendi alanının dosyalarını okur ve özet döner.
