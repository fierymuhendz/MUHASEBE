/**
 * Bu tarayıcıdaki (bulut öncesi) verilerin buluta aktarımı.
 * Tarayıcıdaki veri SİLİNMEZ ve değiştirilmez; yalnızca kopyası buluta yazılır.
 * Belgelerin dosyaları da (IndexedDB) buluttaki belge deposuna yüklenir ve kayıtları `konum: 'bulut'` olur.
 */
import type { State } from './cariStore';
import type { Donemler } from './donemler';
import { bulutBelgeDeposu, tarayiciBelgeDeposu } from '@/lib/belgeDeposu';

/** Tarayıcı deposundaki belge kayıtlarını (silinenlerin içindekiler dahil) bulur. */
function belgeKayitlari(x: unknown, sonuc: Set<string>) {
  if (Array.isArray(x)) for (const y of x) belgeKayitlari(y, sonuc);
  else if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    if (o.konum === 'tarayici' && typeof o.id === 'string' && typeof o.mime === 'string') sonuc.add(o.id);
    for (const v of Object.values(o)) belgeKayitlari(v, sonuc);
  }
}

function konumDegistir<T>(x: T, yuklenen: Set<string>): T {
  if (Array.isArray(x)) return x.map((y) => konumDegistir(y, yuklenen)) as T;
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    const yeni: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) yeni[k] = konumDegistir(v, yuklenen);
    if (o.konum === 'tarayici' && typeof o.id === 'string' && yuklenen.has(o.id)) yeni.konum = 'bulut';
    return yeni as T;
  }
  return x;
}

/** Bir yılda gerçek kayıt var mı (varsayılan boş kasa dışında). */
export function veriDoluMu(d: Donemler | null): boolean {
  if (!d) return false;
  return Object.values(d.yillar).some((s) =>
    (Object.entries(s) as [keyof State, unknown][]).some(([k, v]) => Array.isArray(v) && v.length > (k === 'kasalar' ? 1 : 0)),
  );
}

export interface AktarmaSonucu {
  yillar: number;
  belge: number;
  eksikBelge: number;
}

/** Belgeleri yükler ve yılların buluta yazılacak hallerini döndürür. */
export async function aktarmaHazirla(d: Donemler, ilerleme: (mesaj: string) => void): Promise<{ yillar: Record<string, State>; sonuc: AktarmaSonucu }> {
  const ids = new Set<string>();
  belgeKayitlari(d, ids);
  const yuklenen = new Set<string>();
  let eksik = 0;
  let i = 0;
  for (const id of ids) {
    ilerleme(`Belgeler yükleniyor (${++i}/${ids.size})…`);
    const blob = await tarayiciBelgeDeposu.oku(id).catch(() => undefined);
    if (!blob) {
      eksik++;
      continue;
    }
    await bulutBelgeDeposu.kaydet(id, blob);
    yuklenen.add(id);
  }
  ilerleme('Veriler yazılıyor…');
  const yillar: Record<string, State> = {};
  for (const [y, s] of Object.entries(d.yillar)) yillar[y] = konumDegistir(s, yuklenen);
  return { yillar, sonuc: { yillar: Object.keys(yillar).length, belge: yuklenen.size, eksikBelge: eksik } };
}
