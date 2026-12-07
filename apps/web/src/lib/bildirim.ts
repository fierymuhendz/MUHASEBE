/*
 * Telefon bildirimleri ve uygulama simgesi rozeti.
 * Tercih ve "bugün bildirildi" bilgisi kendi anahtarlarında tutulur; muhasebe verisine dokunulmaz.
 * Bildirimler uygulama açıldığında / öne geldiğinde günde bir kez gösterilir; uygulama kapalıyken bildirim
 * için sunucudan anlık bildirim (Web Push) gerekir, henüz yok.
 */
import { useSyncExternalStore } from 'react';

const TERCIH = 'muhasebe.bildirim.tercih';
const SON = 'muhasebe.bildirim.son';
const BASE = import.meta.env.BASE_URL;

export const bildirimDestegi = () => typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;

const guvenli = <T>(f: () => T, yedek: T): T => {
  try {
    return f();
  } catch {
    return yedek;
  }
};

const dinleyiciler = new Set<() => void>();
const bildir = () => dinleyiciler.forEach((f) => f());

/** `acik`: izin verildi ve kullanıcı açtı; `kapali`: kullanıcı kapattı ya da hiç açmadı; `engelli`: tarayıcıda izin reddedildi; `yok`: desteklenmiyor. */
export type BildirimDurumu = 'acik' | 'kapali' | 'engelli' | 'yok';

export function bildirimDurumu(): BildirimDurumu {
  if (!bildirimDestegi()) return 'yok';
  if (Notification.permission === 'denied') return 'engelli';
  const tercih = guvenli(() => localStorage.getItem(TERCIH), null);
  return Notification.permission === 'granted' && tercih === 'acik' ? 'acik' : 'kapali';
}

export function useBildirimDurumu() {
  return useSyncExternalStore(
    (f) => {
      dinleyiciler.add(f);
      return () => dinleyiciler.delete(f);
    },
    bildirimDurumu,
    () => 'yok' as BildirimDurumu,
  );
}

/** Bildirim gösterir (hizmet çalışanı üzerinden; telefonda tek yol budur). `url`: dokununca açılacak uygulama yolu. */
export async function bildirimGoster(baslik: string, govde: string, secenek: { url?: string; etiket?: string } = {}) {
  if (bildirimDurumu() !== 'acik') return false;
  const ayar: NotificationOptions = {
    body: govde,
    icon: `${BASE}icons/icon-192.png`,
    badge: `${BASE}icons/badge-96.png`,
    tag: secenek.etiket,
    lang: 'tr',
    data: { url: (secenek.url ?? '/').replace(/^\//, '') },
  };
  try {
    // Telefonlarda bildirim yalnızca etkin hizmet çalışanı üzerinden gösterilebilir; en fazla 10 sn beklenir.
    const kayit = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 10_000))]);
    if (kayit) {
      await kayit.showNotification(baslik, ayar);
      return true;
    }
    new Notification(baslik, ayar); // masaüstü yedeği (geliştirme ortamında hizmet çalışanı yok)
    return true;
  } catch {
    return false;
  }
}

/** İzin ister; verilirse bildirimleri açar ve deneme bildirimi gösterir. */
export async function bildirimleriAc(): Promise<BildirimDurumu> {
  if (!bildirimDestegi()) return 'yok';
  const izin = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (izin === 'granted') {
    guvenli(() => localStorage.setItem(TERCIH, 'acik'), undefined);
    // Yeni açıldı: bugünkü hatırlatma yeniden gösterilebilsin.
    guvenli(() => localStorage.removeItem(SON), undefined);
    bildir();
    await bildirimGoster('Bildirimler açık', 'Vadesi gelen tahsilat, ödeme ve çekler için her gün hatırlatma alacaksınız.', { etiket: 'deneme' });
  } else bildir();
  return bildirimDurumu();
}

export function bildirimleriKapat() {
  guvenli(() => localStorage.setItem(TERCIH, 'kapali'), undefined);
  rozetAyarla(0);
  bildir();
}

const sonKayit = () => guvenli(() => JSON.parse(localStorage.getItem(SON) ?? '{}') as Record<string, string>, {});

/** Bugün bu anahtar (firma) için hatırlatma gösterildi mi. */
export function bugunGosterildi(anahtar: string, bugun: string) {
  return sonKayit()[anahtar] === bugun;
}

/** Hatırlatma gerçekten gösterildikten sonra işaretlenir (gösterilemezse o gün yeniden denenir). */
export function bugunIsaretle(anahtar: string, bugun: string) {
  const kayit = sonKayit();
  kayit[anahtar] = bugun;
  guvenli(() => localStorage.setItem(SON, JSON.stringify(kayit)), undefined);
}

/** Çıkışta: rozet ve ekranda duran bildirimler (tutarlar kilit ekranında kalmasın) temizlenir. */
export async function bildirimleriTemizle() {
  rozetAyarla(0);
  try {
    const kayit = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration(BASE) : undefined;
    for (const b of (await kayit?.getNotifications()) ?? []) b.close();
  } catch {
    /* desteklenmiyor */
  }
}

/** Uygulama simgesindeki sayı rozeti (destekleyen telefon/bilgisayarlarda; 0 = kaldır). */
export function rozetAyarla(sayi: number) {
  const n = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  if (!n.setAppBadge) return;
  (sayi > 0 ? n.setAppBadge(sayi) : (n.clearAppBadge?.() ?? Promise.resolve())).catch(() => {});
}
