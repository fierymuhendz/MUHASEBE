/**
 * Stok modülü örnek verileri. Fatura kaynaklı hareketler, cari örnek verisindeki
 * faturalarla aynı `islemId`/belge no'yu taşır ve net tutarları o faturalarla tutarlıdır.
 * Tutarlar kuruş cinsindendir.
 */
import type { StokHareket, StokHareketTuru, StokKart } from '@muhasebe/shared';

const TL = (n: number) => Math.round(n * 100);

export const ORNEK_STOKLAR: StokKart[] = [
  { id: 's1', kod: 'STK-0001', ad: 'Koli 40×30×30 (3 katlı)', tur: 'ticari-mal', grup: 'Ambalaj', birim: 'Adet', kdvOrani: 20, alisFiyati: TL(18), satisFiyati: TL(25), barkod: '8690000000011', kritikSeviye: 500, aktif: true, olusturma: '2026-01-01' },
  { id: 's2', kod: 'STK-0002', ad: 'Streç Film 50 cm', tur: 'ticari-mal', grup: 'Ambalaj', birim: 'Adet', kdvOrani: 20, alisFiyati: TL(145), satisFiyati: TL(195), barkod: '8690000000028', kritikSeviye: 120, aktif: true, olusturma: '2026-01-01' },
  { id: 's3', kod: 'STK-0003', ad: 'Kağıt Havlu 12’li', tur: 'ticari-mal', grup: 'Kâğıt', birim: 'Paket', kdvOrani: 20, alisFiyati: TL(210), satisFiyati: TL(280), barkod: '8690000000035', kritikSeviye: 100, aktif: true, olusturma: '2026-01-01' },
  { id: 's4', kod: 'STK-0004', ad: 'Tuvalet Kağıdı 32’li', tur: 'ticari-mal', grup: 'Kâğıt', birim: 'Paket', kdvOrani: 20, alisFiyati: TL(260), satisFiyati: TL(340), kritikSeviye: 80, aktif: true, olusturma: '2026-01-01' },
  { id: 's5', kod: 'STK-0005', ad: 'Sıvı Sabun 5 Lt', tur: 'ticari-mal', grup: 'Temizlik', birim: 'Adet', kdvOrani: 20, alisFiyati: TL(120), satisFiyati: TL(165), kritikSeviye: 40, aktif: true, olusturma: '2026-01-01' },
  { id: 's6', kod: 'STK-0006', ad: 'Çamaşır Suyu 4 Lt', tur: 'ticari-mal', grup: 'Temizlik', birim: 'Adet', kdvOrani: 20, alisFiyati: TL(55), satisFiyati: TL(80), kritikSeviye: 60, aktif: true, olusturma: '2026-01-01' },
  { id: 's7', kod: 'STK-0007', ad: 'Ahşap Palet 120×80', tur: 'ticari-mal', grup: 'Lojistik', birim: 'Adet', kdvOrani: 20, alisFiyati: TL(200), satisFiyati: TL(260), aktif: true, olusturma: '2026-02-01' },
  { id: 's8', kod: 'STK-0008', ad: 'Koli Bandı 45 mm', tur: 'ticari-mal', grup: 'Ambalaj', birim: 'Adet', kdvOrani: 20, alisFiyati: TL(22), satisFiyati: TL(35), kritikSeviye: 50, aktif: true, olusturma: '2026-01-01' },
  { id: 's9', kod: 'HMD-0001', ad: 'Buğday (ekmeklik)', tur: 'hammadde', grup: 'Tarım', birim: 'Kg', kdvOrani: 1, alisFiyati: TL(10), satisFiyati: TL(12), aktif: true, olusturma: '2026-05-20' },
  { id: 's10', kod: 'HZM-0001', ad: 'Nakliye Hizmeti', tur: 'hizmet', grup: 'Hizmet', birim: 'Adet', kdvOrani: 20, alisFiyati: 0, satisFiyati: TL(1_300), aktif: true, olusturma: '2026-01-01' },
];

/** [stokId, miktar, birim fiyat TL] */
type Satir = [string, number, number];
interface Belge {
  tarih: string;
  belgeNo: string;
  tur: StokHareketTuru;
  cariId?: string;
  islemId: string;
  aciklama: string;
  satirlar: Satir[];
}

const BELGELER: Belge[] = [
  {
    tarih: '2026-01-01', belgeNo: 'DVR-2026', tur: 'devir', islemId: 'sd1', aciklama: '2025 yılından devir',
    satirlar: [['s1', 3000, 18], ['s2', 200, 140], ['s3', 400, 200], ['s4', 300, 250], ['s5', 150, 115], ['s6', 300, 52], ['s8', 40, 22]],
  },
  {
    tarih: '2026-08-14', belgeNo: 'SF-2026-0301', tur: 'satis', cariId: 'c3', islemId: 'i9', aciklama: 'Satış faturası',
    satirlar: [['s1', 1500, 25], ['s2', 80, 195], ['s3', 200, 280], ['s4', 100, 340], ['s5', 50, 165], ['s6', 30, 80]],
  },
  { tarih: '2026-09-12', belgeNo: 'SF-2026-0377', tur: 'satis', cariId: 'c2', islemId: 'i7', aciklama: 'Satış faturası', satirlar: [['s2', 50, 195], ['s5', 20, 165], ['s6', 20, 80], ['s1', 24, 25]] },
  { tarih: '2026-09-25', belgeNo: 'MM-2026-0007', tur: 'mustahsil', cariId: 'c8', islemId: 'i17', aciklama: 'Müstahsil makbuzu (buğday)', satirlar: [['s9', 3000, 10]] },
  { tarih: '2026-10-05', belgeNo: 'SF-2026-0412', tur: 'satis', cariId: 'c1', islemId: 'i2', aciklama: 'Satış faturası', satirlar: [['s3', 80, 280], ['s4', 40, 340], ['s5', 20, 165]] },
  { tarih: '2026-10-08', belgeNo: 'AF-2026-0230', tur: 'alis', cariId: 'c6', islemId: 'i13', aciklama: 'Alış faturası', satirlar: [['s3', 300, 210], ['s4', 150, 260], ['s5', 50, 120]] },
  { tarih: '2026-10-19', belgeNo: 'AF-2026-0240', tur: 'alis', cariId: 'c9', islemId: 'i18', aciklama: 'Alış faturası', satirlar: [['s1', 300, 18], ['s2', 40, 145], ['s6', 20, 55]] },
  { tarih: '2026-10-26', belgeNo: 'AIF-2026-0003', tur: 'alis-iade', cariId: 'c9', islemId: 'i19', aciklama: 'Alış iadesi (hasarlı koli)', satirlar: [['s1', 100, 18]] },
  { tarih: '2026-11-02', belgeNo: 'AF-2026-0251', tur: 'alis', cariId: 'c7', islemId: 'i16', aciklama: 'Alış faturası', satirlar: [['s7', 230, 200]] },
  { tarih: '2026-11-11', belgeNo: 'SF-2026-0455', tur: 'satis', cariId: 'c4', islemId: 'i11', aciklama: 'Satış faturası', satirlar: [['s5', 10, 165], ['s6', 20, 80], ['s2', 10, 195], ['s1', 6, 25]] },
  { tarih: '2026-11-18', belgeNo: 'SF-2026-0466', tur: 'satis', cariId: 'c1', islemId: 'i5', aciklama: 'Satış faturası', satirlar: [['s3', 60, 280], ['s4', 25, 340], ['s6', 15, 80], ['s1', 12, 25]] },
  { tarih: '2026-11-25', belgeNo: 'SIF-2026-0012', tur: 'satis-iade', cariId: 'c1', islemId: 'i6', aciklama: 'Satış iadesi (SF-2026-0466)', satirlar: [['s3', 10, 280], ['s1', 8, 25]] },
  { tarih: '2026-11-28', belgeNo: 'SYM-2026-0001', tur: 'fire', islemId: 'sd2', aciklama: 'Kasım sayımı · kırık bidon', satirlar: [['s6', 5, 0]] },
];

/**
 * SF-2026-0412'deki 1.300 TL nakliye satırı hizmet kartıdır; hizmetler stok hareketi
 * oluşturmadığından burada yer almaz (fatura net toplamı 40.600 TL).
 */
export const ORNEK_STOK_HAREKETLERI: StokHareket[] = BELGELER.flatMap((b, bi) =>
  b.satirlar.map(([stokId, miktar, fiyat], si) => ({
    id: `sh${bi + 1}-${si + 1}`,
    stokId,
    tarih: b.tarih,
    belgeNo: b.belgeNo,
    hareketTuru: b.tur,
    miktar,
    birimFiyat: TL(fiyat),
    tutar: Math.round(miktar * TL(fiyat)),
    cariId: b.cariId,
    islemId: b.islemId,
    aciklama: b.aciklama,
  })),
);
