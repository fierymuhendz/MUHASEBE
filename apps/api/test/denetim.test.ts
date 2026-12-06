import { describe, expect, it } from 'vitest';
import { eksiGunSonu, enDusukGunSonuBakiye, faturaTakipListesi, yuvarlamaSatiriMi, YUVARLAMA_FARKI_ACIKLAMA, type Fatura } from '@muhasebe/shared';

const h = (tarih: string, giris: number, cikis = 0) => ({ tarih, giris, cikis });

describe('kasa/banka: tarih sıralı eksi bakiye kontrolü', () => {
  it('gün sonu bakiyelerinin en düşüğünü bulur', () => {
    expect(enDusukGunSonuBakiye([h('2026-03-01', 1000), h('2026-01-15', 0, 400)])).toEqual({ tarih: '2026-01-15', bakiye: -400 });
    expect(enDusukGunSonuBakiye([])).toBeNull();
  });

  it('sonradan gelen parayla geçmiş tarihli ödeme yapılamaz', () => {
    const once = [h('2026-03-01', 1000)];
    // Toplam bakiye yeterli (1000) ama 15 Ocak'ta kasa boş.
    expect(eksiGunSonu(once, [...once, h('2026-01-15', 0, 1000)])).toEqual({ tarih: '2026-01-15', bakiye: -1000 });
    // Parayı aldıktan sonraki ödeme serbest.
    expect(eksiGunSonu(once, [...once, h('2026-03-05', 0, 1000)])).toBeNull();
  });

  it('aynı gün içindeki giriş ve çıkış gün sonuna göre değerlendirilir', () => {
    expect(eksiGunSonu([], [h('2026-02-01', 0, 500), h('2026-02-01', 500)])).toBeNull();
  });

  it('önceden eksi olan (aktarılmış) günler durumu kötüleştirmeyen işlemi engellemez', () => {
    const once = [h('2026-01-10', 0, 300), h('2026-02-01', 1000)];
    expect(eksiGunSonu(once, [...once, h('2026-02-05', 0, 200)])).toBeNull();
    expect(eksiGunSonu(once, [...once, h('2026-01-12', 0, 100)])).toEqual({ tarih: '2026-01-12', bakiye: -400 });
  });
});

describe('vade takibi: iade faturası tek faturaya düşer', () => {
  const f = (id: string, tur: Fatura['tur'], belgeNo: string, tarih: string, tutar: number, iadeFaturaNo?: string): Fatura =>
    ({ id, islemId: id, cariId: 'c', tur, belgeNo, tarih, iadeFaturaNo, odemeTipi: 'acik-hesap', satirlar: [], toplam: { cariTutar: tutar } }) as unknown as Fatura;

  it('aynı numaralı devreden ve bu yılın faturası varken iade yalnızca iadeden önceki en yeni faturadan düşer', () => {
    const devreden = f('eski', 'satis-faturasi', 'SF-2026-0001', '2025-11-10', 1000);
    const buYil = f('yeni', 'satis-faturasi', 'SF-2026-0001', '2026-01-05', 800);
    const iade = f('iade', 'satis-iade-faturasi', 'SI-2026-0001', '2026-01-20', 300, 'SF-2026-0001');
    const l = faturaTakipListesi([devreden, buYil, iade], [], '2026-02-01', true);
    expect(l.find((t) => t.fatura.id === 'yeni')?.kalan).toBe(500);
    expect(l.find((t) => t.fatura.id === 'eski')?.kalan).toBe(1000);
  });
});

describe('aktarılan fatura yuvarlama satırı', () => {
  it('yalnızca kendi açıklamasıyla ve tek adetken tanınır', () => {
    expect(yuvarlamaSatiriMi({ aciklama: YUVARLAMA_FARKI_ACIKLAMA, miktar: 1 })).toBe(true);
    expect(yuvarlamaSatiriMi({ aciklama: 'İndirim', miktar: 1 })).toBe(false);
  });
});
