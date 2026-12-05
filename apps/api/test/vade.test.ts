import { describe, expect, it } from 'vitest';
import { bakiyesiSifirCariler, faturaTakipListesi, type Fatura, type FaturaOdemeIsareti } from '@muhasebe/shared';

const fatura = (id: string, cariId: string, tutar: number, tur: Fatura['tur'] = 'satis-faturasi'): Fatura =>
  ({ id, islemId: id, cariId, tur, belgeNo: id, tarih: '2026-01-10', odemeTipi: 'acik-hesap', satirlar: [], toplam: { cariTutar: tutar } }) as unknown as Fatura;

describe('vade takibi: bakiyesi sıfır cari', () => {
  it('bakiyesi sıfır olan carileri bulur (hareketsiz cari kapalı sayılmaz)', () => {
    const s = bakiyesiSifirCariler([
      { cariId: 'a', borc: 1000, alacak: 0 },
      { cariId: 'a', borc: 0, alacak: 1000 },
      { cariId: 'b', borc: 500, alacak: 200 },
    ]);
    expect([...s]).toEqual(['a']);
  });

  it('kapalı carinin açık faturaları otomatik kapanır, diğerleri listede kalır', () => {
    const f = [fatura('f1', 'a', 1000), fatura('f2', 'a', 400), fatura('f3', 'b', 700)];
    const isaret: FaturaOdemeIsareti = { id: 'i', faturaId: 'f2', tarih: '2026-01-20', tutar: 100, kullanici: 'x', zaman: '2026-01-20T00:00:00Z' };
    const kapali = new Set(['a']);
    expect(faturaTakipListesi(f, [isaret], '2026-02-01', false, kapali).map((t) => t.fatura.id)).toEqual(['f3']);
    const hepsi = faturaTakipListesi(f, [isaret], '2026-02-01', true, kapali);
    const f2 = hepsi.find((t) => t.fatura.id === 'f2')!;
    expect(f2).toMatchObject({ kalan: 0, cariKapali: true, kapanan: 300, odenen: 100 });
    expect(hepsi.find((t) => t.fatura.id === 'f3')).toMatchObject({ kalan: 700, cariKapali: false, kapanan: 0 });
    // Set verilmezse eski davranış
    expect(faturaTakipListesi(f, [isaret], '2026-02-01').length).toBe(3);
  });
});
