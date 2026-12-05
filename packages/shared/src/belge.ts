/**
 * İşlemlere eklenen belgeler (fatura/irsaliye görüntüsü, dekont, fiş, makbuz…).
 *
 * Belge, bir işleme (`islemId`) bağlıdır; işlem silinince belgeleri de birlikte silinir ve geri yüklemede
 * birlikte döner. Burada yalnızca belgenin bilgisi (üst verisi) tutulur; dosyanın kendisi ayrı bir dosya
 * deposundadır (demo/test yayınında tarayıcının IndexedDB'si, sunucu sürümünde `/api/belgeler`).
 */

export type BelgeTuru = 'fatura' | 'irsaliye' | 'dekont' | 'makbuz' | 'diger';

export const BELGE_TURU_ETIKET: Record<BelgeTuru, string> = {
  fatura: 'Fatura',
  irsaliye: 'İrsaliye',
  dekont: 'Dekont',
  makbuz: 'Fiş / makbuz',
  diger: 'Diğer belge',
};

/** Dosyanın nerede durduğu: tarayıcı (IndexedDB, demo) ya da sunucu. */
export type BelgeKonumu = 'tarayici' | 'sunucu' | 'bulut';

export interface BelgeKaydi {
  id: string;
  islemId: string;
  tur: BelgeTuru;
  /** Özgün dosya adı. */
  ad: string;
  /** MIME türü (image/jpeg, application/pdf…). */
  mime: string;
  /** Bayt. */
  boyut: number;
  /** ISO zaman damgası. */
  eklemeZamani: string;
  ekleyen: string;
  konum: BelgeKonumu;
}

/** Kabul edilen dosya türleri: resim (JPEG, PNG, WebP, GIF) ve PDF. */
export const BELGE_KABUL_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'] as const;
/** `<input accept>` için. */
export const BELGE_KABUL_ACCEPT = '.jpg,.jpeg,.png,.webp,.gif,.pdf,image/jpeg,image/png,image/webp,image/gif,application/pdf';
/** Tek dosya en fazla 10 MB (büyük fotoğraflar kayıttan önce küçültülür). */
export const BELGE_MAKS_BOYUT = 10 * 1024 * 1024;
/** Bir işleme en fazla eklenebilecek belge sayısı. */
export const BELGE_ISLEM_MAKS = 10;

const UZANTI_MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf' };

/** Tarayıcı türü boş bildirirse uzantıdan bulur. */
export function belgeMime(ad: string, mime: string): string {
  if (mime) return mime;
  return UZANTI_MIME[ad.split('.').pop()?.toLowerCase() ?? ''] ?? '';
}

export const belgeResimMi = (mime: string) => mime.startsWith('image/');
export const belgePdfMi = (mime: string) => mime === 'application/pdf';

/** 1,2 MB / 340 KB */
export function formatBoyut(bayt: number): string {
  if (bayt < 1024) return `${bayt} B`;
  if (bayt < 1024 * 1024) return `${Math.round(bayt / 1024)} KB`;
  return `${(bayt / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;
}

/** Dosya kabul edilemiyorsa nedeni. */
export function belgeDosyaHatasi(d: { ad: string; mime: string; boyut: number }): string | undefined {
  const mime = belgeMime(d.ad, d.mime);
  if (!(BELGE_KABUL_MIME as readonly string[]).includes(mime)) return `${d.ad}: yalnızca resim (JPEG, PNG, WebP, GIF) ve PDF dosyaları eklenebilir.`;
  if (d.boyut <= 0) return `${d.ad}: dosya boş.`;
  if (d.boyut > BELGE_MAKS_BOYUT) return `${d.ad}: dosya ${formatBoyut(d.boyut)}; en fazla ${formatBoyut(BELGE_MAKS_BOYUT)} olabilir.`;
  return undefined;
}

/**
 * Sunucu arayüzü (ileride): dosyalar bu uçlara yüklenir.
 * - `POST   /api/belgeler`            multipart: `dosya` + `islemId`, `tur` → `BelgeKaydi` (konum 'sunucu')
 * - `GET    /api/belgeler?islemId=…`  → `Paginated<BelgeKaydi>`
 * - `GET    /api/belgeler/:id/dosya`  → dosyanın kendisi (Content-Type = mime)
 * - `DELETE /api/belgeler/:id`        → 204 (yumuşak silme; Son Silinenler'den geri yüklenebilir)
 */
export interface BelgeYuklemeIstegi {
  islemId: string;
  tur: BelgeTuru;
}
