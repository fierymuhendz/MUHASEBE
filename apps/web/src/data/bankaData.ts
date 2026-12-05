/**
 * Banka modülü örnek verileri. Backend bağlandığında API'den gelecek.
 * - Para yatırma/çekme satırları `kasaData.ts`'teki kasa hareketleriyle aynı `islemId` ve belge no'yu taşır.
 * - Gelen/giden havale satırları `cariData.ts`'teki tahsilat/ödeme fişleriyle aynı `islemId`'yi taşır.
 */
import type { BankaHareket, BankaHesabi } from '@muhasebe/shared';

export const ORNEK_BANKA_HESAPLARI: BankaHesabi[] = [
  { id: 'banka-garanti', kod: 'BNK-01', banka: 'Garanti BBVA', sube: 'Kadıköy', hesapNo: '6295471', iban: 'TR65 0006 2000 1234 0000 0629 54', ad: 'Garanti BBVA · Kadıköy', paraBirimi: 'TRY', varsayilan: true, aktif: true, olusturma: '2026-01-01' },
  { id: 'banka-isbank', kod: 'BNK-02', banka: 'İş Bankası', sube: 'Ataşehir', hesapNo: '2345678901', iban: 'TR29 0006 4000 0011 2345 6789 01', ad: 'İş Bankası · Ataşehir', paraBirimi: 'TRY', varsayilan: false, aktif: true, olusturma: '2026-01-01' },
  { id: 'banka-ziraat', kod: 'BNK-03', banka: 'Ziraat Bankası', sube: 'Merkez', hesapNo: '7890012', iban: 'TR57 0001 0001 2345 6789 0012 00', ad: 'Ziraat Bankası · Merkez', paraBirimi: 'TRY', varsayilan: false, aktif: true, olusturma: '2026-01-01' },
];

type H = Omit<BankaHareket, 'id'>;
const b = (x: H, i: number): BankaHareket => ({ ...x, id: `bh${i + 1}` });

export const ORNEK_BANKA_HAREKETLERI: BankaHareket[] = (
  [
    { bankaHesapId: 'banka-garanti', tarih: '2026-01-01', belgeNo: 'DVR-2026', islemTuru: 'devir', aciklama: '2025 yılından devir', giris: 8_500_000, cikis: 0, islemId: 'bi1' },
    { bankaHesapId: 'banka-isbank', tarih: '2026-01-01', belgeNo: 'DVR-2026', islemTuru: 'devir', aciklama: '2025 yılından devir', giris: 15_000_000, cikis: 0, islemId: 'bi2' },
    { bankaHesapId: 'banka-ziraat', tarih: '2026-01-01', belgeNo: 'DVR-2026', islemTuru: 'devir', aciklama: '2025 yılından devir', giris: 4_000_000, cikis: 0, islemId: 'bi3' },
    // Kasa ile ortak (ki2, ki3)
    { bankaHesapId: 'banka-garanti', tarih: '2026-10-24', belgeNo: 'BY-2026-0001', islemTuru: 'para-yatirma', aciklama: 'Garanti hesabına nakit yatırıldı', giris: 2_500_000, cikis: 0, kasaId: 'kasa-merkez', islemId: 'ki2' },
    { bankaHesapId: 'banka-isbank', tarih: '2026-10-28', belgeNo: 'OF-2026-0145', islemTuru: 'giden-havale', aciklama: 'Giden havale · İş Bankası', giris: 0, cikis: 8_000_000, cariId: 'c6', islemId: 'i14' },
    { bankaHesapId: 'banka-isbank', tarih: '2026-10-28', belgeNo: 'OF-2026-0145', islemTuru: 'masraf', aciklama: 'Havale/EFT ücreti', giris: 0, cikis: 4_500, masrafTuru: 'havale-eft', islemId: 'i14' },
    { bankaHesapId: 'banka-isbank', tarih: '2026-10-28', belgeNo: 'OF-2026-0145', islemTuru: 'masraf', aciklama: 'BSMV (%5)', giris: 0, cikis: 225, masrafTuru: 'bsmv', islemId: 'i14' },
    { bankaHesapId: 'banka-garanti', tarih: '2026-10-30', belgeNo: 'TF-2026-0201', islemTuru: 'gelen-havale', aciklama: 'Gelen EFT · Garanti BBVA', giris: 1_830_000, cikis: 0, cariId: 'c2', islemId: 'i8' },
    { bankaHesapId: 'banka-isbank', tarih: '2026-11-05', belgeNo: 'BC-2026-0001', islemTuru: 'para-cekme', aciklama: 'Kasa ihtiyacı için çekildi', giris: 0, cikis: 1_000_000, kasaId: 'kasa-merkez', islemId: 'ki3' },
    { bankaHesapId: 'banka-garanti', tarih: '2026-11-14', belgeNo: 'VR-2026-0001', islemTuru: 'virman-giden', aciklama: 'Ziraat hesabına virman', giris: 0, cikis: 2_000_000, karsiBankaHesapId: 'banka-ziraat', islemId: 'bi4' },
    { bankaHesapId: 'banka-ziraat', tarih: '2026-11-14', belgeNo: 'VR-2026-0001', islemTuru: 'virman-gelen', aciklama: 'Garanti hesabından virman', giris: 2_000_000, cikis: 0, karsiBankaHesapId: 'banka-garanti', islemId: 'bi4' },
    { bankaHesapId: 'banka-isbank', tarih: '2026-11-22', belgeNo: 'TF-2026-0205', islemTuru: 'gelen-havale', aciklama: 'Gelen havale · İş Bankası', giris: 3_000_000, cikis: 0, cariId: 'c3', islemId: 'i27' },
    { bankaHesapId: 'banka-ziraat', tarih: '2026-11-25', belgeNo: 'BM-2026-0001', islemTuru: 'masraf', aciklama: 'Teminat mektubu komisyonu', giris: 0, cikis: 75_000, masrafTuru: 'komisyon', islemId: 'bi5' },
    { bankaHesapId: 'banka-ziraat', tarih: '2026-11-25', belgeNo: 'BM-2026-0001', islemTuru: 'masraf', aciklama: 'BSMV (%5)', giris: 0, cikis: 3_750, masrafTuru: 'bsmv', islemId: 'bi5' },
    { bankaHesapId: 'banka-garanti', tarih: '2026-11-30', belgeNo: 'BM-2026-0002', islemTuru: 'masraf', aciklama: 'Kasım hesap işletim ücreti', giris: 0, cikis: 15_000, masrafTuru: 'hesap-isletim', islemId: 'bi6' },
    { bankaHesapId: 'banka-garanti', tarih: '2026-11-30', belgeNo: 'BM-2026-0002', islemTuru: 'masraf', aciklama: 'BSMV (%5)', giris: 0, cikis: 750, masrafTuru: 'bsmv', islemId: 'bi6' },
  ] satisfies H[]
).map(b);
