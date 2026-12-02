/**
 * Demo (test) yayınında veri deposunu tarayıcıda kalıcı tutar.
 *
 * KURAL: Test sitesindeki kullanıcı verisi ASLA sıfırlanmaz. Yeni sürüm yayınlansa da sayfa yenilense de
 * kayıtlar korunur. Depo şeması değişirse veriyi silmeyin; `SURUM`'u bir artırıp `TASIMALAR`'a
 * eski sürümden yenisine dönüştüren bir adım ekleyin. Yeni eklenen dizi alanları otomatik boş başlar.
 */

/** Saklanan verinin şema sürümü. Şema değişince artırın ve TASIMALAR'a adım ekleyin. */
export const SURUM = 2;
const ANAHTAR = 'muhasebe.demo.veri';

interface Kayit<T> {
  surum: number;
  kayitZamani: string;
  veri: T;
}

type Tasima = (veri: Record<string, unknown>) => Record<string, unknown>;

/**
 * TASIMALAR[n]: sürüm n verisini sürüm n+1'e çevirir.
 * Örnek: `2: (v) => ({ ...v, cariler: (v.cariler as any[]).map((c) => ({ ...c, yeniAlan: '' })) })`
 */
const TASIMALAR: Record<number, Tasima> = {
  /**
   * 1 → 2 (vade takibi): faturalara ödeme şekli eklendi. Mevcut faturalar AÇIK HESAP sayılır;
   * yalnızca kasaya peşin yazılmış perakende faturalar peşindir. İade faturalarında ödeme şekli yoktur.
   * Ödeme işaretleri (`faturaOdemeleri`) yeni dizi alanıdır, boş başlar.
   */
  2: (v) => ({
    ...v,
    faturalar: Array.isArray(v.faturalar)
      ? (v.faturalar as Record<string, unknown>[]).map((f) => {
          if (f.odemeTipi !== undefined) return f;
          const tur = String(f.tur ?? '');
          if (tur.includes('iade')) return f;
          return { ...f, odemeTipi: tur.startsWith('perakende') && f.kasaId ? 'pesin' : 'acik-hesap' };
        })
      : v.faturalar,
  }),
};

/**
 * Saklı veriyi okur, gerekirse taşır ve `varsayilan` ile birleştirir (yeni alanlar varsayılandan gelir).
 * Saklı veri yoksa ya da okunamıyorsa `varsayilan` döner; bozuk veri silinmez, yedeği alınır.
 */
export function veriOku<T extends object>(varsayilan: T): T {
  let ham: string | null;
  try {
    ham = localStorage.getItem(ANAHTAR);
  } catch {
    return varsayilan;
  }
  if (!ham) return varsayilan;
  try {
    const kayit = JSON.parse(ham) as Kayit<Record<string, unknown>>;
    let veri = kayit.veri;
    for (let s = kayit.surum; s < SURUM; s++) {
      const adim = TASIMALAR[s + 1];
      if (adim) veri = adim(veri);
    }
    const sonuc = { ...varsayilan } as Record<string, unknown>;
    for (const [k, v] of Object.entries(veri)) {
      // Varsayılanda dizi olan alanlar saklı veride de dizi olmalı; değilse varsayılan kalır.
      const beklenen = (varsayilan as Record<string, unknown>)[k];
      if (beklenen === undefined || Array.isArray(beklenen) === Array.isArray(v)) sonuc[k] = v;
    }
    return sonuc as T;
  } catch (e) {
    console.error('Saklı veri okunamadı; yedeği alınıp boş veriyle devam ediliyor', e);
    try {
      localStorage.setItem(`${ANAHTAR}.yedek-${Date.now()}`, ham);
    } catch {
      /* yer yoksa yedek alınamaz */
    }
    return varsayilan;
  }
}

export function veriYaz<T>(veri: T) {
  try {
    const kayit: Kayit<T> = { surum: SURUM, kayitZamani: new Date().toISOString(), veri };
    localStorage.setItem(ANAHTAR, JSON.stringify(kayit));
  } catch (e) {
    console.error('Veri tarayıcıya kaydedilemedi', e);
  }
}
