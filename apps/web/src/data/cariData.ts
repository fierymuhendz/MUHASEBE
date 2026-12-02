/**
 * Cari modülü örnek verileri. Backend bağlandığında API'den gelecek.
 * Tutarlar kuruş cinsindendir.
 */
import type { CariHareket, CariKart, Cek } from '@muhasebe/shared';

export const ORNEK_CARILER: CariKart[] = [
  { id: 'c1', kod: 'MUS-0001', tur: 'musteri', ad: 'Ahmet', soyad: 'Yılmaz', vergiNo: '12345678901', telefon: '0532 111 22 33', eposta: 'ahmet.yilmaz@ornek.com', il: 'İstanbul', ilce: 'Kadıköy', adres: 'Moda Cad. No: 12', vadeGun: 30, riskLimiti: 25_000_000, aktif: true, olusturma: '2026-01-04' },
  { id: 'c2', kod: 'MUS-0002', tur: 'musteri', ad: 'Zeynep', soyad: 'Kaya', vergiNo: '23456789012', telefon: '0533 222 33 44', il: 'Ankara', ilce: 'Çankaya', vadeGun: 45, aktif: true, olusturma: '2026-01-09' },
  { id: 'c3', kod: 'MUS-0003', tur: 'musteri', ad: 'Demir Yapı Market Ltd. Şti.', vergiNo: '3216549870', vergiDairesi: 'Kozyatağı', telefon: '0216 444 55 66', eposta: 'muhasebe@demiryapi.com', il: 'İstanbul', ilce: 'Ataşehir', vadeGun: 60, riskLimiti: 100_000_000, aktif: true, olusturma: '2026-02-11' },
  { id: 'c4', kod: 'MUS-0004', tur: 'musteri', ad: 'Çağlar', soyad: 'Öztürk', telefon: '0544 987 65 43', il: 'İzmir', ilce: 'Bornova', aktif: true, olusturma: '2026-03-02' },
  { id: 'c5', kod: 'MUS-0005', tur: 'musteri', ad: 'Şule', soyad: 'Aydın', telefon: '0505 123 45 67', il: 'Bursa', ilce: 'Nilüfer', aktif: true, olusturma: '2026-04-15' },
  { id: 'c6', kod: 'TED-0001', tur: 'tedarikci', ad: 'Anadolu Gıda San. A.Ş.', vergiNo: '1234567890', vergiDairesi: 'Ostim', telefon: '0312 555 10 20', il: 'Ankara', ilce: 'Yenimahalle', vadeGun: 30, aktif: true, olusturma: '2026-01-05' },
  { id: 'c7', kod: 'TED-0002', tur: 'tedarikci', ad: 'Bereket Tarım Ürünleri', vergiNo: '9876543210', vergiDairesi: 'Konya Meram', il: 'Konya', aktif: true, olusturma: '2026-02-01' },
  { id: 'c8', kod: 'TED-0003', tur: 'tedarikci', ad: 'Mehmet', soyad: 'Çelik', vergiNo: '34567890123', telefon: '0538 777 88 99', il: 'Konya', ilce: 'Çumra', adres: 'Çiftçi — müstahsil', aktif: true, olusturma: '2026-05-20' },
  { id: 'c9', kod: 'TED-0004', tur: 'tedarikci', ad: 'Ege Ambalaj Ltd. Şti.', vergiNo: '5554443332', vergiDairesi: 'Karşıyaka', il: 'İzmir', aktif: true, olusturma: '2026-03-18' },
  { id: 'c10', kod: 'PER-0001', tur: 'personel', ad: 'Elif', soyad: 'Şahin', telefon: '0530 333 44 55', il: 'İstanbul', aktif: true, olusturma: '2026-01-02' },
  { id: 'c11', kod: 'PER-0002', tur: 'personel', ad: 'Burak', soyad: 'Arslan', telefon: '0531 444 55 66', il: 'İstanbul', aktif: true, olusturma: '2026-01-02' },
  { id: 'c12', kod: 'ARC-0001', tur: 'arac', ad: '34 ABC 123 — Ford Transit', aktif: true, olusturma: '2026-01-10' },
  { id: 'c13', kod: 'FSN-0001', tur: 'fason', ad: 'Usta Tekstil Fason Üretim', vergiNo: '7778889990', vergiDairesi: 'Merter', il: 'İstanbul', aktif: true, olusturma: '2026-02-20' },
  { id: 'c14', kod: 'GID-0001', tur: 'gider', ad: 'Elektrik Giderleri', aktif: true, olusturma: '2026-01-01' },
  { id: 'c15', kod: 'GID-0002', tur: 'gider', ad: 'Kira Giderleri', aktif: true, olusturma: '2026-01-01' },
  { id: 'c16', kod: 'GEL-0001', tur: 'gelir', ad: 'Kira Gelirleri', aktif: true, olusturma: '2026-01-01' },
  { id: 'c17', kod: 'SUB-0001', tur: 'sube', ad: 'Ankara Şubesi', il: 'Ankara', aktif: true, olusturma: '2026-01-01' },
  { id: 'c18', kod: 'SUB-0002', tur: 'sube', ad: 'İzmir Şubesi', il: 'İzmir', aktif: true, olusturma: '2026-01-01' },
];

type H = Omit<CariHareket, 'id'>;
const h = (x: H, i: number): CariHareket => ({ ...x, id: `h${i + 1}` });

export const ORNEK_HAREKETLER: CariHareket[] = (
  [
    { cariId: 'c1', tarih: '2026-01-01', belgeNo: 'DVR-2026', islemTuru: 'devir', aciklama: '2025 yılından devir', borc: 1_250_000, alacak: 0, islemId: 'i1' },
    { cariId: 'c1', tarih: '2026-10-05', vadeTarihi: '2026-11-04', belgeNo: 'SF-2026-0412', islemTuru: 'satis-faturasi', aciklama: 'Satış faturası', borc: 4_872_000, alacak: 0, islemId: 'i2' },
    { cariId: 'c1', tarih: '2026-10-21', belgeNo: 'TF-2026-0188', islemTuru: 'tahsilat', aciklama: 'Nakit tahsilat', borc: 0, alacak: 2_000_000, islemId: 'i3' },
    { cariId: 'c1', tarih: '2026-11-03', belgeNo: 'CG-2026-0041', islemTuru: 'cek-giris', aciklama: 'Çek girişi · Garanti BBVA · No 4481203', borc: 0, alacak: 1_500_000, islemId: 'i4' },
    { cariId: 'c1', tarih: '2026-11-18', vadeTarihi: '2026-12-18', belgeNo: 'SF-2026-0466', islemTuru: 'satis-faturasi', aciklama: 'Satış faturası', borc: 3_216_000, alacak: 0, islemId: 'i5' },
    { cariId: 'c1', tarih: '2026-11-25', belgeNo: 'SIF-2026-0012', islemTuru: 'satis-iade-faturasi', aciklama: 'Satış iade faturası (SF-2026-0466)', borc: 0, alacak: 360_000, islemId: 'i6' },
    { cariId: 'c2', tarih: '2026-09-12', belgeNo: 'SF-2026-0377', islemTuru: 'satis-faturasi', aciklama: 'Satış faturası', borc: 1_830_000, alacak: 0, islemId: 'i7' },
    { cariId: 'c2', tarih: '2026-10-30', belgeNo: 'TF-2026-0201', islemTuru: 'tahsilat', aciklama: 'Gelen EFT · Garanti BBVA', borc: 0, alacak: 1_830_000, islemId: 'i8' },
    { cariId: 'c3', tarih: '2026-08-14', belgeNo: 'SF-2026-0301', islemTuru: 'satis-faturasi', aciklama: 'Satış faturası', borc: 18_450_000, alacak: 0, islemId: 'i9' },
    { cariId: 'c3', tarih: '2026-10-02', belgeNo: 'CG-2026-0036', islemTuru: 'cek-giris', aciklama: 'Çek girişi · İş Bankası · No 0092311', borc: 0, alacak: 10_000_000, islemId: 'i10' },
    { cariId: 'c4', tarih: '2026-11-11', belgeNo: 'SF-2026-0455', islemTuru: 'satis-faturasi', aciklama: 'Satış faturası', borc: 642_000, alacak: 0, islemId: 'i11' },
    { cariId: 'c6', tarih: '2026-01-01', belgeNo: 'DVR-2026', islemTuru: 'devir', aciklama: '2025 yılından devir (alacaklı)', borc: 0, alacak: 3_400_000, islemId: 'i12' },
    { cariId: 'c6', tarih: '2026-10-08', belgeNo: 'AF-2026-0230', islemTuru: 'alis-faturasi', aciklama: 'Alış faturası', borc: 0, alacak: 12_960_000, islemId: 'i13' },
    { cariId: 'c6', tarih: '2026-10-28', belgeNo: 'OF-2026-0145', islemTuru: 'odeme', aciklama: 'Giden havale · İş Bankası', borc: 8_000_000, alacak: 0, islemId: 'i14' },
    { cariId: 'c6', tarih: '2026-11-15', belgeNo: 'CC-2026-0019', islemTuru: 'cek-cikis', aciklama: 'Çek çıkışı (ciro) · İş Bankası · No 0092311', borc: 10_000_000, alacak: 0, islemId: 'i15' },
    { cariId: 'c7', tarih: '2026-11-02', belgeNo: 'AF-2026-0251', islemTuru: 'alis-faturasi', aciklama: 'Alış faturası', borc: 0, alacak: 5_520_000, islemId: 'i16' },
    { cariId: 'c8', tarih: '2026-09-25', belgeNo: 'MM-2026-0007', islemTuru: 'mustahsil-makbuzu', aciklama: 'Müstahsil makbuzu (buğday)', borc: 0, alacak: 2_910_000, islemId: 'i17' },
    { cariId: 'c9', tarih: '2026-10-19', belgeNo: 'AF-2026-0240', islemTuru: 'alis-faturasi', aciklama: 'Alış faturası', borc: 0, alacak: 1_476_000, islemId: 'i18' },
    { cariId: 'c9', tarih: '2026-10-26', belgeNo: 'AIF-2026-0003', islemTuru: 'alis-iade-faturasi', aciklama: 'Alış iade faturası', borc: 216_000, alacak: 0, islemId: 'i19' },
    { cariId: 'c10', tarih: '2026-11-10', belgeNo: 'OF-2026-0160', islemTuru: 'odeme', aciklama: 'Personel avansı', borc: 1_500_000, alacak: 0, islemId: 'i20' },
    { cariId: 'c12', tarih: '2026-11-20', belgeNo: 'BD-2026-0031', islemTuru: 'borc-dekontu', aciklama: 'Yakıt gideri aracı yansıtma', borc: 420_000, alacak: 0, karsiCariId: 'c11', islemId: 'i21' },
    { cariId: 'c11', tarih: '2026-11-20', belgeNo: 'BD-2026-0031', islemTuru: 'borc-dekontu', aciklama: 'Yakıt gideri aracı yansıtma', borc: 0, alacak: 420_000, karsiCariId: 'c12', islemId: 'i21' },
    { cariId: 'c13', tarih: '2026-11-06', belgeNo: 'AF-2026-0256', islemTuru: 'alis-faturasi', aciklama: 'Fason dikim bedeli', borc: 0, alacak: 3_840_000, islemId: 'i22' },
    { cariId: 'c9', tarih: '2026-10-30', vadeTarihi: '2026-11-30', belgeNo: 'CC-2026-0018', islemTuru: 'cek-cikis', aciklama: 'Çek çıkışı (kendi çekimiz) · Garanti BBVA · No 1100457', borc: 1_260_000, alacak: 0, islemId: 'i24' },
    { cariId: 'c4', tarih: '2026-11-12', vadeTarihi: '2026-11-27', belgeNo: 'CG-2026-0042', islemTuru: 'cek-giris', aciklama: 'Çek girişi · Yapı Kredi · No 5520981', borc: 0, alacak: 642_000, islemId: 'i25' },
    { cariId: 'c7', tarih: '2026-11-20', vadeTarihi: '2026-12-15', belgeNo: 'CC-2026-0020', islemTuru: 'cek-cikis', aciklama: 'Çek çıkışı (kendi çekimiz) · Garanti BBVA · No 1100458', borc: 2_000_000, alacak: 0, islemId: 'i26' },
    { cariId: 'c3', tarih: '2026-11-22', belgeNo: 'TF-2026-0205', islemTuru: 'tahsilat', aciklama: 'Gelen havale · İş Bankası', borc: 0, alacak: 3_000_000, islemId: 'i27' },
    { cariId: 'c1', tarih: '2026-11-14', vadeTarihi: '2026-11-28', belgeNo: 'CG-2026-0043', islemTuru: 'cek-giris', aciklama: 'Çek girişi · Akbank · No 3307719', borc: 0, alacak: 1_000_000, islemId: 'i28' },
    { cariId: 'c3', tarih: '2026-11-24', vadeTarihi: '2026-12-04', belgeNo: 'CG-2026-0044', islemTuru: 'cek-giris', aciklama: 'Çek girişi · İş Bankası · No 0092377', borc: 0, alacak: 4_500_000, islemId: 'i29' },
    { cariId: 'c8', tarih: '2026-11-25', vadeTarihi: '2026-12-04', belgeNo: 'CC-2026-0021', islemTuru: 'cek-cikis', aciklama: 'Çek çıkışı (kendi çekimiz) · Garanti BBVA · No 1100459', borc: 1_500_000, alacak: 0, islemId: 'i30' },
    { cariId: 'c13', tarih: '2026-11-27', vadeTarihi: '2026-12-31', belgeNo: 'CC-2026-0022', islemTuru: 'cek-cikis', aciklama: 'Çek çıkışı (kendi çekimiz) · Garanti BBVA · No 1100460', borc: 2_500_000, alacak: 0, islemId: 'i31' },
    { cariId: 'c14', tarih: '2026-11-12', belgeNo: 'AD-2026-0014', islemTuru: 'alacak-dekontu', aciklama: 'Ekim elektrik faturası', borc: 0, alacak: 615_400, karsiCariId: 'c17', islemId: 'i23' },
    { cariId: 'c17', tarih: '2026-11-12', belgeNo: 'AD-2026-0014', islemTuru: 'alacak-dekontu', aciklama: 'Ekim elektrik faturası', borc: 615_400, alacak: 0, karsiCariId: 'c14', islemId: 'i23' },
  ] satisfies H[]
).map(h);

export const ORNEK_CEKLER: Cek[] = [
  { id: 'k1', cekNo: '4481203', banka: 'Garanti BBVA', sube: 'Kadıköy', kesideci: 'Ahmet Yılmaz', vadeTarihi: '2027-01-15', tutar: 1_500_000, durum: 'portfoy', alinanCariId: 'c1', kendiCekimiz: false },
  { id: 'k2', cekNo: '0092311', banka: 'İş Bankası', sube: 'Ataşehir', kesideci: 'Demir Yapı Market Ltd. Şti.', vadeTarihi: '2026-12-20', tutar: 10_000_000, durum: 'ciro', alinanCariId: 'c3', verilenCariId: 'c6', kendiCekimiz: false },
  { id: 'k3', cekNo: '7713550', banka: 'Akbank', sube: 'Bornova', kesideci: 'Karaca Kırtasiye', vadeTarihi: '2027-02-28', tutar: 2_750_000, durum: 'portfoy', kendiCekimiz: false },
  { id: 'k4', cekNo: '1100457', banka: 'Garanti BBVA', kesideci: 'Demo Firma A.Ş.', vadeTarihi: '2026-11-30', tutar: 1_260_000, durum: 'odendi', verilenCariId: 'c9', kendiCekimiz: true },
  { id: 'k5', cekNo: '5520981', banka: 'Yapı Kredi', sube: 'Bornova', kesideci: 'Çağlar Öztürk', vadeTarihi: '2026-11-27', tutar: 642_000, durum: 'tahsil', alinanCariId: 'c4', kendiCekimiz: false },
  { id: 'k6', cekNo: '1100458', banka: 'Garanti BBVA', kesideci: 'Demo Firma A.Ş.', vadeTarihi: '2026-12-15', tutar: 2_000_000, durum: 'verildi', verilenCariId: 'c7', kendiCekimiz: true },
  { id: 'k7', cekNo: '3307719', banka: 'Akbank', sube: 'Moda', kesideci: 'Yılmaz Mobilya Ltd. Şti.', vadeTarihi: '2026-11-28', tutar: 1_000_000, durum: 'portfoy', alinanCariId: 'c1', kendiCekimiz: false },
  { id: 'k8', cekNo: '0092377', banka: 'İş Bankası', sube: 'Ataşehir', kesideci: 'Demir Yapı Market Ltd. Şti.', vadeTarihi: '2026-12-04', tutar: 4_500_000, durum: 'portfoy', alinanCariId: 'c3', kendiCekimiz: false },
  { id: 'k9', cekNo: '1100459', banka: 'Garanti BBVA', kesideci: 'Demo Firma A.Ş.', vadeTarihi: '2026-12-04', tutar: 1_500_000, durum: 'verildi', verilenCariId: 'c8', kendiCekimiz: true },
  { id: 'k10', cekNo: '1100460', banka: 'Garanti BBVA', kesideci: 'Demo Firma A.Ş.', vadeTarihi: '2026-12-31', tutar: 2_500_000, durum: 'verildi', verilenCariId: 'c13', kendiCekimiz: true },
];

/**
 * Tahsilat/ödeme fişlerinde seçilen banka ve POS hesapları.
 * Kasalar artık depoda (`store.kasalar`) tutulur; yeni kasa eklenebilir.
 */
/** Kredi kartı ile tahsilatta kullanılan POS hesapları (banka hesapları banka modülünde). */
export const POS_HESAPLARI: { id: string; ad: string }[] = [{ id: 'pos-garanti', ad: 'Garanti POS (kredi kartı)' }];

export const BIRIMLER = ['Adet', 'Kg', 'Lt', 'Mt', 'M²', 'Paket', 'Koli', 'Saat', 'Ton'];
