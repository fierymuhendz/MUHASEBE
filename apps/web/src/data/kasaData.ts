/**
 * Kasa modülü örnek verileri. Backend bağlandığında API'den gelecek.
 * Cari tahsilat/ödeme satırları `cariData.ts`'teki cari hareketleriyle aynı `islemId`'yi taşır.
 */
import type { BankaHesabi, Kasa, KasaHareket } from '@muhasebe/shared';

export const ORNEK_KASALAR: Kasa[] = [
  { id: 'kasa-merkez', kod: 'KASA-01', ad: 'Merkez Kasa', paraBirimi: 'TRY', varsayilan: true, aktif: true, olusturma: '2026-01-01' },
];

/** Banka modülü gelene kadar basit örnek banka hesapları. */
export const BANKA_HESAPLARI: BankaHesabi[] = [
  { id: 'banka-garanti', banka: 'Garanti BBVA', sube: 'Kadıköy', iban: 'TR12 0006 2000 1234 0006 2954 71', ad: 'Garanti BBVA · TR12 0006 2000 …' },
  { id: 'banka-isbank', banka: 'İş Bankası', sube: 'Ataşehir', iban: 'TR33 0006 4000 0011 2345 6789 01', ad: 'İş Bankası · TR33 0006 4000 …' },
  { id: 'banka-ziraat', banka: 'Ziraat Bankası', sube: 'Merkez', iban: 'TR45 0001 0000 0123 4567 8900 12', ad: 'Ziraat Bankası · TR45 0001 0000 …' },
];

type H = Omit<KasaHareket, 'id' | 'kasaId'>;
const k = (x: H, i: number): KasaHareket => ({ ...x, kasaId: 'kasa-merkez', id: `kh${i + 1}` });

export const ORNEK_KASA_HAREKETLERI: KasaHareket[] = (
  [
    { tarih: '2026-01-01', belgeNo: 'DVR-2026', islemTuru: 'devir', aciklama: '2025 yılından devir', giris: 3_500_000, cikis: 0, islemId: 'ki1' },
    { tarih: '2026-10-21', belgeNo: 'TF-2026-0188', islemTuru: 'cari-tahsilat', aciklama: 'Nakit tahsilat', giris: 2_000_000, cikis: 0, cariId: 'c1', islemId: 'i3' },
    { tarih: '2026-10-24', belgeNo: 'BY-2026-0001', islemTuru: 'bankaya-yatirilan', aciklama: 'Garanti hesabına nakit yatırıldı', giris: 0, cikis: 2_500_000, bankaHesapId: 'banka-garanti', islemId: 'ki2' },
    { tarih: '2026-11-05', belgeNo: 'BC-2026-0001', islemTuru: 'bankadan-cekilen', aciklama: 'Kasa ihtiyacı için çekildi', giris: 1_000_000, cikis: 0, bankaHesapId: 'banka-isbank', islemId: 'ki3' },
    { tarih: '2026-11-10', belgeNo: 'OF-2026-0160', islemTuru: 'cari-odeme', aciklama: 'Personel avansı', giris: 0, cikis: 1_500_000, cariId: 'c10', islemId: 'i20' },
    { tarih: '2026-11-27', belgeNo: 'CT-2026-0001', islemTuru: 'cek-tahsilat', aciklama: 'Çek tahsilatı · Yapı Kredi · No 5520981', giris: 642_000, cikis: 0, cekId: 'k5', islemId: 'ki4' },
    { tarih: '2026-11-30', belgeNo: 'CO-2026-0001', islemTuru: 'cek-odeme', aciklama: 'Çek ödemesi · Garanti BBVA · No 1100457', giris: 0, cikis: 1_260_000, cekId: 'k4', islemId: 'ki5' },
  ] satisfies H[]
).map(k);
