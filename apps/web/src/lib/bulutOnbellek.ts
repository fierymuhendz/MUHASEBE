/**
 * Bulut verisinin bu tarayıcıdaki önbelleği (IndexedDB `muhasebe.bulut.onbellek`). Her yılın son bilinen hali
 * revizyonuyla saklanır; sayfa açılınca önce buradan kurulur, sunucudan yalnızca o revizyondan sonra değişen
 * satırlar istenir. Önbellek yalnızca hızlandırır: kaynak her zaman sunucudur, yazışlar yine sunucu
 * kurallarından geçer. Anahtar firma + kullanıcı + taşıma zamanı + yıl; çıkışta tamamen silinir
 * (ortak bilgisayarda veri kalmasın). Hata olursa sessizce yok sayılır (önbellek yokmuş gibi davranılır).
 */
import type { State } from '@/data/cariStore';
import type { Siralar } from '@/data/satirlar';

const VERITABANI = 'muhasebe.bulut.onbellek';
const DEPO = 'yillar';

export interface OnbellekKaydi {
  revizyon: number;
  veri: State;
  siralar: Siralar;
}

function ac(): Promise<IDBDatabase> {
  return new Promise((coz, reddet) => {
    const istek = indexedDB.open(VERITABANI, 1);
    istek.onupgradeneeded = () => {
      if (!istek.result.objectStoreNames.contains(DEPO)) istek.result.createObjectStore(DEPO);
    };
    istek.onsuccess = () => coz(istek.result);
    istek.onerror = () => reddet(istek.error);
  });
}

export async function onbellekOku(anahtar: string): Promise<OnbellekKaydi | undefined> {
  try {
    const db = await ac();
    try {
      return await new Promise<OnbellekKaydi | undefined>((coz, reddet) => {
        const istek = db.transaction(DEPO, 'readonly').objectStore(DEPO).get(anahtar);
        istek.onsuccess = () => coz(istek.result as OnbellekKaydi | undefined);
        istek.onerror = () => reddet(istek.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return undefined;
  }
}

export async function onbellekYaz(anahtar: string, kayit: OnbellekKaydi): Promise<void> {
  try {
    const db = await ac();
    try {
      await new Promise<void>((coz, reddet) => {
        const tx = db.transaction(DEPO, 'readwrite');
        tx.objectStore(DEPO).put(kayit, anahtar);
        tx.oncomplete = () => coz();
        tx.onerror = () => reddet(tx.error);
        tx.onabort = () => reddet(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    /* yer yok ya da IndexedDB kapalı: önbelleksiz devam */
  }
}

/** Önbelleğin tamamını siler (çıkışta). */
export function onbellekTemizle() {
  try {
    indexedDB.deleteDatabase(VERITABANI);
  } catch {
    /* IndexedDB kapalı */
  }
}
