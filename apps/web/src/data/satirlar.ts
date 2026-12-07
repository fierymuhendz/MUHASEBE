/**
 * Kayıt satırları: çalışma yılının deposu (`State`) bulutta tek blok değil, kayıt başına satır olarak tutulur
 * (her dizi ayrı tablo, bkz. `supabase/kurulum.sql` → `kayit_tablolari`). Bu dosya depo ile satırlar arasındaki
 * çeviriyi yapar:
 *  - `farkHesapla`: iki depo hali arasındaki değişen/eklenen/silinen kayıtlar (sunucuya yalnızca bunlar gider),
 *  - `satirlariUygula`: sunucudan gelen satırları depoya işler,
 *  - `durumdanSatirlar`: deponun tamamı (eski bloktan taşıma).
 * Dizilerin sırası korunur: her satırın bir `sira` değeri vardır; araya eklenen kayıt komşularının arasına girer.
 */
import type { State } from './cariStore';

/** Depo dizisi → sunucu tablosu (sıra `kayit_tablolari()` ile aynı). */
export const KAYIT_TABLOLARI = {
  cariler: 'cari_kartlari',
  hareketler: 'cari_hareketleri',
  cekler: 'cekler',
  kasalar: 'kasalar',
  kasaHareketleri: 'kasa_hareketleri',
  bankaHesaplari: 'banka_hesaplari',
  bankaHareketleri: 'banka_hareketleri',
  stoklar: 'stok_kartlari',
  stokHareketleri: 'stok_hareketleri',
  faturalar: 'faturalar',
  silinenler: 'silinenler',
  belgeler: 'belge_kayitlari',
  faturaOdemeleri: 'fatura_odemeleri',
  devredenFaturalar: 'devreden_faturalar',
  devirler: 'devirler',
  cariTurleri: 'cari_turleri',
  stokRaporFiyatlari: 'stok_rapor_fiyatlari',
} as const satisfies Record<keyof State, string>;

export type DepoAnahtari = keyof typeof KAYIT_TABLOLARI;
export type Tablo = (typeof KAYIT_TABLOLARI)[DepoAnahtari];
const ANAHTARLAR = Object.keys(KAYIT_TABLOLARI) as DepoAnahtari[];
const TABLODAN_ANAHTAR = new Map<string, DepoAnahtari>(ANAHTARLAR.map((a) => [KAYIT_TABLOLARI[a], a]));

/** Sunucuya giden değişiklik: `v` kayıt ya da null (silme), `s` sıra. */
export interface Degisiklik {
  t: Tablo;
  id: string;
  v: unknown;
  s?: number;
}

/** Sunucudan okunan satır. */
export interface SunucuSatiri {
  t: Tablo;
  id: string;
  veri: unknown;
  sira: number;
  silindi: boolean;
}

/** Tablo → (kayıt kimliği → sıra). */
export type Siralar = Partial<Record<Tablo, Map<string, number>>>;

/** Kaydın satır kimliği: devirlerde kaynak yıl, cari türlerinde kod, diğerlerinde `id`. */
export function kayitKimligi(anahtar: DepoAnahtari, kayit: unknown): string {
  const k = kayit as Record<string, unknown>;
  if (anahtar === 'devirler') return String(k.kaynakYil);
  if (anahtar === 'cariTurleri') return String(k.kod);
  return String(k.id);
}

/** Bütün dizileri boş depo (satırlar bunun üzerine kurulur; varsayılan kasa/cari türleri satırlardan gelir). */
export function bosDepo(): State {
  return Object.fromEntries(ANAHTARLAR.map((a) => [a, []])) as unknown as State;
}

/** Derin eşitlik (değeri `undefined` olan alan yok sayılır; sunucu alan sırasını değiştirebilir). */
export function esit(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => esit(x, bb[i]));
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const ak = Object.keys(ao).filter((k) => ao[k] !== undefined);
  const bk = Object.keys(bo).filter((k) => bo[k] !== undefined);
  return ak.length === bk.length && ak.every((k) => k in bo && esit(ao[k], bo[k]));
}

/**
 * Yeni dizinin sırası için sıra değerleri. Yerini koruyan kayıtların eski değeri kalır (yeniden yazılmaz);
 * yeni ya da yeri değişen kayıtlar komşularının arasına yerleşir. Aralık daralırsa hepsi baştan numaralanır.
 */
export function siraHesapla(kimlikler: string[], eski: Map<string, number> | undefined): Map<string, number> {
  const sonuc = new Map<string, number>();
  const tut: boolean[] = [];
  let son = -Infinity;
  for (const id of kimlikler) {
    const e = eski?.get(id);
    const t = e !== undefined && e > son;
    tut.push(t);
    if (t) son = e!;
  }
  let i = 0;
  while (i < kimlikler.length) {
    if (tut[i]) {
      sonuc.set(kimlikler[i]!, eski!.get(kimlikler[i]!)!);
      i++;
      continue;
    }
    let j = i;
    while (j < kimlikler.length && !tut[j]) j++;
    const adet = j - i;
    const once = i > 0 ? sonuc.get(kimlikler[i - 1]!) : undefined;
    const sonra = j < kimlikler.length ? eski!.get(kimlikler[j]!) : undefined;
    for (let m = 0; m < adet; m++) {
      let v: number;
      if (once === undefined && sonra === undefined) v = m + 1;
      else if (once === undefined) v = sonra! - (adet - m);
      else if (sonra === undefined) v = once + m + 1;
      else v = once + ((sonra - once) * (m + 1)) / (adet + 1);
      sonuc.set(kimlikler[i + m]!, v);
    }
    i = j;
  }
  // Kayan nokta aralığı tükendiyse (aynı yere çok kez ekleme) baştan numaralanır.
  let onceki = -Infinity;
  for (const id of kimlikler) {
    const v = sonuc.get(id)!;
    if (!(v > onceki) || !Number.isFinite(v)) {
      kimlikler.forEach((k, n) => sonuc.set(k, n + 1));
      break;
    }
    onceki = v;
  }
  return sonuc;
}

/** Dizideki kayıtlar kimliğe göre (aynı kimlik iki kez varsa sonraki geçerli, yeri ilkinin yeri). */
function kimligeGore(anahtar: DepoAnahtari, dizi: readonly unknown[]): Map<string, unknown> {
  const m = new Map<string, unknown>();
  for (const x of dizi) m.set(kayitKimligi(anahtar, x), x);
  return m;
}

/** İki depo hali arasındaki fark ve yeni halin sıra değerleri. */
export function farkHesapla(once: State | undefined, oncekiSiralar: Siralar | undefined, sonra: State): { degisiklikler: Degisiklik[]; siralar: Siralar } {
  const degisiklikler: Degisiklik[] = [];
  const siralar: Siralar = {};
  for (const a of ANAHTARLAR) {
    const t = KAYIT_TABLOLARI[a];
    const eskiDizi = (once?.[a] ?? []) as readonly unknown[];
    const yeniDizi = (sonra[a] ?? []) as readonly unknown[];
    const eskiSira = oncekiSiralar?.[t];
    if (once && eskiDizi === yeniDizi && eskiSira) {
      siralar[t] = eskiSira;
      continue;
    }
    const eskiler = kimligeGore(a, eskiDizi);
    const yeniler = kimligeGore(a, yeniDizi);
    const kimlikler = [...yeniler.keys()];
    const sira = siraHesapla(kimlikler, eskiSira);
    siralar[t] = sira;
    for (const id of kimlikler) {
      const v = yeniler.get(id);
      const s = sira.get(id)!;
      const e = eskiler.get(id);
      if (e === undefined || s !== eskiSira?.get(id) || !esit(e, v)) degisiklikler.push({ t, id, v, s });
    }
    for (const id of eskiler.keys()) if (!yeniler.has(id)) degisiklikler.push({ t, id, v: null });
  }
  return { degisiklikler, siralar };
}

/** Deponun tamamı satır olarak (taşıma); kayıt sayıları tablo başına. */
export function durumdanSatirlar(s: State): { degisiklikler: Degisiklik[]; sayilar: Partial<Record<Tablo, number>> } {
  // Kimliği olmayan eski kayıt (olmamalı) satır olamaz: kaybolmasın diye taşımada kimlik verilir.
  const tam = { ...s } as unknown as Record<DepoAnahtari, unknown[]>;
  for (const a of ANAHTARLAR) {
    if (a === 'devirler' || a === 'cariTurleri') continue;
    const dizi = (tam[a] ?? []) as Record<string, unknown>[];
    if (dizi.some((x) => typeof x?.id !== 'string' || !x.id)) {
      tam[a] = dizi.map((x, i) => (typeof x?.id === 'string' && x.id ? x : { ...x, id: `${KAYIT_TABLOLARI[a]}-tasima-${i + 1}` }));
    }
  }
  const { degisiklikler } = farkHesapla(undefined, undefined, tam as unknown as State);
  const sayilar: Partial<Record<Tablo, number>> = {};
  for (const d of degisiklikler) sayilar[d.t] = (sayilar[d.t] ?? 0) + 1;
  return { degisiklikler, sayilar };
}

/**
 * Sunucu satırlarını depoya işler (eklenen/değişen/silinen). Değişmeyen diziler aynı kalır (ekran gereksiz
 * yeniden hesaplanmaz). `veri` yoksa boş depodan kurulur.
 */
export function satirlariUygula(veri: State | undefined, siralar: Siralar | undefined, satirlar: readonly SunucuSatiri[]): { veri: State; siralar: Siralar } {
  const yeniVeri = { ...(veri ?? bosDepo()) } as State;
  const yeniSiralar: Siralar = { ...(siralar ?? {}) };
  const tablolar = new Map<Tablo, SunucuSatiri[]>();
  for (const r of satirlar) {
    if (!TABLODAN_ANAHTAR.has(r.t)) continue;
    const l = tablolar.get(r.t) ?? [];
    l.push(r);
    tablolar.set(r.t, l);
  }
  for (const [t, liste] of tablolar) {
    const a = TABLODAN_ANAHTAR.get(t)!;
    const kayitlar = kimligeGore(a, (yeniVeri[a] ?? []) as readonly unknown[]);
    const sira = new Map(yeniSiralar[t] ?? []);
    // Sırası bilinmeyen eski kayıtlar (olmamalı) mevcut yerleriyle kalır.
    [...kayitlar.keys()].forEach((id, i) => {
      if (!sira.has(id)) sira.set(id, i + 1);
    });
    for (const r of liste) {
      if (r.silindi) {
        kayitlar.delete(r.id);
        sira.delete(r.id);
      } else {
        kayitlar.set(r.id, r.veri);
        sira.set(r.id, r.sira);
      }
    }
    const dizi = [...kayitlar.entries()].sort((x, y) => sira.get(x[0])! - sira.get(y[0])! || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).map(([, v]) => v);
    (yeniVeri as unknown as Record<string, unknown>)[a] = dizi;
    yeniSiralar[t] = sira;
  }
  return { veri: yeniVeri, siralar: yeniSiralar };
}

/** Gönderilmiş değişiklikleri (sunucunun kabul ettiği) sunucu satırı biçimine çevirir. */
export function degisikliktenSatir(d: Degisiklik): SunucuSatiri {
  return { t: d.t, id: d.id, veri: d.v, sira: d.s ?? 0, silindi: d.v === null };
}

/** Büyük yazışlar parçalara bölünür (tek istek sunucuda zaman aşımına uğramasın). */
export function parcala<T>(liste: readonly T[], boyut: number): T[][] {
  if (!liste.length) return [[]];
  const parcalar: T[][] = [];
  for (let i = 0; i < liste.length; i += boyut) parcalar.push(liste.slice(i, i + boyut));
  return parcalar;
}
