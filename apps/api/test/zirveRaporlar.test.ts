import { describe, expect, it } from 'vitest';
import {
  zirveBankaOku,
  zirveCekListesiOku,
  zirveKasaKalemCoz,
  zirveKasaOku,
  zirveRaporTuru,
  zirveStokOku,
} from '@muhasebe/shared';

const satirlar = (metin: string) => metin.trim().split('\n').map((m) => ({ metin: m }));

// Zirve rapor PDF metinlerinin yapısı (örnek isimler, uydurma tutarlar).
const KASA = `
Firma : ÖRNEK TİCARET Sayfa No : 1 / 3
Rapor Tarihi : 05.12.2026 - 09:24
Kasa Defteri
Tarih : 01.01.2026 Kasa Kodu :01 Kasa Adı : MERKEZ KASA
Tahsilat Önceki Günden Devreden : Ödeme
2025 Yılından Devir () 1.000,00
Günlük Tahsilat Toplamı :
1.000,00
Günlük Ödeme Toplamı :
Sonraki Güne Devreden :
1.000,00

Firma : ÖRNEK TİCARET Sayfa No : 2 / 3
Rapor Tarihi : 05.12.2026 - 09:24
Kasa Defteri
Tarih : 02.01.2026 Kasa Kodu :01 Kasa Adı : MERKEZ KASA
Tahsilat Önceki Günden Devreden : 1.000,00 Ödeme
0000000001 Nolu Fatura Tahsilatı (PERAKENDE CARİ) 300,00 NAKİT ÖDENEN (ALİ VELİ) 200,00
NAKİT GELEN (AYŞE KAYA) 150,00

Firma : ÖRNEK TİCARET Sayfa No : 3 / 3
Rapor Tarihi : 05.12.2026 - 09:24
Kasa Defteri
Tarih : 02.01.2026 Kasa Kodu :01 Kasa Adı : MERKEZ KASA
Tahsilat Önceki Günden Devreden : 1.000,00 Ödeme
KİLO YEM 50,00
Günlük Tahsilat Toplamı :
500,00
Günlük Ödeme Toplamı :
Sonraki Güne Devreden :
1.300,00 200,00
`;

describe('Zirve kasa defteri', () => {
  it('raporu tanır', () => {
    expect(zirveRaporTuru(satirlar(KASA))).toBe('kasa');
  });

  it('sayfalara bölünen günü birleştirir ve tahsilat/ödeme sütunlarını ayırır', () => {
    const r = zirveKasaOku(satirlar(KASA));
    expect(r.kasalar).toHaveLength(1);
    const k = r.kasalar[0]!;
    expect(k.kod).toBe('01');
    expect(k.gunler.map((g) => [g.tarih, g.tahsilat, g.odeme, g.sonraki])).toEqual([
      ['2026-01-01', 100000, 0, 100000],
      ['2026-01-02', 50000, 20000, 130000],
    ]);
    const ikinci = k.kalemler.filter((x) => x.tarih === '2026-01-02');
    const giris = ikinci.filter((x) => x.yon === 'giris').reduce((t, x) => t + x.tutar, 0);
    const cikis = ikinci.filter((x) => x.yon === 'cikis').reduce((t, x) => t + x.tutar, 0);
    expect([giris, cikis]).toEqual([50000, 20000]);
  });

  it('kalem metninden perakende fatura no ve cari adını çıkarır', () => {
    expect(zirveKasaKalemCoz('0000000001 Nolu Fatura Tahsilatı (PERAKENDE CARİ)').perakendeEvrakNo).toBe('1');
    expect(zirveKasaKalemCoz('NAKİT ÖDENEN (ALİ VELİ)').ad).toBe('ALİ VELİ');
    expect(zirveKasaKalemCoz('2025 Yılından Devir ()').devir).toBe(true);
  });
});

const BANKA = `
Banka Hesap Ekstresi
Firma: ÖRNEK TİCARET Rapor Tarihi: 05.12.2026
Sayfa No: 09:25:29 1/1
Banka Kodu: 001 Banka Adı : ÖRNEK BANK Şube : MERKEZ
Hesap No: 1234-5678 Para Birimi : TL
Tarih Evrak No Fiş Türü Açıklama Borç Alacak Bakiye
01.01.2026 0000000017 Açılış Fişi --2025 Yılından Devir 1.000,00 1.000,00
02.01.2026 0000000001 Gelen Havale ALİ VELİ--ZİRAAT HAVALE200.000,00 201.000,00
02.01.2026 0000000002 Gönderilen Havale AYŞE KAYA-- 201.000,00
`;

describe('Zirve banka ekstresi', () => {
  it('metne yapışık tutarı ve yazılmayan sıfır bakiyeyi okur', () => {
    expect(zirveRaporTuru(satirlar(BANKA))).toBe('banka');
    const r = zirveBankaOku(satirlar(BANKA));
    expect(r.hesaplar).toHaveLength(1);
    const h = r.hesaplar[0]!;
    expect(h.kod).toBe('001');
    expect(h.hareketler.map((x) => [x.fisTuru, x.ad, x.giris, x.cikis, x.bakiye])).toEqual([
      ['Açılış Fişi', '', 100000, 0, 100000],
      ['Gelen Havale', 'ALİ VELİ', 20000000, 0, 20100000],
      ['Gönderilen Havale', 'AYŞE KAYA', 0, 20100000, 0],
    ]);
  });
});

const STOK = `
Stok Ekstresi
Firma: ÖRNEK TİCARET Rapor Tarihi: 05.12.2026 09:19:15
Sayfa No: 1/1
Stok Kodu : 1001 Stok Adı : BESİ YEMİ
Tarih Evrak No Fiş Türü Giriş Mik. Çıkış Mik. Bakiye Mik. Dvz. Br. Fiyat Net Br. Fiyat Iskonto Tutarı Giriş Tutarı Çıkış Tutarı Cari Adı/Açıklaması
01.01.2026 Nakli Yekün TL 0
01.01.2026 0000000001 Açılış Fişi 100,00 100,00 TL 600 600 60.000,00
02.01.2026 0000000010 Alış Faturası 300,00 400,00 TL 650 631 5.851,8 189.208,20 ÖRNEK YEM
03.01.2026 0000000003 Satış Faturası 4,00 396,00 TL 670 670 2.680,00 ALİ VELİ
Toplam Tutar : 400,00 4,00 396,00 249.208,20 2.680,00
`;

describe('Zirve stok ekstresi', () => {
  it('iskontolu satırda tutarı ve cari adını ayırır', () => {
    expect(zirveRaporTuru(satirlar(STOK))).toBe('stok');
    const r = zirveStokOku(satirlar(STOK));
    const k = r.kartlar[0]!;
    expect(k.kod).toBe('1001');
    expect(k.hareketler.map((h) => [h.fisTuru, h.yon, h.miktar, h.tutar, h.cariAdi])).toEqual([
      ['Açılış Fişi', 'giris', 100, 6000000, ''],
      ['Alış Faturası', 'giris', 300, 18920820, 'ÖRNEK YEM'],
      ['Satış Faturası', 'cikis', 4, 268000, 'ALİ VELİ'],
    ]);
  });
});

const CEK = `
Çek ve Senet Listesi
Firma : ÖRNEK TİCARET Sayfa No : 1 - 1
basla
Sıra Portföy No Vade Türü Çek/Senet No Durumu Para Br. Dvz.Cinsi Tutar (Dvz) Tutar (TL) Cari Adı Banka Adı Borçlu Adı Kefil
1 559 28.05.2026 Çekimiz 26786 Ödendi TL TL 2.000.000,00 YAKIT LTD ZİRAATBANK ŞTİ MERKEZ ÖRNEK TİCARET
`;

describe('Zirve çek listesi', () => {
  it('çek satırını okur', () => {
    expect(zirveRaporTuru(satirlar(CEK))).toBe('cek-listesi');
    const r = zirveCekListesiOku(satirlar(CEK));
    expect(r.cekler).toHaveLength(1);
    const c = r.cekler[0]!;
    expect([c.portfoyNo, c.vadeTarihi, c.cekNo, c.tutar]).toEqual(['559', '2026-05-28', '26786', 200000000]);
    expect(c.cariAdi).toBe('YAKIT LTD');
  });
});

describe('Zirve kasa defteri (PDF satırları)', () => {
  // pdf.js satırları: parçalar x konumuyla; sol sütun 0-300, sağ sütun 300-600. Toplam etiketleri tutarla aynı satırda.
  const p = (...l: [number, string][]) => ({ metin: l.map(([, s]) => s).join(' '), parcalar: l.map(([x, s]) => ({ x, w: 40, s })) });
  const PDF = [
    p([0, 'Firma : ÖRNEK'], [500, 'Sayfa No : 1 / 1']),
    p([0, 'Kasa Defteri']),
    p([0, 'Tarih : 02.01.2026 Kasa Kodu :01 Kasa Adı : MERKEZ KASA']),
    p([0, 'Tahsilat'], [200, 'Önceki Günden Devreden :'], [260, '1.000,00'], [560, 'Ödeme']),
    p([0, 'NAKİT GELEN (AYŞE KAYA)'], [250, '150,00'], [310, 'NAKİT ÖDENEN (ALİ VELİ)'], [550, '200,00']),
    p([310, 'POS'], [550, '50,00']),
    p([0, '0000000001 Nolu Fatura Tahsilatı (PERAKENDE CARİ)'], [250, '300,00']),
    p([0, 'Günlük Tahsilat Toplamı :'], [250, '450,00'], [310, 'Günlük Ödeme Toplamı :'], [550, '250,00']),
    p([0, 'Sonraki Güne Devreden :'], [250, '1.200,00']),
  ];

  it('sütunları parça konumundan ayırır, aynı satırdaki toplamları okur', () => {
    const r = zirveKasaOku(PDF);
    const k = r.kasalar[0]!;
    expect(r.uyarilar).toEqual([]);
    expect(k.gunler).toEqual([{ tarih: '2026-01-02', devreden: 100000, tahsilat: 45000, odeme: 25000, sonraki: 120000 }]);
    expect(k.kalemler.map((x) => [x.yon, x.metin, x.tutar])).toEqual([
      ['giris', 'NAKİT GELEN (AYŞE KAYA)', 15000],
      ['giris', '0000000001 Nolu Fatura Tahsilatı (PERAKENDE CARİ)', 30000],
      ['cikis', 'NAKİT ÖDENEN (ALİ VELİ)', 20000],
      ['cikis', 'POS', 5000],
    ]);
  });
});
