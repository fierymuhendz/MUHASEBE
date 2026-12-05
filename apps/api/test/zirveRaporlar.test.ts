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

describe('Zirve carilere göre çek/senet kayıtları', () => {
  // Örnek isimler, uydurma tutarlar; satır yapısı Zirve PDF'indeki gibi (giriş tarihi üstte, bordro no altta).
  const RAPOR = `
-- Carilere Göre Çek/Senet Kayıtları -- -- Carilere Göre Satışlar --
05.12.2026 - 12:39:12
Alınan Çek/Senetler
0046 - ÖRNEK MÜŞTERİ
Vade Tür Portföy No Giriş Tarihi / Bordro No Banka - Sube - Hesap No Döviz Cinsi Tutar (TL) Tutar (Dvz) Durum
03.11.2026 / Tahsil
1 - 30.10.2026 Çekimiz 577 - - TL 248.000,00 --
0000001752 Edildi
21.10.2025 /
2 - 10.06.2026 Çekimiz 547 - - TL 1.964.000,00 -- İade Edilen
0000001653
23.11.2026 /
3 - 28.12.2026 Çekimiz 579 - - TL 710.000,00 -- Portföyde
0000001757
Toplamlar: 2.922.000,00
F.004 - ÖRNEK TARIM
Vade Tür Portföy No Giriş Tarihi / Bordro No Banka - Sube - Hesap No Döviz Cinsi Tutar (TL) Tutar (Dvz) Durum
1/5
-- Carilere Göre Çek/Senet Kayıtları -- -- Carilere Göre Satışlar --
05.12.2026 - 12:39:12
Vade Tür Portföy No Giriş Tarihi / Bordro No Banka - Sube - Hesap No Döviz Cinsi Tutar (TL) Tutar (Dvz) Durum
13.10.2025 / Tahsil
1 - 15.01.2026 Çekimiz 545 - - TL 285.000,00 --
0000001650 Edildi
Toplamlar: 285.000,00
Verilen Çek/Senetler
F.034 - ÖRNEK YAĞ LTD
Vade Tür Portföy No Giriş Tarihi / Bordro No Banka - Sube - Hesap No Döviz Cinsi Tutar (TL) Tutar (Dvz) Durum
04.11.2026 / ZİRAATBANK ŞTİ - GİRİŞİMCİ -
1 - 05.12.2026 Çekimiz 564 TL 1.000.000,00 -- Çekimiz
0000001755 44431879-5004
01.04.2026 /
2 - 16.06.2026 Çekimiz 556 GARANTİ BANKASI - SİVAS - TL 663.000,00 -- Ödendi
0000001701
Toplamlar: 1.663.000,00
`;
  it('raporu çek raporu olarak tanır', () => {
    expect(zirveRaporTuru(satirlar(RAPOR))).toBe('cek-listesi');
  });
  it('alınan/verilen çekleri cari kodu, giriş tarihi ve bölünmüş durumla okur', () => {
    const r = zirveCekListesiOku(satirlar(RAPOR));
    expect(r.uyarilar).toEqual([]);
    expect(r.toplam).toBe(487000000);
    const ozet = r.cekler.map((c) => [c.kendi, c.cariKodu, c.portfoyNo, c.vadeTarihi, c.tutar, c.durum, c.girisTarihi]);
    expect(ozet).toEqual([
      [false, '0046', '577', '2026-10-30', 24800000, 'Tahsil Edildi', '2026-11-03'],
      [false, '0046', '547', '2026-06-10', 196400000, 'İade Edilen', '2025-10-21'],
      [false, '0046', '579', '2026-12-28', 71000000, 'Portföyde', '2026-11-23'],
      // Sayfa sonunda cari başlığı tekrarlanmasa da cari sürer.
      [false, 'F.004', '545', '2026-01-15', 28500000, 'Tahsil Edildi', '2025-10-13'],
      [true, 'F.034', '564', '2026-12-05', 100000000, 'Çekimiz', '2026-11-04'],
      [true, 'F.034', '556', '2026-06-16', 66300000, 'Ödendi', '2026-04-01'],
    ]);
    expect(r.cekler[4]!.banka).toBe('ZİRAATBANK ŞTİ GİRİŞİMCİ 44431879-5004');
    expect(r.cekler[5]!.banka).toBe('GARANTİ BANKASI SİVAS');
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
