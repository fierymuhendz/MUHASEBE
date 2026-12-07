import { describe, expect, it } from 'vitest';
import { stokYuruyen, type StokHareket, type StokHareketTuru } from '@muhasebe/shared';

let n = 0;
const h = (tarih: string, hareketTuru: StokHareketTuru, miktar: number, birimFiyat: number): StokHareket => ({
  id: `t${n++}`,
  stokId: 's',
  tarih,
  belgeNo: `B${n}`,
  hareketTuru,
  miktar,
  birimFiyat,
  tutar: Math.round(miktar * birimFiyat),
  islemId: `i${n}`,
  aciklama: '',
});

describe('stokYuruyen (hareketli ağırlıklı ortalama)', () => {
  it('kalan miktar, ortalama maliyet, stok değeri ve brüt kârı hesaplar', () => {
    const { satirlar, ozet } = stokYuruyen([
      h('2026-01-01', 'devir', 100, 1000),
      h('2026-02-01', 'alis', 100, 2000),
      h('2026-03-01', 'satis', 50, 3000),
      h('2026-03-05', 'satis-iade', 10, 3000),
      h('2026-03-10', 'fire', 10, 0),
    ]);
    // Ortalama maliyet 15,00 TL: 200 adet = 3.000 TL
    expect(satirlar[1]!.ortalamaMaliyet).toBe(1500);
    expect(ozet.girisMiktar).toBe(210);
    expect(ozet.cikisMiktar).toBe(60);
    expect(ozet.kalan).toBe(150);
    expect(ozet.deger).toBe(150 * 1500);
    expect(ozet.satisTutari).toBe(150_000);
    expect(ozet.satisIadeTutari).toBe(30_000);
    // Net satılan 40 adet × 15 TL maliyet
    expect(ozet.satilanMaliyet).toBe(60_000);
    expect(ozet.brutKar).toBe(150_000 - 30_000 - 60_000);
  });

  it('aynı gün girişleri çıkışlardan önce işler ve stok sıfırlanınca değer sıfırlanır', () => {
    const { satirlar, ozet } = stokYuruyen([h('2026-01-01', 'satis', 3, 1000), h('2026-01-01', 'alis', 3, 333)]);
    expect(satirlar[0]!.hareketTuru).toBe('alis');
    expect(ozet.kalan).toBe(0);
    expect(ozet.deger).toBe(0);
    expect(ozet.satilanMaliyet).toBe(999);
  });

  it('ondalıklı miktarlarda kayan nokta artığı bırakmaz', () => {
    const { ozet } = stokYuruyen([h('2026-01-01', 'alis', 0.1, 1000), h('2026-01-02', 'alis', 0.2, 1000), h('2026-01-03', 'satis', 0.3, 2000)]);
    expect(ozet.kalan).toBe(0);
  });

  it('eksiye düşen stok ortalama maliyetle eksi değer alır', () => {
    const { satirlar, ozet } = stokYuruyen([h('2026-01-01', 'alis', 10, 1000), h('2026-01-02', 'satis', 15, 2000)]);
    expect(ozet.kalan).toBe(-5);
    expect(ozet.deger).toBe(-5000);
    expect(ozet.ortalamaMaliyet).toBe(1000);
    expect(satirlar[1]!.deger).toBe(-5000);
    // 15 adet × 10 TL maliyetle satıldı.
    expect(ozet.satilanMaliyet).toBe(15_000);
  });

  it('eksideyken gelen alış eksi miktarı alış fiyatıyla kapatır, fark maliyete eklenir', () => {
    const { ozet } = stokYuruyen([
      h('2026-01-01', 'alis', 10, 1000),
      h('2026-01-02', 'satis', 15, 2000),
      h('2026-01-03', 'alis', 10, 1200),
    ]);
    expect(ozet.kalan).toBe(5);
    expect(ozet.deger).toBe(5 * 1200);
    expect(ozet.ortalamaMaliyet).toBe(1200);
    // 10 × 10 TL + 5 × 12 TL
    expect(ozet.satilanMaliyet).toBe(16_000);
  });

  it('hiç giriş yoksa eksi stok yedek maliyetle değerlenir', () => {
    expect(stokYuruyen([h('2026-01-01', 'satis', 4, 2000)], 750).ozet.deger).toBe(-3000);
    expect(stokYuruyen([h('2026-01-01', 'satis', 4, 2000)]).ozet.deger).toBe(0);
    // Sonradan gelen alışın fiyatı yedekten önce gelir.
    expect(stokYuruyen([h('2026-01-01', 'satis', 4, 2000), h('2026-01-05', 'alis', 1, 900)], 750).satirlar[0]!.deger).toBe(-3600);
  });
});
