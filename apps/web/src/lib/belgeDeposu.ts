/**
 * Belge dosyalarının deposu.
 *
 * Depo verisi (`cariStore`) yalnızca belgenin bilgisini (`BelgeKaydi`) tutar; dosyanın kendisi buradadır.
 * - Şimdilik (sunucusuz demo ve yerel geliştirme): tarayıcının IndexedDB'si. localStorage birkaç MB ile sınırlı
 *   olduğundan dosyalar oraya yazılmaz. Veri tarayıcıda kalıcıdır, sayfa yenilense de yeni sürüm yayınlansa da
 *   SİLİNMEZ (bkz. `data/kalicilik.ts` kuralı). Bu veritabanını ve deposunu silmeyin/yeniden adlandırmayın.
 * - İleride sunucu: `sunucuBelgeDeposu` aynı arayüzü `/api/belgeler` uçlarıyla uygular (uç tanımları
 *   `packages/shared/src/belge.ts`). Geçiş için `belgeDeposu` seçimi değiştirilir; `BelgeKaydi.konum`
 *   dosyanın hangi depoda olduğunu söyler.
 *
 * Silinen işlemlerin belgeleri Son Silinenler'den geri yüklenebildiği için dosyalar silmede depodan kaldırılmaz.
 */
import type { BelgeKonumu } from '@muhasebe/shared';
import { tokenOku } from './oturum';
import { BULUT_MODU, bulutHatasi, supabase } from './supabase';
import { belgeYolu } from '@/data/firma';

export interface BelgeDosyaDeposu {
  konum: BelgeKonumu;
  kaydet(id: string, dosya: Blob): Promise<void>;
  oku(id: string): Promise<Blob | undefined>;
  /** Dosyayı kalıcı olarak kaldırır (yalnızca hiç bağlanmamış/yarım kalmış yüklemeler için). */
  kaldir(id: string): Promise<void>;
}

const DB_ADI = 'muhasebe.belgeler';
const DEPO = 'dosyalar';

let dbSoz: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbSoz ??= new Promise<IDBDatabase>((coz, reddet) => {
    if (typeof indexedDB === 'undefined') return reddet(new Error('Bu tarayıcı dosya saklamayı (IndexedDB) desteklemiyor.'));
    const istek = indexedDB.open(DB_ADI, 1);
    istek.onupgradeneeded = () => {
      if (!istek.result.objectStoreNames.contains(DEPO)) istek.result.createObjectStore(DEPO);
    };
    istek.onsuccess = () => coz(istek.result);
    istek.onerror = () => reddet(istek.error ?? new Error('Belge deposu açılamadı.'));
    istek.onblocked = () => reddet(new Error('Belge deposu başka bir sekmede kullanımda; sayfayı yenileyin.'));
  }).catch((e) => {
    dbSoz = null;
    throw e;
  });
  return dbSoz;
}

function islem<T>(kip: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((coz, reddet) => {
        const tx = d.transaction(DEPO, kip);
        const istek = fn(tx.objectStore(DEPO));
        tx.oncomplete = () => coz(istek.result);
        tx.onerror = () => reddet(tx.error ?? istek.error ?? new Error('Belge deposu hatası.'));
        tx.onabort = () => {
          const e = tx.error;
          reddet(e?.name === 'QuotaExceededError' ? new Error('Tarayıcıdaki depolama alanı dolu; belge kaydedilemedi.') : (e ?? new Error('Belge kaydedilemedi.')));
        };
      }),
  );
}

export const tarayiciBelgeDeposu: BelgeDosyaDeposu = {
  konum: 'tarayici',
  async kaydet(id, dosya) {
    // Safari bazı sürümlerde Blob'u IndexedDB'ye yazamıyor; ArrayBuffer + tür olarak saklanır.
    const veri = { tur: dosya.type, icerik: await dosya.arrayBuffer() };
    await islem('readwrite', (s) => s.put(veri, id));
    // Kalıcı depolama izni: tarayıcı yer açmak için bu siteyi temizlemesin.
    navigator.storage?.persist?.().catch(() => undefined);
  },
  async oku(id) {
    const v = await islem<{ tur: string; icerik: ArrayBuffer } | undefined>('readonly', (s) => s.get(id));
    return v ? new Blob([v.icerik], { type: v.tur }) : undefined;
  },
  async kaldir(id) {
    await islem('readwrite', (s) => s.delete(id));
  },
};

/** Sunucuya yükleme (API `belgeler` modülü yazıldığında kullanılacak). */
export const sunucuBelgeDeposu: BelgeDosyaDeposu = {
  konum: 'sunucu',
  async kaydet(id, dosya) {
    const form = new FormData();
    form.append('id', id);
    form.append('dosya', dosya);
    const r = await fetch('/api/belgeler', { method: 'POST', body: form, headers: yetki() });
    if (!r.ok) throw new Error(`Belge yüklenemedi (${r.status}).`);
  },
  async oku(id) {
    const r = await fetch(`/api/belgeler/${encodeURIComponent(id)}/dosya`, { headers: yetki() });
    if (r.status === 404) return undefined;
    if (!r.ok) throw new Error(`Belge alınamadı (${r.status}).`);
    return r.blob();
  },
  async kaldir(id) {
    await fetch(`/api/belgeler/${encodeURIComponent(id)}`, { method: 'DELETE', headers: yetki() });
  },
};

function yetki(): Record<string, string> {
  const t = tokenOku();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

/** Bulut modunda Supabase Storage `belgeler` deposu (özel; yalnızca onaylı üyeler okur/yazar). */
/** Bulutta dosyalar seçili firmanın klasöründedir (`data/firma.tsx` `belgeYolu`); RLS başka firmanın klasörünü açmaz. */
export const bulutBelgeDeposu: BelgeDosyaDeposu = {
  konum: 'bulut',
  async kaydet(id, dosya) {
    const { error } = await supabase().storage.from('belgeler').upload(belgeYolu(id), dosya, { contentType: dosya.type || undefined, upsert: true });
    if (error) throw bulutHatasi(error, 'Belge buluta yüklenemedi');
  },
  async oku(id) {
    const { data, error } = await supabase().storage.from('belgeler').download(belgeYolu(id));
    if (error) {
      if (/not found|404/i.test(error.message)) return undefined;
      throw bulutHatasi(error, 'Belge alınamadı');
    }
    return data ?? undefined;
  },
  async kaldir(id) {
    await supabase().storage.from('belgeler').remove([belgeYolu(id)]);
  },
};

/** Kullanılan depo: bulut modunda Supabase, değilse tarayıcı. */
export const belgeDeposu: BelgeDosyaDeposu = BULUT_MODU ? bulutBelgeDeposu : tarayiciBelgeDeposu;

/** Kaydın konumuna göre doğru depodan okur. */
export function belgeDosyasiOku(b: { id: string; konum: BelgeKonumu }) {
  const depo = b.konum === 'sunucu' ? sunucuBelgeDeposu : b.konum === 'bulut' ? bulutBelgeDeposu : tarayiciBelgeDeposu;
  return depo.oku(b.id);
}

/**
 * Büyük fotoğrafları kaydetmeden önce küçültür (en uzun kenar 2400 px, JPEG %85). Belge okunabilir kalır,
 * tarayıcı deposu dolmaz. PDF ve küçük resimler olduğu gibi döner.
 */
export async function resimKucult(dosya: File): Promise<Blob> {
  const ESIK = 1.5 * 1024 * 1024;
  const KENAR = 2400;
  if (!/^image\/(jpeg|png|webp)$/.test(dosya.type) || dosya.size <= ESIK || typeof createImageBitmap !== 'function') return dosya;
  try {
    const bmp = await createImageBitmap(dosya);
    const oran = Math.min(1, KENAR / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * oran);
    canvas.height = Math.round(bmp.height * oran);
    const ctx = canvas.getContext('2d');
    if (!ctx) return dosya;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((coz) => canvas.toBlob(coz, 'image/jpeg', 0.85));
    return blob && blob.size < dosya.size ? blob : dosya;
  } catch {
    return dosya;
  }
}
