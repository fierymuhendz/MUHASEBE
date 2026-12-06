import { describe, expect, it } from 'vitest';
// Web uygulamasının bulut kayıt satırı çevirisi (saf fonksiyonlar; yalnızca tip içe aktarır).
import { bosDepo, durumdanSatirlar, esit, farkHesapla, satirlariUygula, siraHesapla, degisikliktenSatir } from '../../web/src/data/satirlar';

type Depo = ReturnType<typeof bosDepo>;
const depo = (p: Partial<Record<keyof Depo, unknown[]>>): Depo => ({ ...bosDepo(), ...p }) as Depo;
const kasa = (id: string, giris: number) => ({ id, kasaId: 'k1', tarih: '2026-01-02', giris, cikis: 0, islemId: `i-${id}` });

/** Depoyu satırlara çevirip geri kurar (sunucuya yazıp okumanın benzeri). */
function gidipGel(d: Depo) {
  const { degisiklikler } = durumdanSatirlar(d);
  return satirlariUygula(undefined, undefined, degisiklikler.map(degisikliktenSatir));
}

describe('bulut kayıt satırları', () => {
  it('depo satırlara çevrilip aynı sırayla geri kurulur', () => {
    const d = depo({
      kasaHareketleri: [kasa('b', 1), kasa('a', 2), kasa('c', 3)],
      devirler: [{ kaynakYil: 2025, zaman: 'z', kullanici: 'u', secim: {}, cekIdleri: [] }],
      cariTurleri: [{ kod: 'musteri', ad: 'Müşteri', onek: 'M' }],
    });
    const { veri } = gidipGel(d);
    expect(esit(veri, d)).toBe(true);
    const { sayilar } = durumdanSatirlar(d);
    expect(sayilar).toEqual({ kasa_hareketleri: 3, devirler: 1, cari_turleri: 1 });
  });

  it('yalnızca değişen, eklenen ve silinen kayıtlar gönderilir', () => {
    const once = depo({ kasaHareketleri: [kasa('a', 1), kasa('b', 2), kasa('c', 3)] });
    const { veri: taban, siralar } = gidipGel(once);
    const sonra = { ...taban, kasaHareketleri: [taban.kasaHareketleri[0], { ...kasa('b', 20) }, kasa('d', 4)] } as Depo;
    const { degisiklikler } = farkHesapla(taban, siralar, sonra);
    expect(degisiklikler.map((x) => [x.id, x.v === null ? 'sil' : 'yaz'])).toEqual([
      ['b', 'yaz'],
      ['d', 'yaz'],
      ['c', 'sil'],
    ]);
  });

  it('içeriği aynı yeni nesne (alan sırası farklı, undefined alanlı) değişiklik sayılmaz', () => {
    const { veri: taban, siralar } = gidipGel(depo({ kasaHareketleri: [kasa('a', 1)] }));
    const k = kasa('a', 1);
    const tersSira = Object.fromEntries(Object.entries(k).reverse());
    const sonra = { ...taban, kasaHareketleri: [{ ...tersSira, cariId: undefined }] } as Depo;
    expect(farkHesapla(taban, siralar, sonra).degisiklikler).toEqual([]);
  });

  it('başa eklenen kayıt (son silinenler) yalnızca kendisi yazılarak başa yerleşir', () => {
    const { veri: taban, siralar } = gidipGel(depo({ silinenler: [{ id: 's2' }, { id: 's1' }] }));
    const sonra = { ...taban, silinenler: [{ id: 's3' }, ...taban.silinenler] } as Depo;
    const fark = farkHesapla(taban, siralar, sonra);
    expect(fark.degisiklikler.map((x) => x.id)).toEqual(['s3']);
    const { veri } = satirlariUygula(taban, siralar, fark.degisiklikler.map(degisikliktenSatir));
    expect((veri.silinenler as { id: string }[]).map((x) => x.id)).toEqual(['s3', 's2', 's1']);
  });

  it('araya eklenen kayıt komşularının arasına girer; aralık tükenince yeniden numaralanır', () => {
    const s = siraHesapla(['a', 'x', 'b'], new Map([['a', 1], ['b', 2]]));
    expect(s.get('x')).toBe(1.5);
    let sira = new Map([['a', 1], ['b', 2]]);
    let kimlikler = ['a', 'b'];
    for (let i = 0; i < 80; i++) {
      kimlikler = [kimlikler[0]!, `y${i}`, ...kimlikler.slice(1)];
      sira = siraHesapla(kimlikler, sira);
    }
    const degerler = kimlikler.map((k) => sira.get(k)!);
    expect(degerler.every((v, i) => i === 0 || v > degerler[i - 1]!)).toBe(true);
  });

  it('sunucudan gelen silme ve güncelleme depoya işlenir, değişmeyen diziler aynı kalır', () => {
    const { veri: taban, siralar } = gidipGel(depo({ kasaHareketleri: [kasa('a', 1), kasa('b', 2)], cariler: [{ id: 'c1' }] }));
    const { veri } = satirlariUygula(taban, siralar, [
      { t: 'kasa_hareketleri', id: 'a', veri: null, sira: 0, silindi: true },
      { t: 'kasa_hareketleri', id: 'b', veri: kasa('b', 5), sira: 2, silindi: false },
    ]);
    expect(veri.kasaHareketleri).toEqual([kasa('b', 5)]);
    expect(veri.cariler).toBe(taban.cariler);
  });

  it('kimliği olmayan eski kayıt taşımada kimlik alır, kaybolmaz', () => {
    const { degisiklikler } = durumdanSatirlar(depo({ cariler: [{ ad: 'a' }, { ad: 'b' }] }));
    expect(degisiklikler.map((x) => x.id)).toEqual(['cari_kartlari-tasima-1', 'cari_kartlari-tasima-2']);
  });

  it('aynı kimlik iki kez varsa tek satır olur (sonraki geçerli)', () => {
    const d = depo({ cariler: [{ id: 'c1', ad: 'eski' }, { id: 'c1', ad: 'yeni' }] });
    const { degisiklikler } = durumdanSatirlar(d);
    expect(degisiklikler).toHaveLength(1);
    expect((degisiklikler[0]!.v as { ad: string }).ad).toBe('yeni');
  });
});
