import { describe, expect, it } from 'vitest';
import { zirveCariDogrula, zirveCariListesiOku, zirveEkstreOku, zirveKurus } from '@muhasebe/shared';

const satirlar = (metin: string) => metin.trim().split('\n').map((m) => ({ metin: m }));

// Zirve "Detaylı Cari Durum Raporu" PDF metninin yapısı (örnek isimler, uydurma tutarlar).
const EKSTRE = `
Firma : ÖRNEK TİCARET Sayfa No : 1 / 3
Rapor Tarihi : 03.12.2026 - 10:21
Cari Hesap Ekstresi
Cari Kodu : 0001 Cari Adı : ALİ VELİ
basla
Tarih Evrak No Evrak Türü Açıklama Dvz.Cinsi Dvz.Borç Dvz.Alacak Dvz.Bakiye B/A Borç Alacak Bakiye B/A Vade Tarihi Cari Şube
01.01.2026 Nakli Yekün
01.01.2026 0000000424 Açılış Fişi 2025 Yılından Devir TL B 1.000,00 1.000,00 A 20.12.2025
05.01.2026 0000000013 Satış Faturası 2 YEM -- FİŞ TL B 1.500,00 500,00 B 01.03.2026
Stok Kodu Stok Adı Miktar Birimi Dvz. Cinsi Birim Fiyat İndirim KDV Tutar
1003 SÜT 19 PLUS 1 TORBA TL 750,00 750,00
1001 BESİ YEMİ 1 TORBA TL 800,00 50,00 750,00

Firma : ÖRNEK TİCARET Sayfa No : 2 / 3
Rapor Tarihi : 03.12.2026 - 10:21
Cari Hesap Ekstresi
Cari Kodu : 0001 Cari Adı : ALİ VELİ
basla
Tarih Evrak No Evrak Türü Açıklama Dvz.Cinsi Dvz.Borç Dvz.Alacak Dvz.Bakiye B/A Borç Alacak Bakiye B/A Vade Tarihi Cari Şube
05.01.2026 0000000013 Satış Faturası 2 YEM -- FİŞ TL B 1.500,00 500,00 B 01.03.2026
Stok Kodu Stok Adı Miktar Birimi Dvz. Cinsi Birim Fiyat İndirim KDV Tutar
19.01.2026 0000000081 Tahsilat Fişi KART TL B 500,00 B 19.01.2026
24.10.2026 Gelen Havale ZİRAAT TL B 200,00 200,00 A 24.10.2026
Toplam Tutarlar : B 1.500,00 1.700,00 200,00 A
Cari Kodu : F.01 Cari Adı : YAKIT LTD
basla
Tarih Evrak No Evrak Türü Açıklama Dvz.Cinsi Dvz.Borç Dvz.Alacak Dvz.Bakiye B/A Borç Alacak Bakiye B/A Vade Tarihi Cari Şube
01.01.2026 Nakli Yekün
01.01.2026 0000000438 Açılış Fişi 2025 Yılından Devir TL 3.845,4 3.845,40 A 3.845,40 3.845,40 A 15.12.2025
03.01.2026 0000000006 Alış Faturası F NO: 398 TL 3.845,40 A 1.010,00 4.855,40 A 03.01.2026
Stok Kodu Stok Adı Miktar Birimi Dvz. Cinsi Birim Fiyat İndirim KDV Tutar
6002 ARPA 100 KG TL 10,00 10,00 1.000,00
16.03.2026 0000001695 Çek-Senet Çıkışı (Ca VERİLEN ÇEK TL 3.845,40 A 5.000,00 144,60 B 28.05.2026
Portföy No Vade Türü Para Br. Brd. Dvz.Cinsi Tutar (Dvz) Tutar (TL) Borçlu
198 28.05.2026 Çekimiz TL TL 5.000,00 ÖRNEK TİCARET
Toplam Tutarlar : B 5.000,00 4.855,40 144,60 B
`;

describe('Zirve detaylı cari durum raporu', () => {
  const r = zirveEkstreOku(satirlar(EKSTRE));

  it('carileri, açılış fişini ve yönleri bakiye değişiminden okur', () => {
    expect(r.firma).toBe('ÖRNEK TİCARET');
    expect(r.cariler.map((c) => c.kod)).toEqual(['0001', 'F.01']);
    const [a] = r.cariler;
    expect(a!.ad).toBe('ALİ VELİ');
    expect(a!.hareketler.map((h) => [h.evrakTuru, h.evrakNo, h.borc, h.alacak, h.bakiye])).toEqual([
      ['Açılış Fişi', '424', 0, 100000, -100000],
      ['Satış Faturası', '13', 150000, 0, 50000],
      ['Tahsilat Fişi', '81', 0, 50000, 0],
      ['Gelen Havale', '', 0, 20000, -20000],
    ]);
    expect(a!.hareketler[1]!.vadeTarihi).toBe('2026-03-01');
    expect(r.cariler.every(zirveCariDogrula)).toBe(true);
  });

  it('sayfa başında tekrar eden satırı birleştirir, fatura kalemlerini ve indirimi okur', () => {
    const f = r.cariler[0]!.hareketler[1]!;
    expect(f.kalemler).toEqual([
      { stokKodu: '1003', stokAdi: 'SÜT 19 PLUS', miktar: 1, birim: 'TORBA', birimFiyat: 75000, indirim: 0, kdv: 0, tutar: 75000 },
      { stokKodu: '1001', stokAdi: 'BESİ YEMİ', miktar: 1, birim: 'TORBA', birimFiyat: 80000, indirim: 5000, kdv: 0, tutar: 75000 },
    ]);
  });

  it('döviz sütunları dolu satırları, KDV ve çek satırlarını okur', () => {
    const b = r.cariler[1]!;
    expect(b.hareketler.map((h) => [h.evrakTuru, h.borc, h.alacak, h.bakiye])).toEqual([
      ['Açılış Fişi', 0, 384540, -384540],
      ['Alış Faturası', 0, 101000, -485540],
      ['Çek-Senet Çıkışı', 500000, 0, 14460],
    ]);
    expect(b.hareketler[1]!.kalemler[0]).toMatchObject({ miktar: 100, birimFiyat: 1000, kdv: 1000, tutar: 100000 });
    expect(b.hareketler[2]!.cekler).toEqual([{ portfoyNo: '198', vadeTarihi: '2026-05-28', tur: 'Çekimiz', tutar: 500000, borclu: 'ÖRNEK TİCARET' }]);
  });

  it('tutarları kuruşa kayan nokta kullanmadan çevirir', () => {
    expect(zirveKurus('1.003.025,65')).toBe(100302565);
    expect(zirveKurus('384.539,4')).toBe(38453940);
    expect(zirveKurus('0,07')).toBe(7);
  });
});

describe('Zirve cari hesap listesi', () => {
  it('sütunları başlık konumlarından bulur (boş hücreler kaymaz)', () => {
    const p = (x: number, s: string, w = s.length * 4) => ({ x, w, s });
    const satir = (...parcalar: ReturnType<typeof p>[]) => ({ metin: parcalar.map((x) => x.s).join(' '), parcalar });
    const liste = zirveCariListesiOku([
      satir(p(22, 'No', 10), p(64, 'Cari Kodu', 35), p(124, 'Cari Adı', 29), p(275, 'Vergi', 19), p(300, 'Dairesi', 25), p(350, 'Vergi No', 34), p(408, 'Özel Kod 1', 40), p(464, 'Özel Kod 2', 40), p(530, 'Telefon', 27)),
      satir(p(34, '1', 4), p(74, '0003', 15), p(124, 'AHMET YILMAZ', 50), p(345, '12345678901', 41), p(522, '346 235 08 66', 44)),
      satir(p(34, '2', 4), p(74, '0006', 15), p(124, 'MEHMET KAYA', 50), p(269, 'KANGAL', 30), p(345, '10987654321', 41)),
      satir(p(30, '3', 4), p(71, 'ZZ.819', 22), p(124, 'AYŞE DEMİR', 50), p(525, '5412707948', 38)),
    ]);
    expect(liste).toEqual([
      { kod: '0003', ad: 'AHMET YILMAZ', vergiNo: '12345678901', telefon: '346 235 08 66' },
      { kod: '0006', ad: 'MEHMET KAYA', vergiDairesi: 'KANGAL', vergiNo: '10987654321' },
      { kod: 'ZZ.819', ad: 'AYŞE DEMİR', telefon: '5412707948' },
    ]);
  });
});
