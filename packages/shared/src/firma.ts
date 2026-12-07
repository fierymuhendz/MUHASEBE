/**
 * Firmalar (şirketler): her firmanın verisi tamamen ayrıdır. Bulutta her satır `firma_id` taşır ve
 * RLS kuralları kullanıcının yalnızca yetkili olduğu firmaların satırlarını okuyup yazmasına izin verir.
 * Yönetici tüm firmalara girer ve kullanıcıların hangi firmalara girebileceğini belirler.
 *
 * Kimlikler kalıcıdır (veritabanında `firmalar.id`); ad değişse de kimlik değişmez.
 * İleride tüm firmaları tek ekranda gösteren konsolide görünüm, yöneticinin bu kimliklerle
 * her firmanın verisini ayrı ayrı okuyup birleştirmesiyle kurulacak (veriler yine ayrı saklanır).
 */

export const FIRMALAR = [
  { id: 'merkez', ad: 'Mahmutoğulları Merkez', kisaAd: 'Merkez' },
  { id: 'ulas', ad: 'Mahmutoğulları Ulaş', kisaAd: 'Ulaş' },
  { id: 'bedirli', ad: 'Mahmutoğulları Bedirli', kisaAd: 'Bedirli' },
  { id: 'yeniyapan', ad: 'Mahmutoğulları Yeniyapan', kisaAd: 'Yeniyapan' },
] as const;

export type FirmaKimlik = (typeof FIRMALAR)[number]['id'];

export interface Firma {
  id: FirmaKimlik;
  ad: string;
  kisaAd: string;
}

/** Firmalar ayrılmadan önce girilmiş tüm veriler bu firmaya aittir. */
export const VARSAYILAN_FIRMA: FirmaKimlik = 'merkez';

export function firmaKimlikMi(v: unknown): v is FirmaKimlik {
  return typeof v === 'string' && FIRMALAR.some((f) => f.id === v);
}

export function firmaBul(id: string | null | undefined): Firma | undefined {
  return FIRMALAR.find((f) => f.id === id);
}

export function firmaAdi(id: string | null | undefined): string {
  return firmaBul(id)?.ad ?? '—';
}
