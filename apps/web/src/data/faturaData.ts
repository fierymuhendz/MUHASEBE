/**
 * Fatura belgeleri örnek verisi. Cari faturaları `cariData.ts`'teki cari hareketleriyle,
 * stok satırları `stokData.ts`'teki stok hareketleriyle aynı `islemId` / belge no'yu taşır
 * ve tutarları birebir tutarlıdır (net × KDV). Perakende faturaların kasa, stok ve (açık
 * hesapta) cari satırları da burada üretilir ve depoya başlangıçta eklenir.
 * Tutarlar kuruş cinsindendir.
 */
import {
  FATURA_STOK_HAREKET,
  faturaHesapla,
  faturaSatirHesapla,
  type CariHareket,
  type Fatura,
  type FaturaGirisi,
  type FaturaSatiri,
  type KasaHareket,
  type StokHareket,
} from '@muhasebe/shared';
import { ORNEK_STOKLAR } from './stokData';

const TL = (n: number) => Math.round(n * 100);

/** Stok kartından satır (ad, birim ve KDV karttan gelir). */
function st(stokId: string, miktar: number, fiyatTL: number, iskontoOrani = 0): FaturaSatiri {
  const s = ORNEK_STOKLAR.find((x) => x.id === stokId)!;
  return { stokId, aciklama: s.ad, miktar, birim: s.birim, birimFiyat: TL(fiyatTL), iskontoOrani, kdvOrani: s.kdvOrani };
}

/** Stoka bağlı olmayan serbest satır. */
const serbest = (aciklama: string, miktar: number, birim: string, fiyatTL: number, kdvOrani = 20): FaturaSatiri => ({
  aciklama,
  miktar,
  birim,
  birimFiyat: TL(fiyatTL),
  iskontoOrani: 0,
  kdvOrani,
});

type G = FaturaGirisi & { islemId: string };
const fatura = (g: G, i: number): Fatura => ({ ...g, id: `f${i + 1}`, toplam: faturaHesapla(g) });

const GIRISLER: G[] = [
  {
    tur: 'satis-faturasi', cariId: 'c3', tarih: '2026-08-14', belgeNo: 'SF-2026-0301', islemId: 'i9', aciklama: 'Satış faturası',
    satirlar: [st('s1', 1500, 25), st('s2', 80, 195), st('s3', 200, 280), st('s4', 100, 340), st('s5', 50, 165), st('s6', 30, 80)],
  },
  { tur: 'satis-faturasi', cariId: 'c2', tarih: '2026-09-12', belgeNo: 'SF-2026-0377', islemId: 'i7', aciklama: 'Satış faturası', satirlar: [st('s2', 50, 195), st('s5', 20, 165), st('s6', 20, 80), st('s1', 24, 25)] },
  {
    tur: 'mustahsil-makbuzu', cariId: 'c8', tarih: '2026-09-25', belgeNo: 'MM-2026-0007', islemId: 'i17', aciklama: 'Müstahsil makbuzu (buğday)',
    satirlar: [{ ...st('s9', 3000, 10), kdvOrani: 0 }], stopajOrani: 2, sgkKesintiOrani: 1,
  },
  {
    tur: 'satis-faturasi', cariId: 'c1', tarih: '2026-10-05', vadeTarihi: '2026-11-04', belgeNo: 'SF-2026-0412', islemId: 'i2', aciklama: 'Satış faturası',
    satirlar: [st('s3', 80, 280), st('s4', 40, 340), st('s5', 20, 165), st('s10', 1, 1300)],
  },
  { tur: 'alis-faturasi', cariId: 'c6', tarih: '2026-10-08', belgeNo: 'AF-2026-0230', islemId: 'i13', aciklama: 'Alış faturası', satirlar: [st('s3', 300, 210), st('s4', 150, 260), st('s5', 50, 120)] },
  { tur: 'alis-faturasi', cariId: 'c9', tarih: '2026-10-19', belgeNo: 'AF-2026-0240', islemId: 'i18', aciklama: 'Alış faturası', satirlar: [st('s1', 300, 18), st('s2', 40, 145), st('s6', 20, 55)] },
  {
    tur: 'alis-iade-faturasi', cariId: 'c9', tarih: '2026-10-26', belgeNo: 'AIF-2026-0003', iadeFaturaNo: 'AF-2026-0240', islemId: 'i19', aciklama: 'Alış iadesi (hasarlı koli)',
    satirlar: [st('s1', 100, 18)],
  },
  { tur: 'alis-faturasi', cariId: 'c7', tarih: '2026-11-02', belgeNo: 'AF-2026-0251', islemId: 'i16', aciklama: 'Alış faturası', satirlar: [st('s7', 230, 200)] },
  { tur: 'alis-faturasi', cariId: 'c13', tarih: '2026-11-06', belgeNo: 'AF-2026-0256', islemId: 'i22', aciklama: 'Fason dikim bedeli', satirlar: [serbest('Fason dikim işçiliği', 800, 'Adet', 40)] },
  { tur: 'satis-faturasi', cariId: 'c4', tarih: '2026-11-11', belgeNo: 'SF-2026-0455', islemId: 'i11', aciklama: 'Satış faturası', satirlar: [st('s5', 10, 165), st('s6', 20, 80), st('s2', 10, 195), st('s1', 6, 25)] },
  {
    tur: 'satis-faturasi', cariId: 'c1', tarih: '2026-11-18', vadeTarihi: '2026-12-18', belgeNo: 'SF-2026-0466', islemId: 'i5', aciklama: 'Satış faturası',
    satirlar: [st('s3', 60, 280), st('s4', 25, 340), st('s6', 15, 80), st('s1', 12, 25)],
  },
  {
    tur: 'satis-iade-faturasi', cariId: 'c1', tarih: '2026-11-25', belgeNo: 'SIF-2026-0012', iadeFaturaNo: 'SF-2026-0466', islemId: 'i6', aciklama: 'Satış iadesi (SF-2026-0466)',
    satirlar: [st('s3', 10, 280), st('s1', 8, 25)],
  },
  // Perakende (cari seçilmeden, peşin → kasa)
  {
    tur: 'perakende-satis-faturasi', tarih: '2026-11-21', belgeNo: 'PSF-2026-0001', islemId: 'pf1', kasaId: 'kasa-merkez', aciklama: 'Perakende satış',
    satirlar: [st('s3', 2, 280), st('s6', 3, 80)],
  },
  {
    tur: 'perakende-satis-faturasi', tarih: '2026-11-26', belgeNo: 'PSF-2026-0002', islemId: 'pf2', kasaId: 'kasa-merkez', musteriAdi: 'Hakan Er', musteriVergiNo: '45678901234', aciklama: 'Perakende satış',
    satirlar: [st('s5', 1, 165), st('s8', 10, 35, 5)],
  },
  {
    tur: 'perakende-satis-iade-faturasi', tarih: '2026-11-27', belgeNo: 'PSIF-2026-0001', iadeFaturaNo: 'PSF-2026-0002', islemId: 'pf3', kasaId: 'kasa-merkez', musteriAdi: 'Hakan Er', musteriVergiNo: '45678901234',
    aciklama: 'Perakende iade (PSF-2026-0002)', satirlar: [st('s8', 2, 35, 5)],
  },
  // Perakende, cari kartlı açık hesap (veresiye)
  {
    tur: 'perakende-satis-faturasi', cariId: 'c5', tarih: '2026-11-29', vadeTarihi: '2026-12-29', belgeNo: 'PSF-2026-0003', islemId: 'pf4', aciklama: 'Perakende satış (açık hesap)',
    satirlar: [st('s4', 3, 340)],
  },
];

export const ORNEK_FATURALAR: Fatura[] = GIRISLER.map(fatura);

/* ------------------------------------------------------------------ */
/* Perakende örneklerinin kasa / stok / cari satırları                 */
/* ------------------------------------------------------------------ */

const perakendeler = ORNEK_FATURALAR.filter((f) => f.tur === 'perakende-satis-faturasi' || f.tur === 'perakende-satis-iade-faturasi');

export const PERAKENDE_KASA_HAREKETLERI: KasaHareket[] = perakendeler
  .filter((f) => f.kasaId)
  .map((f, i) => {
    const iade = f.tur === 'perakende-satis-iade-faturasi';
    return {
      id: `khp${i + 1}`,
      kasaId: f.kasaId!,
      tarih: f.tarih,
      belgeNo: f.belgeNo,
      islemTuru: iade ? 'perakende-iade' : 'perakende-satis',
      aciklama: `${f.aciklama} · ${f.musteriAdi || 'Perakende müşteri'}`,
      giris: iade ? 0 : f.toplam.cariTutar,
      cikis: iade ? f.toplam.cariTutar : 0,
      cariId: f.cariId,
      islemId: f.islemId,
    };
  });

export const PERAKENDE_STOK_HAREKETLERI: StokHareket[] = perakendeler.flatMap((f) =>
  f.satirlar.flatMap((s, si) => {
    if (!s.stokId) return [];
    const net = faturaSatirHesapla(s).net;
    return [
      {
        id: `shp-${f.id}-${si + 1}`,
        stokId: s.stokId,
        tarih: f.tarih,
        belgeNo: f.belgeNo,
        hareketTuru: FATURA_STOK_HAREKET[f.tur],
        miktar: s.miktar,
        birimFiyat: Math.round(net / s.miktar),
        tutar: net,
        cariId: f.cariId,
        islemId: f.islemId,
        aciklama: f.aciklama,
      },
    ];
  }),
);

/** Açık hesap perakende faturaların cari satırları. */
export const PERAKENDE_CARI_HAREKETLERI: CariHareket[] = perakendeler
  .filter((f) => f.cariId && !f.kasaId)
  .map((f, i) => ({
    id: `hp${i + 1}`,
    cariId: f.cariId!,
    tarih: f.tarih,
    vadeTarihi: f.vadeTarihi,
    belgeNo: f.belgeNo,
    islemTuru: f.tur,
    aciklama: f.aciklama,
    borc: f.tur === 'perakende-satis-faturasi' ? f.toplam.cariTutar : 0,
    alacak: f.tur === 'perakende-satis-faturasi' ? 0 : f.toplam.cariTutar,
    islemId: f.islemId,
  }));
