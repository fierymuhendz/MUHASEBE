import { beforeEach, describe, expect, it, vi } from 'vitest';
// Web uygulamasının bulut senkronu: açılışta yalnızca seçili yılın satırları okunur, diğer yıllar istenince
// (seçilince, devirde, bekleyen değişiklik varsa) yüklenir. Supabase ve tarayıcı depoları sahte.
const okumalar: number[] = [];
const yazislar: number[] = [];
const sunucu: Record<number, { revizyon: number; satirlar: unknown[] }> = {
  2024: { revizyon: 3, satirlar: [['kasa_hareketleri', 'a', { id: 'a', kasaId: 'k', tarih: '2024-01-02', giris: 5, cikis: 0, islemId: 'x' }, 1, false]] },
  2025: { revizyon: 7, satirlar: [['kasa_hareketleri', 'b', { id: 'b', kasaId: 'k', tarih: '2025-01-02', giris: 9, cikis: 0, islemId: 'y' }, 1, false]] },
  2026: { revizyon: 2, satirlar: [] },
};
function sorgu(tablo: string) {
  const q: any = {
    filtre: {} as Record<string, unknown>,
    select() { return q; },
    eq(k: string, v: unknown) { q.filtre[k] = v; return q; },
    maybeSingle() {
      if (tablo === 'firma_tasima') return Promise.resolve({ data: { durum: 'tamam', bitis: 'b' }, error: null });
      const y = q.filtre.yil as number; const s = sunucu[y];
      return Promise.resolve({ data: s ? { yil: y, revizyon: s.revizyon, surum: 6 } : null, error: null });
    },
    then(coz: any) {
      return Promise.resolve({ data: Object.entries(sunucu).map(([y, s]) => ({ yil: Number(y), revizyon: s.revizyon, surum: 6 })), error: null }).then(coz);
    },
  };
  return q;
}
vi.mock('@/lib/supabase', () => ({
  bulutHatasi: (e: any) => new Error(e.message),
  supabase: () => ({
    from: sorgu,
    rpc: (ad: string, p: any) => {
      if (ad === 'donem_oku') { okumalar.push(p.y); const s = sunucu[p.y]!; return Promise.resolve({ data: { revizyon: s.revizyon, surum: 6, satirlar: s.satirlar, devam: null }, error: null }); }
      if (ad === 'donem_yaz') {
        const r: any = Promise.resolve().then(() => { yazislar.push(p.y); const s = (sunucu[p.y] ??= { revizyon: 0, satirlar: [] }); s.revizyon++; return { data: s.revizyon, error: null }; });
        r.abortSignal = () => r; return r;
      }
      throw new Error(ad);
    },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel: () => undefined,
  }),
}));
vi.mock('@/lib/bulutOnbellek', () => ({ onbellekOku: async () => null, onbellekYaz: async () => undefined, onbellekTemizle: () => undefined }));
vi.mock('@/lib/sikistirma', () => ({ ac: async (v: unknown) => v }));
const depo = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => depo.get(k) ?? null, setItem: (k: string, v: string) => depo.set(k, v), removeItem: (k: string) => depo.delete(k), key: (i: number) => [...depo.keys()][i] ?? null, get length() { return depo.size; } };
(globalThis as any).document = { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' };
(globalThis as any).window = { addEventListener() {}, removeEventListener() {} };

const { BulutSenkron } = await import('@/data/bulutSenkron');
const { bosDepo } = await import('@/data/satirlar');
const BOS = bosDepo() as any;
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('bulut senkronu: yıl yıl yükleme', () => {
  beforeEach(() => { okumalar.length = 0; yazislar.length = 0; depo.clear(); });
  it('açılışta yalnızca istenen yıl okunur, diğerleri seçilince', async () => {
    let son: any;
    const s = new BulutSenkron('merkez' as any, BOS, (v) => ({ ...BOS, ...(v as object) }), (d, durum) => (son = { d, durum }), (a: any) => (st: any) => ({ ...(st ?? BOS), not: a }), 'u1');
    const p = s.yilIste(2025);
    await s.baslat();
    await p;
    expect(okumalar).toEqual([2025]);
    expect(son.durum.yillar).toEqual([2024, 2025, 2026]);
    expect(son.durum.yuklenen).toEqual([2025]);
    expect(Object.keys(son.d.yillar)).toEqual(['2025']);
    expect(s.yilYuklu(2024)).toBe(false);
    expect(s.yilYuklu(2027)).toBe(true);
    // Yüklenmemiş yıla hesaplanmış işlem yazılamaz; aksiyon sıraya alınır ve yıl yüklenince uygulanır.
    expect(() => s.uygula(2024, () => BOS)).toThrow(/yüklenmedi/);
    s.uygula(2024, (st: any) => ({ ...(st ?? BOS), not: 'z', kasaHareketleri: [...(st ?? BOS).kasaHareketleri, { id: 'n', kasaId: 'k', tarih: '2024-02-02', giris: 1, cikis: 0, islemId: 'n' }] }), { type: 'z' });
    expect(yazislar).toEqual([]);
    await bekle(1500);
    expect(okumalar).toEqual([2025, 2024]);
    expect(son.d.yillar['2024'].kasaHareketleri).toHaveLength(2);
    expect(son.d.yillar['2024'].not).toBe('z');
    expect(yazislar).toContain(2024);
    await s.yilIste(2026);
    expect(okumalar).toEqual([2025, 2024, 2026]);
    s.durdur();
  });
  it('bekleyen değişikliği olan yıl açılışta yüklenir', async () => {
    depo.set('muhasebe.bulut.bekleyen.firma-merkez.k-u1', JSON.stringify({ 2024: { taban: 3, duzen: 'satir', aksiyonlar: [{ type: 'q' }] } }));
    let son: any;
    const s = new BulutSenkron('merkez' as any, BOS, (v) => ({ ...BOS, ...(v as object) }), (d, durum) => (son = { d, durum }), (a: any) => (st: any) => ({ ...(st ?? BOS), not: a.type }), 'u1');
    await s.baslat();
    expect(okumalar).toEqual([2024]);
    expect(son.d.yillar['2024'].not).toBe('q');
    s.durdur();
  });
});
