/**
 * Demo (test) yayınında veri deposunu tarayıcıda kalıcı tutar.
 *
 * KURAL: Test sitesindeki kullanıcı verisi ASLA sıfırlanmaz. Yeni sürüm yayınlansa da sayfa yenilense de
 * kayıtlar korunur. Depo şeması değişirse veriyi silmeyin; `SURUM`'u bir artırıp `TASIMALAR`'a
 * eski sürümden yenisine dönüştüren bir adım ekleyin. Yeni eklenen dizi alanları otomatik boş başlar.
 */
import { VARSAYILAN_FIRMA, type FirmaKimlik } from '@muhasebe/shared';
import type { State } from './cariStore';
import { donemlereAyir } from './donemler';

/** Saklanan verinin şema sürümü. Şema değişince artırın ve TASIMALAR'a adım ekleyin. */
export const SURUM = 5;
const ANAHTAR = 'muhasebe.demo.veri';

/**
 * Firmanın tarayıcıdaki veri anahtarı. Firmalardan önce girilen veri Merkez'indir ve eski anahtarda kalır
 * (anahtar DEĞİŞTİRİLMEZ); diğer firmalar kendi ayrı anahtarlarını kullanır, veriler asla karışmaz.
 */
function anahtar(firma: FirmaKimlik): string {
  return firma === VARSAYILAN_FIRMA ? ANAHTAR : `${ANAHTAR}.firma-${firma}`;
}


interface Kayit<T> {
  surum: number;
  kayitZamani: string;
  veri: T;
}

type Tasima = (veri: Record<string, unknown>) => Record<string, unknown>;

/** Yıllara ayırırken eksik dizi alanlarını boş dizi kabul eder (eski sürümlerde olmayan alanlar). */
const DIZI_ALANLARI = ['cariler', 'hareketler', 'cekler', 'kasalar', 'kasaHareketleri', 'bankaHesaplari', 'bankaHareketleri', 'stoklar', 'stokHareketleri', 'faturalar', 'silinenler', 'belgeler', 'faturaOdemeleri', 'devredenFaturalar', 'devirler'];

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
  /**
   * 2 → 3 (çalışma yılları): tek depo `{ yillar: { [yil]: depo } }` biçimine geçer. Kayıtlar tarihlerine göre
   * yıllara dağıtılır (genelde hepsi tek yıl, ör. 2026); hiçbir kayıt silinmez (bkz. `donemlereAyir`).
   */
  3: (v) => {
    const tam: Record<string, unknown> = { ...v };
    for (const k of DIZI_ALANLARI) if (!Array.isArray(tam[k])) tam[k] = [];
    return { yillar: donemlereAyir(tam as unknown as State, new Date().getFullYear()) };
  },
  /**
   * 3 → 4 (bulutta sıkıştırma): depo biçimi değişmedi; bulutta yıl verisi gzip ile sıkıştırılmış yazılır.
   * Sürüm artışı, sıkıştırılmış veriyi okuyamayan eski sayfaların yazmayı durdurup yenilenmesini sağlar.
   */
  4: (v) => v,
  /**
   * 4 → 5 (firmalar): depo biçimi değişmedi; mevcut veri Mahmutoğulları Merkez'in verisidir. Sürüm artışı,
   * firma bilmeyen eski sayfaların bulutta yazmasını engeller (sunucu sürüm 5'ten eski yazışları reddeder).
   */
  5: (v) => v,
};

/** Saklı bir yılın verisini varsayılanla birleştirir: yeni eklenen alanlar varsayılandan (boş) gelir. */
export function durumTamamla<T extends object>(varsayilan: T, veri: Record<string, unknown> | undefined): T {
  const sonuc = { ...varsayilan } as Record<string, unknown>;
  for (const [k, v] of Object.entries(veri ?? {})) {
    // Varsayılanda dizi olan alanlar saklı veride de dizi olmalı; değilse varsayılan kalır.
    const beklenen = (varsayilan as Record<string, unknown>)[k];
    if (beklenen === undefined || Array.isArray(beklenen) === Array.isArray(v)) sonuc[k] = v;
  }
  return sonuc as T;
}

/**
 * Saklı veriyi okur, gerekirse taşır ve `varsayilan` ile birleştirir (yeni alanlar varsayılandan gelir).
 * Saklı veri yoksa ya da okunamıyorsa `varsayilan` döner; bozuk veri silinmez, yedeği alınır.
 */
export function veriOku<T extends object>(varsayilan: T, firma: FirmaKimlik): T {
  const yer = anahtar(firma);
  let ham: string | null;
  try {
    ham = localStorage.getItem(yer);
  } catch {
    return varsayilan;
  }
  if (!ham) return varsayilan;
  try {
    const kayit = JSON.parse(ham) as Kayit<Record<string, unknown>>;
    let veri = kayit.veri;
    if (kayit.surum < SURUM) {
      // Şema taşımasından önce eski biçimin bir kopyası saklanır (eski sürüm açık kalmış bir sekme yazsa da kayıp olmaz).
      try {
        localStorage.setItem(`${yer}.yedek-surum${kayit.surum}`, ham);
      } catch {
        /* yer yoksa yedek alınamaz */
      }
    }
    for (let s = kayit.surum; s < SURUM; s++) {
      const adim = TASIMALAR[s + 1];
      if (adim) veri = adim(veri);
    }
    return durumTamamla(varsayilan, veri);
  } catch (e) {
    console.error('Saklı veri okunamadı; yedeği alınıp boş veriyle devam ediliyor', e);
    try {
      localStorage.setItem(`${yer}.yedek-${Date.now()}`, ham);
    } catch {
      /* yer yoksa yedek alınamaz */
    }
    return varsayilan;
  }
}

/** Tarayıcıya kayıt hatası dinleyicileri (ekranda uyarı gösterilir; sessizce yutulmaz). */
const hataDinleyicileri = new Set<(hata: string | null) => void>();
export function yerelKayitHatasiDinle(f: (hata: string | null) => void) {
  hataDinleyicileri.add(f);
  return () => void hataDinleyicileri.delete(f);
}

export function veriYaz<T>(veri: T, firma: FirmaKimlik): boolean {
  const yer = anahtar(firma);
  try {
    const kayit: Kayit<T> = { surum: SURUM, kayitZamani: new Date().toISOString(), veri };
    localStorage.setItem(yer, JSON.stringify(kayit));
    hataDinleyicileri.forEach((f) => f(null));
    return true;
  } catch (e) {
    console.error('Veri tarayıcıya kaydedilemedi', e);
    const mesaj =
      'Son değişiklikler tarayıcıya KAYDEDİLEMEDİ (tarayıcı depolama alanı dolu). Sayfayı yenilerseniz kaybolur; büyük veri için bulut modunu kullanın.';
    hataDinleyicileri.forEach((f) => f(mesaj));
    return false;
  }
}
